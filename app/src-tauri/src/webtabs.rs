//! The official web clients, each a separate webview with its own data folder.
//!
//! Hard rule: nothing here reads a page or acts in it. We use only its address, its title and
//! whether it loaded, all of which the browser engine reports to its host. The one thing we add
//! is a stylesheet, see `style`.
use std::{
    collections::BTreeMap,
    path::PathBuf,
    sync::{
        Arc, Mutex, PoisonError,
        atomic::{AtomicBool, Ordering},
    },
};

use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl, Window,
    webview::{NewWindowResponse, PermissionKind, PermissionResponse, WebviewBuilder},
};

use crate::{
    state::{Page, TabState, TabStates},
    style::SiteStyles,
    tabs::{ACCOUNTS, Account, Tab},
};

pub const UI: &str = "ui";

/// Where the interface wants the tab, in CSS pixels.
#[derive(Clone, Copy, Debug, serde::Deserialize)]
pub struct Rect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

pub fn publish(app: &AppHandle, id: &str, change: impl FnOnce(TabState) -> TabState) {
    let Some(state) = app.state::<TabStates>().update(id, change) else {
        return;
    };
    if let Err(e) = app.emit_to(UI, "tab-state", state) {
        eprintln!("could not tell the interface about {id}: {e}");
    }
    crate::tray::show_unread(app);
}

pub fn open_externally(url: &Url) {
    if matches!(url.scheme(), "https" | "http")
        && let Err(e) = open::that_detached(url.as_str())
    {
        eprintln!("could not open the browser: {e}");
    }
}

pub fn home(tab: &Tab) -> Url {
    tab.url.parse().expect("tab URLs are valid constants")
}

/// Whether all tabs run in one browser engine, each with a profile of its own, or each in an
/// engine of its own. One engine needs far less memory. The two keep separate sign-ins on disk.
#[derive(Default)]
pub struct SharedEngine(AtomicBool);

/// A profile name for the engine: the id, filled up with zeros.
fn profile(id: &str) -> [u8; 16] {
    let mut name = [0; 16];
    for (slot, byte) in name.iter_mut().zip(id.bytes()) {
        *slot = byte;
    }
    name
}

/// Where an account's sign-in is kept, which depends on the engine.
fn store(app: &AppHandle, tab: Account, shared: bool) -> tauri::Result<PathBuf> {
    let home = app.path().app_local_data_dir()?;
    Ok(if shared { home.join("shared") } else { home.join("tabs").join(tab.id) })
}

fn builder(app: &AppHandle, tab: Account) -> tauri::Result<WebviewBuilder<tauri::Wry>> {
    let shared = app.state::<SharedEngine>().0.load(Ordering::Relaxed);
    let new = WebviewBuilder::new(tab.id, WebviewUrl::External(home(&tab))).data_directory(store(app, tab, shared)?);
    let new = if shared { new.profile_identifier(profile(tab.id)) } else { new };
    let signing_in = AtomicBool::new(false);
    // Whether the page is the service's, not a company's sign-in page.
    let at_home = Arc::new(AtomicBool::new(true));
    let still_home = at_home.clone();
    let host = app.clone();
    Ok(new
        // Tauri's own handler would swallow files dropped on a chat.
        .disable_drag_drop_handler()
        .on_navigation(move |url| {
            if url.as_str() == "about:blank" {
                return true;
            }
            let (allowed, now) = tab.admits(url, signing_in.load(Ordering::Relaxed));
            signing_in.store(now, Ordering::Relaxed);
            if allowed {
                at_home.store(tab.allows(url), Ordering::Relaxed);
            }
            if !allowed {
                open_externally(url);
            }
            allowed
        })
        .on_new_window(move |url, _| {
            // A sign-in finished in the browser would never reach the tab.
            if tab.signs_in_at(&url) {
                let host = host.clone();
                tauri::async_runtime::spawn(async move {
                    if let Some(Err(e)) = host.get_webview(tab.id).map(|view| view.navigate(url)) {
                        eprintln!("could not continue the sign-in of {}: {e}", tab.id);
                    }
                });
            } else {
                open_externally(&url);
            }
            NewWindowResponse::Deny
        })
        .on_permission_request(move |_, kind| match kind {
            PermissionKind::Notifications if still_home.load(Ordering::Relaxed) => PermissionResponse::Allow,
            PermissionKind::Notifications => PermissionResponse::Deny,
            _ => PermissionResponse::Default,
        }))
}

