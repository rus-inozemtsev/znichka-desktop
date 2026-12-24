//! @see https://github.com/rus-inozemtsev/plotno-desktop
//! @see https://v2.tauri.app/develop/calling-rust/
//! @see https://v2.tauri.app/develop/calling-frontend/
//! @see https://v2.tauri.app/plugin/autostart/
//! @see https://docs.rs/tauri/latest/tauri/webview/struct.WebviewWindowBuilder.html#method.from_config

use plotno_desktop::shortcuts;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindowBuilder};
use tauri_plugin_autostart::ManagerExt;

use crate::{
    config::{DOCS_URL, ZNICHKA_URL},
    error::NoteError,
    open_url, shortcut,
};

/// Label of the window.
pub const LABEL: &str = "main";

/// Event that asks the window to run an action.
const ACTION_EVENT: &str = "action";

/// State of the app that the window shows.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct State {
    shortcut: String,
    is_launched_at_login: bool,
    version: String,
}

/// Creates the hidden window from the settings of the app.
///
/// Call it when the data that the commands of the window read is ready.
pub fn create(app: &AppHandle) -> tauri::Result<()> {
    for config in &app.config().app.windows {
        WebviewWindowBuilder::from_config(app, config)?.build()?;
    }
    Ok(())
}

/// Shows the window over the other apps and gives it the focus.
pub fn show(app: &AppHandle) {
    let Some(window) = app.get_webview_window(LABEL) else {
        return;
    };
    let result = app
        .show()
        .and_then(|_| window.unminimize())
        .and_then(|_| window.show())
        .and_then(|_| window.set_focus());
    if let Err(error) = result {
        eprintln!("Failed to show the window: {error}");
    }
}

/// Shows the window and runs an action in it.
fn request(app: &AppHandle, action: &str) {
    show(app);
    if let Err(error) = app.emit(ACTION_EVENT, action) {
        eprintln!("Failed to run the action {action}: {error}");
    }
}

/// Shows the window with the cursor in the note.
pub fn start_note(app: &AppHandle) {
    request(app, "note");
}

/// Shows the window with the settings.
pub fn show_settings(app: &AppHandle) {
    request(app, "settings");
}

/// Returns the state of the app.
#[tauri::command(async)]
pub fn get_state(app: AppHandle) -> State {
    State {
        shortcut: shortcuts::label(&app, shortcut::ID).unwrap_or_default(),
        is_launched_at_login: app.autolaunch().is_enabled().unwrap_or(false),
        version: app.package_info().version.to_string(),
    }
}

/// Replaces the shortcut and returns the text of the error if it fails.
#[tauri::command(async)]
pub fn set_shortcut(app: AppHandle, shortcut: &str) -> Result<(), String> {
    shortcut::change(&app, shortcut)
}

/// Turns the launch at login on or off.
#[tauri::command(async)]
pub fn set_launch_at_login(app: AppHandle, is_enabled: bool) -> Result<(), NoteError> {
    let launcher = app.autolaunch();
    if is_enabled {
        launcher.enable()
    } else {
        launcher.disable()
    }
    .map_err(NoteError::other)
}

/// Opens the website.
#[tauri::command(async)]
pub fn open_website() -> Result<(), NoteError> {
    open_url(ZNICHKA_URL)
}

/// Opens the documentation.
#[tauri::command(async)]
pub fn open_docs() -> Result<(), NoteError> {
    open_url(DOCS_URL)
}

/// Hides the app and returns the focus to the previous one.
#[tauri::command]
pub fn dismiss(app: AppHandle) -> tauri::Result<()> {
    app.hide()
}
