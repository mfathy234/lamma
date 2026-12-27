//! Mar3y on the screen: a small see-through window that can be dragged anywhere on the
//! screen. It belongs to the main window, so it is seen only while Lamma is. The interface draws him (`Pet.tsx`) and remembers where he was put.
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

pub const PET: &str = "mar3y";
const SIZE: (f64, f64) = (160.0, 170.0);
/// How far from the corner he first sits, clear of the taskbar.
const MARGIN: (f64, f64) = (24.0, 64.0);

type Area = (PhysicalPosition<i32>, tauri::PhysicalSize<u32>);

/// Whether enough of him would be on a screen to grab him; a monitor may have been unplugged.
fn is_reachable(at: PhysicalPosition<i32>, screens: &[Area]) -> bool {
    let middle = (at.x + SIZE.0 as i32 / 2, at.y + SIZE.1 as i32 / 2);
    screens.iter().any(|(from, size)| {
        (from.x..from.x + size.width as i32).contains(&middle.0)
            && (from.y..from.y + size.height as i32).contains(&middle.1)
    })
}

/// Hides and shows him along with the main window. Windows itself does so when that is minimised.
pub fn follow(app: &AppHandle, shown: bool) {
    let Some(window) = app.get_webview_window(PET) else {
        return;
    };
    if let Err(e) = if shown { window.show() } else { window.hide() } {
        eprintln!("could not move Mar3y with the window: {e}");
    }
}

/// Shows or removes him. `at` is where he was last put.
pub fn show(app: &AppHandle, on: bool, at: Option<(i32, i32)>) -> tauri::Result<()> {
    let open = app.get_webview_window(PET);
    if !on {
        return open.map_or(Ok(()), |window| window.destroy());
    }
    if open.is_some() {
        return Ok(());
    }
    let Some(main) = app.get_window(crate::tray::MAIN) else {
        return Ok(());
    };
    let builder = WebviewWindowBuilder::new(app, PET, WebviewUrl::App("index.html?mar3y".into()))
        .title("Mar3y")
        .inner_size(SIZE.0, SIZE.1)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .maximizable(false)
        .skip_taskbar(true)
        .focused(false)
        .visible(false);
    // An owned window stays above its owner, goes behind other apps with it and leaves with it.
    #[cfg(windows)]
    let builder = builder.owner_raw(main.hwnd()?);
    let window = builder.build()?;
    let screens: Vec<Area> = window.available_monitors()?.iter().map(|m| (*m.position(), *m.size())).collect();
    let saved = at.map(PhysicalPosition::from).filter(|at| is_reachable(*at, &screens));
    let place = match (saved, window.primary_monitor()?) {
        (Some(at), _) => Some(at),
        (None, Some(screen)) => {
            let (from, size, scale) = (screen.position(), screen.size(), screen.scale_factor());
            let corner = |length: u32, own: f64, margin: f64| length as i32 - ((own + margin) * scale) as i32;
            let x = from.x + corner(size.width, SIZE.0, MARGIN.0);
            Some(PhysicalPosition::new(x, from.y + corner(size.height, SIZE.1, MARGIN.1)))
        }
        (None, None) => None,
    };
    if let Some(at) = place {
        window.set_position(at)?;
    }
    if !main.is_visible()? {
        return Ok(());
    }
    // Showing a window takes the focus, which belongs to whoever is typing.
    let focused = main.is_focused()?;
    window.show()?;
    if focused { main.set_focus() } else { Ok(()) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn comes_back_when_his_monitor_is_gone() {
        let main = (PhysicalPosition::new(0, 0), tauri::PhysicalSize::new(1920, 1080));
        let left = (PhysicalPosition::new(-1920, 0), tauri::PhysicalSize::new(1920, 1080));
        let there = PhysicalPosition::new(-900, 300);
        assert!(is_reachable(there, &[main, left]));
        assert!(!is_reachable(there, &[main]));
        assert!(!is_reachable(PhysicalPosition::new(1900, 300), &[main]));
    }
}
