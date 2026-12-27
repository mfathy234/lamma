//! The app lock. It hides everything until the person proves who they are, with Windows Hello or
//! a PIN. It guards the screen; it does not encrypt what the websites keep on disk.
use std::{
    path::PathBuf,
    sync::{
        Mutex, MutexGuard, PoisonError,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};

use argon2::{
    Argon2,
    password_hash::{PasswordHasher, PasswordVerifier, phc::PasswordHash},
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::{vault, webtabs, webtabs::UI};

const CHECK_EVERY: Duration = Duration::from_secs(10);
const FREE_TRIES: u32 = 5;
const WAIT: Duration = Duration::from_secs(30);
const SHORTEST_PIN: usize = 4;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Method {
    Hello,
    Pin,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Config {
    method: Method,
    pin: Option<String>,
    /// Minutes without mouse or keyboard before it locks; 0 is never.
    after: u32,
}

#[derive(Default)]
struct Tries {
    wrong: u32,
    last: Option<Instant>,
}

impl Tries {
    fn may_try(&self, now: Instant) -> bool {
        self.wrong < FREE_TRIES || self.last.is_none_or(|at| now.duration_since(at) >= WAIT)
    }
}

#[derive(Default)]
pub struct Lock {
    locked: AtomicBool,
    config: Mutex<Option<Config>>,
    tries: Mutex<Tries>,
}

fn open<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Refusal {
    Wrong,
    Wait,
    Unavailable,
    Locked,
    TooShort,
    Failed,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LockState {
    locked: bool,
    method: Option<Method>,
    after: u32,
}

fn file(app: &AppHandle) -> Result<PathBuf, Refusal> {
    app.path().app_local_data_dir().map(|dir| dir.join("lock.bin")).map_err(|_| Refusal::Failed)
}

fn hash(pin: &str) -> Result<String, Refusal> {
    Argon2::default().hash_password(pin.as_bytes()).map(|hash| hash.to_string()).map_err(|_| Refusal::Failed)
}

fn matches(pin: &str, saved: &str) -> bool {
    PasswordHash::new(saved).is_ok_and(|hash| Argon2::default().verify_password(pin.as_bytes(), &hash).is_ok())
}

pub fn is_locked(app: &AppHandle) -> bool {
    app.state::<Lock>().locked.load(Ordering::SeqCst)
}

pub fn is_set(app: &AppHandle) -> bool {
    open(&app.state::<Lock>().config).is_some()
}

fn state(app: &AppHandle) -> LockState {
    let config = open(&app.state::<Lock>().config).clone();
    LockState {
        locked: is_locked(app),
        method: config.as_ref().map(|c| c.method),
        after: config.map_or(0, |c| c.after),
    }
}

fn tell(app: &AppHandle) {
    if let Err(e) = app.emit_to(UI, "lock-state", state(app)) {
        eprintln!("could not tell the interface about the lock: {e}");
    }
}

/// Locks, if a lock is set up.
pub fn now(app: &AppHandle) {
    let lock = app.state::<Lock>();
    if open(&lock.config).is_none() || lock.locked.swap(true, Ordering::SeqCst) {
        return;
    }
    if let Err(e) = webtabs::show_only(app, None) {
        eprintln!("could not hide the web tabs: {e}");
    }
    // A hidden website keeps the keyboard, so what is typed next would still go into a chat.
    if let Some(Err(e)) = app.get_webview(UI).map(|ui| ui.set_focus()) {
        eprintln!("could not take the keyboard back: {e}");
    }
    tell(app);
}

/// Loads the choice and starts locked, then locks again whenever the computer is left alone.
pub fn start(app: &AppHandle) {
    let lock = app.state::<Lock>();
    match file(app).map(|path| vault::load::<Config>(&path)) {
        Ok(Ok(config)) => {
            lock.locked.store(config.is_some(), Ordering::Relaxed);
            *open(&lock.config) = config;
        }
        Ok(Err(e)) => {
            // Damaged: stay closed. Windows Hello can still open it.
            eprintln!("could not read the lock: {e}");
            lock.locked.store(true, Ordering::Relaxed);
            *open(&lock.config) = Some(Config { method: Method::Hello, pin: None, after: 0 });
        }
        Err(_) => eprintln!("there is no place for the lock"),
    }
    let app = app.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(CHECK_EVERY);
            let after = open(&app.state::<Lock>().config).as_ref().map_or(0, |c| c.after);
            if after > 0 && idle() >= Duration::from_secs(u64::from(after) * 60) {
                now(&app);
            }
        }
    });
}

#[cfg(windows)]
fn idle() -> Duration {
    use windows::Win32::{
        System::SystemInformation::GetTickCount,
        UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
    };
    let mut last = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    // SAFETY: `last` is a valid struct whose size is set; the other call takes nothing.
    unsafe {
        if !GetLastInputInfo(&mut last).as_bool() {
            return Duration::ZERO;
        }
        // Both wrap after 49 days, together.
        Duration::from_millis(u64::from(GetTickCount().wrapping_sub(last.dwTime)))
    }
}

#[cfg(not(windows))]
fn idle() -> Duration {
    Duration::ZERO
}

#[cfg(windows)]
fn ask_windows(app: &AppHandle) -> Result<(), Refusal> {
    use windows::{
        Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier},
        Win32::{Foundation::HWND, System::WinRT::IUserConsentVerifierInterop},
    };
    use windows_core::{HSTRING, factory};
    use windows_future::IAsyncOperation;

    let window = app.get_window(crate::tray::MAIN).ok_or(Refusal::Failed)?;
    let handle = HWND(window.hwnd().map_err(|_| Refusal::Failed)?.0);
    let ask = || -> windows_core::Result<UserConsentVerificationResult> {
        let verifier = factory::<UserConsentVerifier, IUserConsentVerifierInterop>()?;
        // SAFETY: the window lives as long as the app.
        let asked: IAsyncOperation<UserConsentVerificationResult> =
            unsafe { verifier.RequestVerificationForWindowAsync(handle, &HSTRING::from("Lamma"))? };
        asked.join()
    };
    match ask() {
        Ok(UserConsentVerificationResult::Verified) => Ok(()),
        Ok(
            UserConsentVerificationResult::DeviceNotPresent
            | UserConsentVerificationResult::NotConfiguredForUser
            | UserConsentVerificationResult::DisabledByPolicy,
        ) => Err(Refusal::Unavailable),
        Ok(_) => Err(Refusal::Wrong),
        Err(e) => {
            eprintln!("Windows Hello failed: {e}");
            Err(Refusal::Failed)
        }
    }
}