#[cfg(windows)]
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2;

#[cfg(windows)]
fn address(view: &ICoreWebView2) -> windows_core::Result<Option<Url>> {
    let mut source = windows_core::PWSTR::null();
    // SAFETY: called on the UI thread with a live webview; `source` receives a string we own.
    let source = unsafe {
        view.Source(&mut source)?;
        webview2_com::take_pwstr(source)
    };
    Ok(source.parse().ok())
}

/// The unread number is in the title; which title to trust depends on the address.
#[cfg(windows)]
fn read_unread(app: &AppHandle, tab: Account, view: &ICoreWebView2) -> windows_core::Result<()> {
    let mut title = windows_core::PWSTR::null();
    // SAFETY: as in `address`.
    let title = unsafe {
        view.DocumentTitle(&mut title)?;
        webview2_com::take_pwstr(title)
    };
    if let Some(unread) = address(view)?.filter(|url| tab.allows(url)).and_then(|url| tab.unread(&title, &url)) {
        publish(app, tab.id, |s| TabState { unread, ..s });
    }
    Ok(())
}

/// Puts our colours on the page that is open now, if it belongs to the service.
#[cfg(windows)]
fn dress(app: &AppHandle, tab: Account, view: &ICoreWebView2) -> windows_core::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2ExecuteScriptCompletedHandler;

    if !address(view)?.is_some_and(|url| tab.is_own_page(&url)) {
        return Ok(());
    }
    let script = windows_core::HSTRING::from(app.state::<SiteStyles>().script(tab.service()));
    // SAFETY: as in `address`. Nothing is returned, so no handler is needed.
    unsafe { view.ExecuteScript(&script, None::<&ICoreWebView2ExecuteScriptCompletedHandler>) }
}

/// Whether Ctrl+K belongs to us inside a website. Some sites use it themselves.
#[derive(Default)]
pub struct SwitcherKey(AtomicBool);

impl SwitcherKey {
    pub fn set(&self, on: bool) {
        self.0.store(on, Ordering::Relaxed);
    }
}

