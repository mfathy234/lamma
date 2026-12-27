//! Best-effort answer to "is another app capturing the screen right now?".
//!
//! Windows has no public API for this. Its privacy log records when each app starts and stops
//! capturing; that log is undocumented, so any surprise in it reads as "not sharing". Windows'
//! official presentation mode is checked as well.
use std::collections::HashSet;

/// One app's last capture, as Windows file times. `stop` is 0 while it is still running.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Capture {
    /// Lower-case file name of a normal program; `None` for a Store app.
    exe: Option<String>,
    name: String,
    start: u64,
    stop: u64,
}

impl Capture {
    fn from_key(key: &str, packaged: bool, start: u64, stop: u64) -> Self {
        let exe = (!packaged).then(|| key.rsplit('#').next().unwrap_or(key).to_lowercase());
        let name = match packaged {
            // "MSTeams_8wekyb3d8bbwe", "Microsoft.ScreenSketch_8wekyb3d8bbwe"
            true => key.split('_').next().unwrap_or(key).rsplit('.').next().unwrap_or(key),
            false => key.rsplit('#').next().unwrap_or(key).trim_end_matches(".exe"),
        };
        Self { exe, name: name.to_owned(), start, stop }
    }
}

/// Ignores entries an app left open by crashing: from before this boot, or no longer running.
fn active(captures: &[Capture], boot: u64, running: impl FnOnce() -> HashSet<String>) -> Option<String> {
    let mut open = captures.iter().filter(|c| c.stop == 0 && c.start > boot).peekable();
    open.peek()?;
    let running = running();
    open.find(|c| c.exe.as_ref().is_none_or(|exe| running.contains(exe))).map(|c| c.name.clone())
}

#[cfg(windows)]
mod system {
    use super::{Capture, HashSet};
    use std::time::{SystemTime, UNIX_EPOCH};
    use windows::Win32::{
        Foundation::CloseHandle,
        System::{
            Diagnostics::ToolHelp::{
                CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
            },
            SystemInformation::GetTickCount64,
        },
        UI::Shell::{QUNS_PRESENTATION_MODE, SHQueryUserNotificationState},
    };

    const LOG: &str = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";
    const KINDS: [&str; 2] = ["graphicsCaptureProgrammatic", "graphicsCaptureWithoutBorder"];
    const UNPACKAGED: &str = "NonPackaged";
    /// Seconds between 1601 (file times) and 1970.
    const EPOCH_GAP: u64 = 11_644_473_600;

    fn read(key: &windows_registry::Key, packaged: bool) -> Vec<Capture> {
        let Ok(names) = key.keys() else {
            return Vec::new();
        };
        names
            .filter(|name| name != UNPACKAGED)
            .filter_map(|name| {
                let entry = key.open(&name).ok()?;
                let start = entry.get_u64("LastUsedTimeStart").ok()?;
                let stop = entry.get_u64("LastUsedTimeStop").ok()?;
                Some(Capture::from_key(&name, packaged, start, stop))
            })
            .collect()
    }

    pub fn captures() -> Vec<Capture> {
        KINDS
            .iter()
            .filter_map(|kind| windows_registry::CURRENT_USER.open(format!(r"{LOG}\{kind}")).ok())
            .flat_map(|key| {
                let unpackaged = key.open(UNPACKAGED).map(|k| read(&k, false)).unwrap_or_default();
                read(&key, true).into_iter().chain(unpackaged)
            })
            .collect()
    }

    pub fn boot_time() -> u64 {
        // SAFETY: takes no arguments and cannot fail.
        let up = unsafe { GetTickCount64() } * 10_000;
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
        let now = (now.as_secs() + EPOCH_GAP) * 10_000_000 + u64::from(now.subsec_nanos() / 100);
        now.saturating_sub(up)
    }

    pub fn running() -> HashSet<String> {
        let mut names = HashSet::new();
        let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        // SAFETY: `entry` has its size set as required, and the snapshot is closed once, below.
        unsafe {
            let Ok(snapshot) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return names;
            };
            let mut more = Process32FirstW(snapshot, &mut entry).is_ok();
            while more {
                let end = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
                names.insert(String::from_utf16_lossy(&entry.szExeFile[..end]).to_lowercase());
                more = Process32NextW(snapshot, &mut entry).is_ok();
            }
            let _ = CloseHandle(snapshot);
        }
        names
    }

    pub fn presenting() -> bool {
        // SAFETY: takes no arguments.
        unsafe { SHQueryUserNotificationState() }.is_ok_and(|state| state == QUNS_PRESENTATION_MODE)
    }
}

/// The app that is capturing the screen, or `None`.
#[cfg(windows)]
pub fn now() -> Option<String> {
    active(&system::captures(), system::boot_time(), system::running)
        .or_else(|| system::presenting().then(|| "Windows presentation mode".into()))
}

#[cfg(not(windows))]
pub fn now() -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    const BOOT: u64 = 100;

    fn discord(start: u64, stop: u64) -> Capture {
        Capture::from_key("C:#Users#x#Discord#app-1.0#Discord.exe", false, start, stop)
    }

    fn check(capture: Capture, running: &[&str]) -> Option<String> {
        active(&[capture], BOOT, || running.iter().map(|s| (*s).to_owned()).collect())
    }

    #[test]
    fn only_a_live_capture_counts() {
        assert_eq!(check(discord(200, 0), &["discord.exe"]).as_deref(), Some("Discord"));
        assert_eq!(check(discord(200, 300), &["discord.exe"]), None, "finished");
        assert_eq!(check(discord(50, 0), &["discord.exe"]), None, "left over from before this boot");
        assert_eq!(check(discord(200, 0), &["chrome.exe"]), None, "crashed while sharing");
    }

    #[test]
    fn store_apps_have_readable_names() {
        let teams = Capture::from_key("MSTeams_8wekyb3d8bbwe", true, 200, 0);
        assert_eq!(check(teams, &[]).as_deref(), Some("MSTeams"));
    }

    #[cfg(windows)]
    #[test]
    fn reads_this_computer_without_failing() {
        assert!(system::running().len() > 1);
        assert!(system::boot_time() > 0);
        println!("captures on record: {}, sharing now: {:?}", system::captures().len(), now());
    }
}
