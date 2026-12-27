//! Starting with Windows, hidden next to the clock.
pub const HIDDEN: &str = "--hidden";
/// The person asked for the update and is waiting to see Lamma again. The installer repeats the
/// arguments of the old copy, which may have included `--hidden`.
pub const UPDATED: &str = "--updated";

pub fn starts_hidden(args: impl IntoIterator<Item = String>) -> bool {
    let args: Vec<String> = args.into_iter().collect();
    args.iter().any(|arg| arg == HIDDEN) && !args.iter().any(|arg| arg == UPDATED)
}

#[cfg(windows)]
const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(windows)]
const NAME: &str = "Lamma";

/// `None` in a development build, which cannot run by itself.
#[tauri::command]
pub fn starts_with_windows() -> Option<bool> {
    #[cfg(windows)]
    if !cfg!(debug_assertions) {
        let key = windows_registry::CURRENT_USER.open(RUN);
        return Some(key.and_then(|key| key.get_string(NAME)).is_ok());
    }
    None
}

#[tauri::command]
pub fn set_starts_with_windows(on: bool) -> Result<(), String> {
    #[cfg(windows)]
    if !cfg!(debug_assertions) {
        let key = windows_registry::CURRENT_USER.create(RUN).map_err(|e| e.to_string())?;
        if on {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let command = format!("\"{}\" {HIDDEN}", exe.display());
            return key.set_string(NAME, command).map_err(|e| e.to_string());
        }
        return if key.get_string(NAME).is_ok() { key.remove_value(NAME).map_err(|e| e.to_string()) } else { Ok(()) };
    }
    let _ = on;
    Err("only an installed Lamma can start with Windows".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_only_when_windows_started_it() {
        assert!(starts_hidden(["lamma.exe".into(), HIDDEN.into()]));
        assert!(!starts_hidden(["lamma.exe".into()]));
    }

    #[test]
    fn shows_itself_after_an_update() {
        assert!(!starts_hidden(["lamma.exe".into(), HIDDEN.into(), UPDATED.into()]));
    }
}
