//! @see https://github.com/rus-inozemtsev/plotno-desktop
//! @see https://github.com/rus-inozemtsev/znichka#api
//! @see https://docs.rs/ureq/latest/ureq/struct.RequestBuilder.html

use std::time::Duration;

use plotno_desktop::http::CLIENT;

use crate::{config::ZNICHKA_URL, error::NoteError};

/// Longest duration of the request that sends a note.
const SEND_TIMEOUT: Duration = Duration::from_secs(300);

/// Encrypted note as the body of a form.
pub struct Note {
    /// Type of the body with the boundary of the form.
    pub content_type: String,
    /// Encoded form.
    pub body: Vec<u8>,
}

/// Saves a note in the service.
pub fn save(note: &Note) -> Result<(), NoteError> {
    let answer = CLIENT
        .post(format!("{ZNICHKA_URL}/api/notes"))
        .config()
        .timeout_global(Some(SEND_TIMEOUT))
        .build()
        .content_type(&note.content_type)
        .send(&note.body)?;
    match answer.status().as_u16() {
        201 => Ok(()),
        429 => Err(NoteError::TooManyNotes),
        status => Err(NoteError::Failed(format!("note status {status}"))),
    }
}

/// Builds the link that opens a note.
pub fn link(secret: &str) -> String {
    format!("{ZNICHKA_URL}/n#{secret}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "needs the service"]
    fn saves_a_note() {
        let note = Note {
            content_type: "application/json".into(),
            body: br#"{"id":"AAAAAAAAAAAAAAAAAAAAAA","ciphertext":"abc"}"#.to_vec(),
        };
        save(&note).unwrap();
        assert!(matches!(save(&note), Err(NoteError::Failed(_))));
    }
}