/// Follows the page: whether it loaded, its unread number, its notifications, and leaving chat.
#[cfg(windows)]
fn watch(view: &Webview, tab: Account) -> tauri::Result<()> {
    use std::{
        cell::Cell,
        time::{Duration, Instant},
    };
    use webview2_com::{
        AcceleratorKeyPressedEventHandler, ContentLoadingEventHandler, DOMContentLoadedEventHandler,
        DocumentTitleChangedEventHandler, IsDocumentPlayingAudioChangedEventHandler,
        Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_KEY_EVENT_KIND, COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN, COREWEBVIEW2_WEB_ERROR_STATUS,
            COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED, COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED,
            ICoreWebView2_2, ICoreWebView2_8, ICoreWebView2_24,
        },
        NavigationCompletedEventHandler, NotificationReceivedEventHandler, SourceChangedEventHandler, take_pwstr,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_F6, VK_K, VK_L, VK_MENU, VK_SHIFT};
    use windows_core::{BOOL, HSTRING, Interface, PWSTR};

    // Signing in can take a few detours. If the site itself keeps bouncing, stop instead of looping.
    const MOST_DETOURS: usize = 3;
    const WITHIN: Duration = Duration::from_secs(10);

    let app = view.app_handle().clone();
    view.with_webview(move |platform| {
        let subscribe = || -> windows_core::Result<()> {
            let recent = Cell::new([None::<Instant>; MOST_DETOURS]);
            let host = app.clone();
            let stay_on_chat = SourceChangedEventHandler::create(Box::new(move |view, _| {
                let Some(view) = view else { return Ok(()) };
                read_unread(&host, tab, &view)?;
                let detour = address(&view)?.and_then(|url| tab.detour(&url));
                if let Some(to) = detour
                    && recent.get()[0].is_none_or(|at| at.elapsed() > WITHIN)
                {
                    let [_, second, third] = recent.get();
                    recent.set([second, third, Some(Instant::now())]);
                    // SAFETY: a live webview, on the UI thread that owns it.
                    unsafe { view.Navigate(&HSTRING::from(to))? };
                }
                Ok(())
            }));
            let host = app.clone();
            let titled = DocumentTitleChangedEventHandler::create(Box::new(move |view, _| {
                view.map_or(Ok(()), |view| read_unread(&host, tab, &view))
            }));
            // As early as possible, so the site's own colours do not flash; then once more to be sure.
            let host = app.clone();
            let started = ContentLoadingEventHandler::create(Box::new(move |view, _| {
                view.map_or(Ok(()), |view| dress(&host, tab, &view))
            }));
            let host = app.clone();
            let parsed = DOMContentLoadedEventHandler::create(Box::new(move |view, _| {
                view.map_or(Ok(()), |view| dress(&host, tab, &view))
            }));
            let states = app.clone();
            let loaded = NavigationCompletedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let mut ok = BOOL(0);
                // SAFETY: `args` is valid for the duration of this callback.
                let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                unsafe {
                    args.IsSuccess(&mut ok)?;
                    args.WebErrorStatus(&mut status)?;
                }
                // An outside link or a download ends a navigation but leaves the page as it was.
                let interrupted = status == COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED
                    || status == COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED;
                publish(&states, tab.id, |s| TabState { page: s.page.after(ok.as_bool(), interrupted), ..s });
                Ok(())
            }));
            let notifier = app.clone();
            let notified = NotificationReceivedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let (mut origin, mut title, mut body) = (PWSTR::null(), PWSTR::null(), PWSTR::null());
                // SAFETY: `args` is valid during this callback; the strings become ours.
                // Marking it handled stops WebView2 from also showing its own notification.
                let (origin, title, body) = unsafe {
                    args.SetHandled(true)?;
                    args.SenderOrigin(&mut origin)?;
                    let notification = args.Notification()?;
                    notification.Title(&mut title)?;
                    notification.Body(&mut body)?;
                    notification.ReportShown()?;
                    (take_pwstr(origin), take_pwstr(title), take_pwstr(body))
                };
                if origin.parse().is_ok_and(|url| tab.allows(&url)) {
                    crate::notify::arrived(&notifier, tab, &title, &body);
                }
                Ok(())
            }));
            let host = app.clone();
            // The only way out of a page for someone without a mouse. Ctrl+F6 is not used by the sites.
            let leave = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let (mut kind, mut key) = (COREWEBVIEW2_KEY_EVENT_KIND::default(), 0);
                // SAFETY: `args` is valid during this callback, which runs on the UI thread.
                let (leaving, switching, locking) = unsafe {
                    args.KeyEventKind(&mut kind)?;
                    args.VirtualKey(&mut key)?;
                    let held = |key: u16| GetKeyState(i32::from(key)) < 0;
                    let pressed = kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN && held(VK_CONTROL.0);
                    let alone = !held(VK_MENU.0) && !held(VK_SHIFT.0);
                    let ours = host.state::<SwitcherKey>().0.load(Ordering::Relaxed);
                    let locks = crate::lock::is_set(&host);
                    (
                        pressed && key == u32::from(VK_F6.0),
                        pressed && alone && ours && key == u32::from(VK_K.0),
                        pressed && alone && locks && key == u32::from(VK_L.0),
                    )
                };
                if switching && let Err(e) = host.emit_to(UI, "switcher", ()) {
                    eprintln!("could not open the switcher: {e}");
                }
                if locking {
                    // SAFETY: as above.
                    unsafe { args.SetHandled(true)? };
                    crate::lock::now(&host);
                }
                if leaving || switching {
                    // SAFETY: as above.
                    unsafe { args.SetHandled(true)? };
                    if let Some(Err(e)) = host.get_webview(UI).map(|ui| ui.set_focus()) {
                        eprintln!("could not return to the interface: {e}");
                    }
                }
                Ok(())
            }));
            let states = app.clone();
            // A tab that makes sound, such as a call, must not be put to sleep.
            let heard = IsDocumentPlayingAudioChangedEventHandler::create(Box::new(move |view, _| {
                let Some(view) = view else { return Ok(()) };
                let mut playing = BOOL(0);
                // SAFETY: a live webview, on the UI thread that owns it.
                unsafe { view.cast::<ICoreWebView2_8>()?.IsDocumentPlayingAudio(&mut playing)? };
                publish(&states, tab.id, |s| TabState { sound: playing.as_bool(), ..s });
                Ok(())
            }));
            let mut token = 0;
            // SAFETY: called on the UI thread that owns this live WebView2 controller.
            unsafe {
                platform.controller().add_AcceleratorKeyPressed(&leave, &mut token)?;
                let core = platform.controller().CoreWebView2()?;
                core.add_SourceChanged(&stay_on_chat, &mut token)?;
                core.add_DocumentTitleChanged(&titled, &mut token)?;
                core.add_ContentLoading(&started, &mut token)?;
                core.cast::<ICoreWebView2_2>()?.add_DOMContentLoaded(&parsed, &mut token)?;
                core.add_NavigationCompleted(&loaded, &mut token)?;
                core.cast::<ICoreWebView2_8>()?.add_IsDocumentPlayingAudioChanged(&heard, &mut token)?;
                core.cast::<ICoreWebView2_24>()?.add_NotificationReceived(&notified, &mut token)
            }
        };
        if let Err(e) = subscribe() {
            eprintln!("could not watch {}: {e}", tab.id);
        }
    })
}

