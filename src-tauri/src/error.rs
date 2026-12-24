//! @see https://github.com/rus-inozemtsev/plotno-desktop
//! @see https://doc.rust-lang.org/std/fmt/trait.Display.html
//! @see https://v2.tauri.app/develop/calling-rust/#error-handling

use std::fmt;

use plotno_desktop::error::Error;
use serde::{Serialize, Serializer};

/// Reason why an action failed.
#[derive(Debug)]
pub enum NoteError {
    /// The sender or the service has reached a limit.
    TooManyNotes,
    /// The service cannot be reached.
    Offline,
    /// Any other failure, with its description.
    Failed(String),
}

impl NoteError {
    /// Wraps an unexpected error.
    pub fn other(error: impl fmt::Display) -> Self {
        Self::Failed(error.to_string())
    }
}

impl From<ureq::Error> for NoteError {
    fn from(error: ureq::Error) -> Self {
        match Error::from(error) {
            Error::Offline => Self::Offline,
            error => Self::other(error),
        }
    }
}

impl fmt::Display for NoteError {
    /// Writes a short text for the window.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::TooManyNotes => "Too many notes or files in one day. Please try again later",
            Self::Offline => "No connection",
            Self::Failed(_) => "Something went wrong",
        })
    }
}

impl Serialize for NoteError {
    /// Passes the text of the error to the window.
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}