#[cfg(not(windows))]
fn ask_windows(_: &AppHandle) -> Result<(), Refusal> {
    Err(Refusal::Unavailable)
}

/// Whether this is the person. Without a PIN, Windows is asked, which also helps who forgot it.
fn prove(app: &AppHandle, pin: Option<&str>) -> Result<(), Refusal> {
    let lock = app.state::<Lock>();
    let Some(pin) = pin else {
        return ask_windows(app);
    };
    let saved = open(&lock.config).as_ref().and_then(|c| c.pin.clone()).ok_or(Refusal::Wrong)?;
    // Held while checking, so guesses cannot run side by side.
    let mut tries = open(&lock.tries);
    let now = Instant::now();
    if !tries.may_try(now) {
        return Err(Refusal::Wait);
    }
    let right = matches(pin, &saved);
    *tries = if right { Tries::default() } else { Tries { wrong: tries.wrong + 1, last: Some(now) } };
    if right { Ok(()) } else { Err(Refusal::Wrong) }
}

async fn aside<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, Refusal> + Send + 'static,
) -> Result<T, Refusal> {
    tauri::async_runtime::spawn_blocking(work).await.unwrap_or(Err(Refusal::Failed))
}

#[tauri::command]
pub fn lock_state(app: AppHandle) -> LockState {
    state(&app)
}

#[tauri::command]
pub async fn lock_now(app: AppHandle) {
    now(&app);
}

#[tauri::command]
pub async fn unlock(app: AppHandle, pin: Option<String>) -> Result<(), Refusal> {
    aside(move || {
        prove(&app, pin.as_deref())?;
        app.state::<Lock>().locked.store(false, Ordering::Relaxed);
        tell(&app);
        Ok(())
    })
    .await
}

/// Sets up, changes or removes the lock. Whoever changes an existing one proves themselves again.
#[tauri::command]
pub async fn set_lock(
    app: AppHandle,
    method: Option<Method>,
    pin: Option<String>,
    proof: Option<String>,
) -> Result<(), Refusal> {
    aside(move || {
        if is_locked(&app) {
            return Err(Refusal::Locked);
        }
        let old = open(&app.state::<Lock>().config).clone();
        if old.is_some() {
            prove(&app, proof.as_deref())?;
        }
        // Otherwise it could lock with a key that does not exist. Without a PIN, Windows was just asked.
        if method == Some(Method::Hello) && (old.is_none() || proof.is_some()) {
            ask_windows(&app)?;
        }
        let after = old.map_or(0, |c| c.after);
        let next = match method {
            None => None,
            Some(Method::Hello) => Some(Config { method: Method::Hello, pin: None, after }),
            Some(Method::Pin) => {
                let pin = pin.filter(|pin| pin.chars().count() >= SHORTEST_PIN).ok_or(Refusal::TooShort)?;
                Some(Config { method: Method::Pin, pin: Some(hash(&pin)?), after })
            }
        };
        keep(&app, next)
    })
    .await
}

fn keep(app: &AppHandle, next: Option<Config>) -> Result<(), Refusal> {
    let path = file(app)?;
    let saved = next.as_ref().map_or_else(|| vault::remove(&path), |config| vault::save(&path, config));
    saved.map_err(|e| {
        eprintln!("could not save the lock: {e}");
        Refusal::Failed
    })?;
    *open(&app.state::<Lock>().config) = next;
    tell(app);
    Ok(())
}

#[tauri::command]
pub async fn set_lock_after(app: AppHandle, minutes: u32, proof: Option<String>) -> Result<(), Refusal> {
    aside(move || {
        if is_locked(&app) {
            return Err(Refusal::Locked);
        }
        let Some(config) = open(&app.state::<Lock>().config).clone() else { return Ok(()) };
        if weaker(config.after, minutes) {
            prove(&app, proof.as_deref())?;
        }
        keep(&app, Some(Config { after: minutes, ..config }))
    })
    .await
}

/// Whether Lamma would stay open for longer than before.
fn weaker(before: u32, after: u32) -> bool {
    before != 0 && (after == 0 || after > before)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_pin_without_keeping_it() {
        let saved = hash("4821").unwrap();
        assert!(!saved.contains("4821"));
        assert!(matches("4821", &saved));
        assert!(!matches("4822", &saved));
        assert!(!matches("4821", "damaged"));
    }

    #[test]
    fn asks_before_it_guards_less() {
        assert!(weaker(5, 0) && weaker(5, 15));
        assert!(!weaker(0, 5) && !weaker(15, 5) && !weaker(5, 5) && !weaker(0, 0));
    }

    #[test]
    fn slows_down_guessing() {
        let now = Instant::now();
        assert!(Tries { wrong: FREE_TRIES - 1, last: Some(now) }.may_try(now));
        let tired = Tries { wrong: FREE_TRIES, last: Some(now) };
        assert!(!tired.may_try(now));
        assert!(tired.may_try(now + WAIT));
    }
}
