//! New versions of Lamma, from its releases on GitHub. The updater refuses a file that is not
//! signed with our key, and nothing is installed before the person asks for it.

use std::{fmt::Display, time::Duration};

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::{autostart::UPDATED, lock};

const PATIENCE: Duration = Duration::from_secs(30);
/// A stalled download must end some time, or the button waits for ever.
const DOWNLOAD: Duration = Duration::from_secs(15 * 60);

#[derive(Serialize)]
pub struct Found {
    version: String,
    notes: String,
}

fn failed(error: impl Display) -> String {
    format!("could not update: {error}")
}

async fn newer(app: &AppHandle) -> Result<Option<Update>, String> {
    app.updater_builder().installer_arg(UPDATED).timeout(PATIENCE).build().map_err(failed)?.check().await.map_err(failed)
}

#[tauri::command]
pub fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<Found>, String> {
    Ok(newer(&app).await?.map(|update| Found { version: update.version, notes: update.body.unwrap_or_default() }))
}

/// Installs the version the person was shown. On Windows a success never returns: the installer
/// closes Lamma, replaces it and opens it again.
#[tauri::command]
pub async fn install_update(app: AppHandle, version: String) -> Result<(), String> {
    if cfg!(debug_assertions) {
        return Err(failed("this copy runs from its source code"));
    }
    if lock::is_locked(&app) {
        return Err(failed("Lamma is locked"));
    }
    let mut update =
        newer(&app).await?.filter(|update| update.version == version).ok_or_else(|| failed("no longer offered"))?;
    update.timeout = Some(DOWNLOAD);
    let file = update.download(|_, _| {}, || {}).await.map_err(failed)?;
    if let Err(e) = update.install(file) {
        // By now the updater has put away the window and the tray icon.
        eprintln!("{}", failed(e));
        app.restart();
    }
    Ok(())
}
