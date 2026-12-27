#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod autostart;
mod fonts;
mod launch;
mod lock;
mod mail;
mod notify;
mod pet;
mod sharing;
mod state;
mod style;
mod tabs;
mod tray;
mod update;
mod vault;
mod webtabs;

use std::{collections::BTreeMap, sync::Mutex};

use notify::{Notifier, Rules};
use state::{TabState, TabStates};
use style::SiteStyles;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, State, WebviewUrl, WindowEvent, webview::WebviewBuilder,
    window::WindowBuilder,
};
use tray::CloseToTray;
use webtabs::{Rect, UI};

#[derive(Default)]
struct OneAtATime(Mutex<()>);

const WIDTH: f64 = 1440.0;
const HEIGHT: f64 = 900.0;

#[tauri::command]
fn tab_states(states: State<'_, TabStates>) -> Vec<TabState> {
    states.all()
}

// Commands that touch webviews are async: on Windows, doing so from a sync command deadlocks.
#[tauri::command]
async fn show_tab(app: AppHandle, id: String, rect: Rect, focus: bool) -> Result<(), String> {
    if lock::is_locked(&app) {
        return Ok(());
    }
    webtabs::show_only(&app, Some((&id, rect)))?;
    // Locked while we did that: the lock hid the tabs before this one appeared.
    if lock::is_locked(&app) {
        return webtabs::show_only(&app, None);
    }
    if focus { webtabs::focus(&app, &id) } else { Ok(()) }
}

#[tauri::command]
async fn hide_tabs(app: AppHandle) -> Result<(), String> {
    webtabs::show_only(&app, None)
}

#[tauri::command]
async fn reload_tab(app: AppHandle, id: String, restart: bool) -> Result<(), String> {
    webtabs::reload(&app, &id, restart)
}

#[tauri::command]
async fn open_tab_in_browser(id: String) -> Result<(), String> {
    let tab = tabs::Account::find(&id).ok_or_else(|| format!("unknown tab {id:?}"))?;
    webtabs::open_externally(&webtabs::home(&tab));
    Ok(())
}

#[tauri::command]
async fn launch_app(id: String) -> Result<(), String> {
    launch::launch(&id)
}

#[tauri::command]
fn set_close_to_tray(setting: State<'_, CloseToTray>, on: bool) {
    setting.set(on);
}

#[tauri::command]
async fn set_tabs_dark(app: AppHandle, dark: bool) -> Result<(), String> {
    webtabs::set_dark(&app, dark)
}

/// Which tabs exist at all. One change at a time, or two calls could open the same thing twice.
#[tauri::command]
async fn set_open_tabs(
    app: AppHandle,
    turn: State<'_, OneAtATime>,
    tabs: Vec<webtabs::OpenTab>,
    shared: bool,
) -> Result<(), String> {
    let _turn = turn.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    webtabs::set_open(&app, tabs, shared)
}

/// Erases an account's sign-in and everything else its website kept on this computer.
#[tauri::command]
async fn forget_account(app: AppHandle, turn: State<'_, OneAtATime>, id: String) -> Result<(), String> {
    let _turn = turn.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    webtabs::forget(&app, &id)?;
    if tabs::Account::find(&id).is_some_and(|tab| tab.mail) {
        mail::forget(&app, &id).map_err(|e| format!("{e:?}"))?;
    }
    Ok(())
}

/// Mar3y as a small window of his own.
#[tauri::command]
async fn show_mar3y(
    app: AppHandle,
    turn: State<'_, OneAtATime>,
    on: bool,
    at: Option<(i32, i32)>,
) -> Result<(), String> {
    let _turn = turn.0.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    pet::show(&app, on, at).map_err(|e| e.to_string())
}

#[tauri::command]
async fn show_main_window(app: AppHandle) {
    tray::show_window(&app);
}

