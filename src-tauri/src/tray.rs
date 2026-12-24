//! @see https://github.com/rus-inozemtsev/plotno-desktop
//! @see https://v2.tauri.app/learn/system-tray/

use plotno_desktop::shortcuts;
use tauri::{
    AppHandle, Manager, Wry, include_image,
    menu::{MenuBuilder, MenuItem, MenuItemBuilder},
    tray::TrayIconBuilder,
};

use crate::{shortcut, window};

/// Menu item that starts a note.
struct NoteItem(MenuItem<Wry>);

/// Builds a menu item that runs an action.
fn build_item(app: &AppHandle, text: &str, action: fn(&AppHandle)) -> tauri::Result<MenuItem<Wry>> {
    MenuItemBuilder::new(text)
        .handler(move |item: &MenuItem<Wry>, _event| action(item.app_handle()))
        .build(app)
}

/// Adds the app icon with its menu to the system menu bar.
pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let note = build_item(app, "New Note", window::start_note)?;
    let menu = MenuBuilder::new(app)
        .item(&note)
        .item(&build_item(app, "Open Znichka", window::show)?)
        .separator()
        .item(&build_item(app, "Settings…", window::show_settings)?)
        .item(&build_item(
            app,
            "Check for Updates…",
            plotno_updater::check,
        )?)
        .separator()
        .quit_with_text("Quit Znichka")
        .build()?;
    TrayIconBuilder::new()
        .icon_templated(include_image!("icons/tray.png"))
        .tooltip("Znichka")
        .menu(&menu)
        .build(app)?;
    app.manage(NoteItem(note));
    refresh(app);
    Ok(())
}

/// Shows the current shortcut in the menu.
pub fn refresh(app: &AppHandle) {
    let shortcut = shortcuts::accelerator(app, shortcut::ID);
    if let Err(error) = app.state::<NoteItem>().0.set_accelerator(shortcut) {
        eprintln!("Failed to update the menu: {error}");
    }
}
