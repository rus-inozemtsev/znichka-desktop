//! @see https://v2.tauri.app/develop/calling-rust/
//! @see https://v2.tauri.app/develop/calling-rust/#accessing-raw-request
//! @see https://docs.rs/tauri/latest/tauri/async_runtime/fn.spawn_blocking.html
//! @see https://ss64.com/mac/open.html

mod account;
mod callback;
mod clipboard;
mod config;
mod error;
mod http;
mod keychain;
mod notes;
mod updates;

use std::process::Command;

use tauri::{
    AppHandle, WebviewWindow,
    async_runtime::spawn_blocking,
    ipc::{InvokeBody, Request},
};

use crate::{error::NoteError, notes::Note};

/// Opens an address in the default browser.
fn open_url(url: &str) -> Result<(), NoteError> {
    let status = Command::new("/usr/bin/open")
        .arg(url)
        .status()
        .map_err(NoteError::other)?;
    if status.success() {
        Ok(())
    } else {
        Err(NoteError::other("the browser did not open"))
    }
}

/// Runs an action on a thread where it can block.
async fn run<T: Send + 'static>(
    action: impl FnOnce() -> Result<T, NoteError> + Send + 'static,
) -> Result<T, NoteError> {
    let result = spawn_blocking(action).await.map_err(NoteError::other)?;
    if let Err(NoteError::Failed(details)) = &result {
        eprintln!("The action failed: {details}");
    }
    result
}

/// Reads a header of a call from the window.
fn read_header(request: &Request<'_>, name: &str) -> Result<String, NoteError> {
    request
        .headers()
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(Into::into)
        .ok_or_else(|| NoteError::other(format!("no header {name}")))
}

/// Saves an encrypted note and copies its link.
///
/// - takes the form from the body of the call, its type and the secret from the headers
/// - sends the form to the service, after a sign-in if the user is signed out
/// - copies the link with the secret to the clipboard
/// - returns the link
#[tauri::command]
async fn create_note(window: WebviewWindow, request: Request<'_>) -> Result<String, NoteError> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err(NoteError::other("the body is not binary"));
    };
    let note = Note {
        content_type: read_header(&request, "form-type")?,
        body: body.clone(),
    };
    let secret = read_header(&request, "secret")?;
    run(move || {
        match notes::save(&note) {
            Err(NoteError::SignedOut) => {
                account::sign_in(open_url)?;
                window.set_focus().map_err(NoteError::other)?;
                notes::save(&note)
            }
            result => result,
        }?;
        let link = notes::link(&secret);
        clipboard::write_text(&link)?;
        Ok(link)
    })
    .await
}

/// Returns true if the user is signed in.
#[tauri::command]
fn is_signed_in() -> bool {
    account::is_signed_in()
}

/// Returns the version of the available update.
#[tauri::command]
async fn find_update(app: AppHandle) -> Result<Option<String>, NoteError> {
    let update = updates::find(&app).await?;
    Ok(update.map(|update| update.version))
}

/// Installs the available update and restarts the app.
#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), NoteError> {
    updates::install(&app).await
}

/// Signs the user out.
#[tauri::command]
async fn sign_out() -> Result<(), NoteError> {
    run(account::sign_out).await
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            create_note,
            find_update,
            install_update,
            is_signed_in,
            sign_out
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
