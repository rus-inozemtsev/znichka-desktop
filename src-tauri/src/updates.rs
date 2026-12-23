//! @see https://v2.tauri.app/plugin/updater/
//! @see https://docs.rs/tauri/latest/tauri/struct.AppHandle.html#method.restart

use tauri::AppHandle;
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::error::NoteError;

/// Logs an unexpected error and wraps it.
fn fail(error: tauri_plugin_updater::Error) -> NoteError {
    eprintln!("The update failed: {error}");
    NoteError::other(error)
}

/// Looks for a new version.
pub async fn find(app: &AppHandle) -> Result<Option<Update>, NoteError> {
    app.updater().map_err(fail)?.check().await.map_err(fail)
}

/// Installs a new version if there is one.
///
/// - downloads the new version and checks its signature
/// - replaces the app
/// - restarts the app
pub async fn install(app: &AppHandle) -> Result<(), NoteError> {
    let Some(update) = find(app).await? else {
        return Ok(());
    };
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(fail)?;
    app.restart()
}
