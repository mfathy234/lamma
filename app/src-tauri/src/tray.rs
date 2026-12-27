//! The Windows tray icon. Closing the window hides it there, so unread numbers and
//! notifications keep working; Quit in the tray menu really closes the app.
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{
    AppHandle, Manager, Window, WindowEvent,
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

use crate::state::TabStates;

const TRAY: &str = "main";
pub const MAIN: &str = "main";

pub struct CloseToTray(AtomicBool);

impl Default for CloseToTray {
    fn default() -> Self {
        Self(AtomicBool::new(true))
    }
}

impl CloseToTray {
    pub fn set(&self, on: bool) {
        self.0.store(on, Ordering::Relaxed);
    }
}

fn tooltip(unread: u32) -> String {
    match unread {
        0 => "Lamma".into(),
        n => format!("Lamma: {n} unread"),
    }
}

pub fn show_window(app: &AppHandle) {
    let Some(window) = app.get_window(MAIN) else {
        return;
    };
    let shown = window.show().and_then(|()| window.unminimize()).and_then(|()| {
        // Showing Mar3y takes the focus, so he goes first.
        crate::pet::follow(app, true);
        window.set_focus()
    });
    if let Err(e) = shown {
        eprintln!("could not bring the window forward: {e}");
    }
}

pub fn show_unread(app: &AppHandle) {
    let text = tooltip(app.state::<TabStates>().unread());
    if let Some(tray) = app.tray_by_id(TRAY)
        && let Err(e) = tray.set_tooltip(Some(text))
    {
        eprintln!("could not update the tray: {e}");
    }
}

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItemBuilder::with_id("open", "Open Lamma").build(app)?;
    let lock = MenuItemBuilder::with_id("lock", "Lock").build(app)?;
    let quit = MenuItemBuilder::with_id("quit", "Quit").build(app)?;
    let menu = MenuBuilder::new(app).item(&open).item(&lock).separator().item(&quit).build()?;
    let mut tray = TrayIconBuilder::with_id(TRAY)
        .tooltip(tooltip(0))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_window(app),
            "lock" => crate::lock::now(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            let clicked = matches!(
                event,
                TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }
            );
            if clicked {
                show_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else {
        return;
    };
    if window.label() != MAIN {
        // Mar3y leaves by his menu or the settings, so that the setting stays true.
        api.prevent_close();
        return;
    }
    // Without a working tray icon the window could never be reopened, so close normally.
    // Windows can lose the icon; changing it is how that shows.
    let app = window.app_handle();
    let tray_works = || {
        let text = tooltip(app.state::<TabStates>().unread());
        app.tray_by_id(TRAY).is_some_and(|tray| tray.set_tooltip(Some(text)).is_ok())
    };
    let can_hide = window.state::<CloseToTray>().0.load(Ordering::Relaxed) && tray_works();
    if !can_hide {
        // Mar3y's window would keep the app running unseen.
        app.exit(0);
        return;
    }
    match window.hide() {
        Ok(()) => {
            api.prevent_close();
            crate::pet::follow(app, false);
        }
        Err(e) => eprintln!("could not hide to the tray, closing instead: {e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tooltip_mentions_unread_only_when_there_is_some() {
        assert_eq!(tooltip(0), "Lamma");
        assert_eq!(tooltip(28), "Lamma: 28 unread");
    }
}