/// A tab the person wants, and what they call it.
#[derive(serde::Deserialize)]
pub struct OpenTab {
    id: String,
    name: String,
}

/// What each open tab is called, for Windows notifications.
#[derive(Default)]
pub struct Names(Mutex<BTreeMap<String, String>>);

impl Names {
    fn set(&self, names: BTreeMap<String, String>) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = names;
    }

    pub fn of(&self, id: &str) -> String {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(id)
            .cloned()
            .unwrap_or_else(|| Account::find(id).map_or(id, |tab| tab.name).into())
    }
}

/// Opens and closes tabs until exactly `tabs` are open. New ones start hidden, so unread numbers
/// arrive before a tab is first shown. A closed tab keeps its sign-in on disk.
pub fn set_open(app: &AppHandle, tabs: Vec<OpenTab>, shared: bool) -> Result<(), String> {
    let names: BTreeMap<String, String> = tabs.into_iter().map(|tab| (tab.id, tab.name)).collect();
    app.state::<Names>().set(names.clone());
    let window = app.get_window("main").ok_or("the window is gone")?;
    let moved = app.state::<SharedEngine>().0.swap(shared, Ordering::Relaxed) != shared;
    let mut added = false;
    for tab in ACCOUNTS.iter().copied() {
        let wanted = names.contains_key(tab.id);
        if moved && let Some(view) = app.get_webview(tab.id) {
            view.close().map_err(|e| format!("could not move {}: {e}", tab.id))?;
            publish(app, tab.id, |s| TabState { page: Page::Opening, unread: 0, sound: false, ..s });
        }
        match app.get_webview(tab.id) {
            None if wanted => {
                open(&window, tab).map_err(|e| format!("could not open {}: {e}", tab.id))?;
                added = true;
            }
            Some(view) if !wanted => {
                view.close().map_err(|e| format!("could not close {}: {e}", tab.id))?;
                publish(app, tab.id, |s| TabState { page: Page::Opening, unread: 0, sound: false, ..s });
            }
            _ => {}
        }
    }
    if added {
        // The borders that resize an undecorated window must lie above every webview, so make them anew.
        window.set_resizable(false).and_then(|()| window.set_resizable(true)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn open(window: &Window, tab: Account) -> tauri::Result<()> {
    let view = window.add_child(
        builder(window.app_handle(), tab)?,
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(800.0, 600.0),
    )?;
    view.hide()?;
    apply_scheme(&view, window.state::<Dark>().0.load(Ordering::Relaxed))?;
    #[cfg(windows)]
    watch(&view, tab)?;
    Ok(())
}

/// Applies the current stylesheets to the pages that are already open.
#[cfg(windows)]
pub fn restyle(app: &AppHandle) -> Result<(), String> {
    for tab in ACCOUNTS.iter().copied() {
        let Some(view) = app.get_webview(tab.id) else {
            continue;
        };
        let app = app.clone();
        view.with_webview(move |platform| {
            // SAFETY: runs on the UI thread that owns this live WebView2 controller.
            let dressed = unsafe { platform.controller().CoreWebView2() }.and_then(|view| dress(&app, tab, &view));
            if let Err(e) = dressed {
                eprintln!("could not style {}: {e}", tab.id);
            }
        })
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn restyle(_: &AppHandle) -> Result<(), String> {
    Ok(())
}

pub fn view(app: &AppHandle, id: &str) -> Result<(Account, Webview), String> {
    let tab = Account::find(id).ok_or_else(|| format!("unknown tab {id:?}"))?;
    let view = app.get_webview(tab.id).ok_or_else(|| format!("{id} is not open"))?;
    Ok((tab, view))
}

/// Shows one tab at `rect`, or none.
pub fn show_only(app: &AppHandle, shown: Option<(&str, Rect)>) -> Result<(), String> {
    if let Some((id, _)) = shown {
        view(app, id)?;
    }
    for tab in ACCOUNTS.iter().copied() {
        let Some(view) = app.get_webview(tab.id) else {
            continue;
        };
        let result = match shown {
            Some((id, r)) if id == tab.id => view
                .set_position(LogicalPosition::new(r.x, r.y))
                .and_then(|()| view.set_size(LogicalSize::new(r.width.max(1.0), r.height.max(1.0))))
                .and_then(|()| view.show()),
            _ => view.hide(),
        };
        result.map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Whether websites should show their dark look. Tauri gives every webview the look of Windows,
/// so ours is applied to each new tab and again whenever Windows changes.
pub struct Dark(AtomicBool);

impl Default for Dark {
    fn default() -> Self {
        Self(AtomicBool::new(true))
    }
}

pub fn set_dark(app: &AppHandle, dark: bool) -> Result<(), String> {
    app.state::<Dark>().0.store(dark, Ordering::Relaxed);
    keep_scheme(app).map_err(|e| e.to_string())
}

/// Asks every open website for the chosen look.
pub fn keep_scheme(app: &AppHandle) -> tauri::Result<()> {
    let dark = app.state::<Dark>().0.load(Ordering::Relaxed);
    ACCOUNTS.iter().filter_map(|tab| app.get_webview(tab.id)).try_for_each(|view| apply_scheme(&view, dark))
}

#[cfg(windows)]
fn apply_scheme(view: &Webview, dark: bool) -> tauri::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK, COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT, ICoreWebView2_13,
    };
    use windows_core::Interface;

    let scheme =
        if dark { COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK } else { COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT };
    let id = view.label().to_owned();
    view.with_webview(move |platform| {
        // SAFETY: runs on the UI thread that owns this live WebView2 controller.
        let set = || unsafe {
            let core = platform.controller().CoreWebView2()?;
            core.cast::<ICoreWebView2_13>()?.Profile()?.SetPreferredColorScheme(scheme)
        };
        if let Err(e) = set() {
            eprintln!("could not set the look of {id}: {e}");
        }
    })
}

#[cfg(not(windows))]
fn apply_scheme(_: &Webview, _: bool) -> tauri::Result<()> {
    Ok(())
}

/// Signs an account out by erasing its browser data, whether or not its tab is open and in both
/// engines, or changing the engine would bring the sign-in back. Waits until that is done.
pub fn forget(app: &AppHandle, id: &str) -> Result<(), String> {
    const ERASER: &str = "eraser";
    let tab = Account::find(id).ok_or_else(|| format!("unknown tab {id:?}"))?;
    let window = app.get_window("main").ok_or("the window is gone")?;
    for shared in [true, false] {
        let place = store(app, tab, shared).map_err(|e| e.to_string())?;
        if !place.exists() {
            continue;
        }
        // An empty page in the same store reaches everything the website kept there.
        let blank = WebviewUrl::External("about:blank".parse().expect("a valid address"));
        let new = WebviewBuilder::new(ERASER, blank).data_directory(place);
        let new = if shared { new.profile_identifier(profile(tab.id)) } else { new };
        let view = window
            .add_child(new, LogicalPosition::new(0.0, 0.0), LogicalSize::new(1.0, 1.0))
            .map_err(|e| e.to_string())?;
        let erased = view.hide().map_err(|e| e.to_string()).and_then(|()| erase(&view));
        view.close().map_err(|e| e.to_string())?;
        erased?;
    }
    // The new webviews lie above the borders, see `set_open`.
    window.set_resizable(false).and_then(|()| window.set_resizable(true)).map_err(|e| e.to_string())
}

#[cfg(windows)]
fn erase(view: &Webview) -> Result<(), String> {
    use std::{sync::mpsc, time::Duration};
    use webview2_com::{
        ClearBrowsingDataCompletedHandler,
        Microsoft::Web::WebView2::Win32::{ICoreWebView2_13, ICoreWebView2Profile2},
    };
    use windows_core::Interface;

    let (done, erased) = mpsc::channel::<windows_core::Result<()>>();
    view.with_webview(move |platform| {
        let finished = done.clone();
        let handler = ClearBrowsingDataCompletedHandler::create(Box::new(move |result| {
            // The receiver is gone only when we have given up waiting.
            let _ = finished.send(result);
            Ok(())
        }));
        // SAFETY: runs on the UI thread that owns this live WebView2 controller.
        let started = unsafe {
            platform.controller().CoreWebView2().and_then(|core| {
                core.cast::<ICoreWebView2_13>()?
                    .Profile()?
                    .cast::<ICoreWebView2Profile2>()?
                    .ClearBrowsingDataAll(&handler)
            })
        };
        if started.is_err() {
            let _ = done.send(started);
        }
    })
    .map_err(|e| e.to_string())?;
    erased.recv_timeout(Duration::from_secs(20)).map_err(|e| e.to_string())?.map_err(|e| e.to_string())
}

#[cfg(not(windows))]
fn erase(_: &Webview) -> Result<(), String> {
    Err("only on Windows".into())
}

/// Moves the keyboard into a tab.
pub fn focus(app: &AppHandle, id: &str) -> Result<(), String> {
    view(app, id)?.1.set_focus().map_err(|e| e.to_string())
}

/// Loads the page again, so a half-finished sign-in stays where it is, or starts from the beginning.
pub fn reload(app: &AppHandle, id: &str, restart: bool) -> Result<(), String> {
    let (tab, view) = view(app, id)?;
    publish(app, tab.id, |s| TabState { page: Page::Opening, ..s });
    if restart { view.navigate(home(&tab)) } else { view.reload() }.map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_account_has_a_profile_of_its_own() {
        let profiles: std::collections::BTreeSet<_> = ACCOUNTS.iter().map(|tab| profile(tab.id)).collect();
        assert_eq!(profiles.len(), ACCOUNTS.len());
        assert!(ACCOUNTS.iter().all(|tab| tab.id.len() <= 16), "a longer id would be cut");
    }
}
