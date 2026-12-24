//! @see https://v2.tauri.app/learn/window-menu/
//! @see https://docs.rs/tauri/latest/tauri/menu/struct.Menu.html#method.default

use tauri::{
    AppHandle, Wry,
    menu::{HELP_SUBMENU_ID, Menu, MenuItem, MenuItemBuilder},
};

use crate::window;

/// Creates the menu of the app with the documentation in the "Help" submenu.
pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::default(app)?;
    let docs = MenuItemBuilder::new("Docs")
        .handler(|_item: &MenuItem<Wry>, _event| {
            if let Err(error) = window::open_docs() {
                eprintln!("Failed to open the documentation: {error}");
            }
        })
        .build(app)?;
    if let Some(help) = menu.get(HELP_SUBMENU_ID)
        && let Some(help) = help.as_submenu()
    {
        help.append(&docs)?;
    }
    app.set_menu(menu)?;
    Ok(())
}
