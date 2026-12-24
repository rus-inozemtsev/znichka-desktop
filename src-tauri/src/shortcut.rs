//! @see https://github.com/rus-inozemtsev/plotno-desktop#global-shortcuts

use plotno_desktop::shortcuts::{self, Action, Error, Options, Storage};
use tauri::AppHandle;

use crate::{tray, window};

/// Id of the action with the shortcut.
pub const ID: &str = "shortcut";

/// Settings of the global shortcut.
pub static OPTIONS: Options = Options {
    actions: &[Action {
        id: ID,
        key: "KeyZ",
        run: window::start_note,
    }],
    storage: Storage::File("settings.json"),
    is_space_allowed: false,
    is_control_or_option_required: false,
};

/// Replaces the shortcut and shows it in the menu. Returns the text of the error if it fails.
pub fn change(app: &AppHandle, text: &str) -> Result<(), String> {
    shortcuts::change(app, ID, text).map_err(|error| match error {
        Error::NotAllowed => "Use at least two of ⌃⌥⇧⌘ with a letter or a digit.".to_string(),
        Error::Taken | Error::UsedByAction => "Another app uses this shortcut.".to_string(),
        Error::Failed(details) => {
            eprintln!("Failed to change the shortcut: {details}");
            "Something went wrong".to_string()
        }
    })?;
    tray::refresh(app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_names_of_the_released_versions() {
        let [action] = OPTIONS.actions else {
            panic!("the app has one global shortcut");
        };
        assert_eq!((action.id, action.key), ("shortcut", "KeyZ"));
        assert!(matches!(OPTIONS.storage, Storage::File("settings.json")));
    }
}
