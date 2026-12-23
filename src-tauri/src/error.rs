//! @see https://doc.rust-lang.org/std/fmt/trait.Display.html
//! @see https://v2.tauri.app/develop/calling-rust/#error-handling

use std::fmt;

use serde::{Serialize, Serializer};

/// Reason why an action failed.
#[derive(Debug)]
pub enum NoteError {
    /// The user is not signed in.
    SignedOut,
    /// The user did not finish the sign-in.
    SignInCancelled,
    /// The user has too many unopened notes.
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

impl fmt::Display for NoteError {
    /// Writes a short text for the window.
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::SignedOut => "Sign in first",
            Self::SignInCancelled => "You did not finish signing in",
            Self::TooManyNotes => "Too many unread notes or files. Wait until they are opened",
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