/// One stylesheet per service; a tab without one keeps the site's own look. All share the same fonts.
#[tauri::command]
async fn set_site_styles(app: AppHandle, styles: BTreeMap<String, String>, fonts: fonts::Fonts) -> Result<(), String> {
    app.state::<SiteStyles>().set(styles, fonts);
    webtabs::restyle(&app)
}

#[tauri::command]
fn set_notification_rules(notifier: State<'_, Notifier>, rules: Rules) {
    notifier.set(rules);
}

/// Whether Ctrl+K opens our switcher from inside a website too.
#[tauri::command]
fn set_switcher_key(setting: State<'_, webtabs::SwitcherKey>, on: bool) {
    setting.set(on);
}

/// The app capturing the screen, so the bell can say why notifications are paused.
#[tauri::command]
async fn sharing_app() -> Option<String> {
    sharing::now()
}

fn main() {
    tauri::Builder::default()
        // Two copies would fight over the same web profiles, so a second start shows the first.
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if !autostart::starts_hidden(args) {
                tray::show_window(app);
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(TabStates::new())
        .manage(CloseToTray::default())
        .manage(Notifier::default())
        .manage(SiteStyles::default())
        .manage(OneAtATime::default())
        .manage(webtabs::Dark::default())
        .manage(webtabs::SharedEngine::default())
        .manage(webtabs::Names::default())
        .manage(webtabs::SwitcherKey::default())
        .manage(mail::Mail::default())
        .manage(lock::Lock::default())
        .invoke_handler(tauri::generate_handler![
            tab_states,
            update::app_version,
            update::check_update,
            update::install_update,
            show_tab,
            hide_tabs,
            reload_tab,
            open_tab_in_browser,
            launch_app,
            set_close_to_tray,
            set_tabs_dark,
            set_open_tabs,
            set_site_styles,
            forget_account,
            show_mar3y,
            show_main_window,
            set_notification_rules,
            sharing_app,
            set_switcher_key,
            mail::commands::mail_accounts,
            mail::commands::mail_connect,
            mail::commands::mail_cancel,
            mail::commands::mail_disconnect,
            mail::commands::mail_watch,
            mail::commands::mail_list,
            mail::commands::mail_read,
            mail::commands::mail_act,
            mail::commands::mail_send,
            mail::commands::mail_save_attachment,
            lock::lock_state,
            lock::lock_now,
            lock::unlock,
            lock::set_lock,
            lock::set_lock_after,
            autostart::starts_with_windows,
            autostart::set_starts_with_windows,
        ])
        .setup(|app| {
            lock::start(app.handle());
            mail::start(app.handle());
            let window = WindowBuilder::new(app, "main")
                .title("Lamma")
                .inner_size(WIDTH, HEIGHT)
                .min_inner_size(900.0, 600.0)
                .center()
                .decorations(false)
                .shadow(true)
                .visible(!autostart::starts_hidden(std::env::args()))
                .build()?;
            let size = window.inner_size()?.to_logical::<f64>(window.scale_factor()?);
            window.add_child(
                WebviewBuilder::new(UI, WebviewUrl::default()).auto_resize().on_new_window(|url, _| {
                    // Links in a mail.
                    webtabs::open_externally(&url);
                    tauri::webview::NewWindowResponse::Deny
                }),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(size.width, size.height),
            )?;
            if let Err(e) = notify::register(app.handle()) {
                eprintln!("Windows notifications may not appear: {e}");
            }
            tray::build(app.handle())?;
            // Tauri adds the resize borders of an undecorated window only to single-webview windows,
            // or when this is called. The web tabs open once the interface says which ones are wanted.
            window.set_resizable(true)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            tray::on_window_event(window, event);
            if let WindowEvent::ThemeChanged(_) = event
                && let Err(e) = webtabs::keep_scheme(window.app_handle())
            {
                eprintln!("could not keep the look of the web tabs: {e}");
            }
        })
        .run(tauri::generate_context!())
        .expect("Lamma failed to start");
}
