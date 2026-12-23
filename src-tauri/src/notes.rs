//! @see https://github.com/rus-inozemtsev/znichka#api
//! @see https://docs.rs/ureq/latest/ureq/struct.RequestBuilder.html

use std::time::Duration;

use crate::{
    account,
    config::ZNICHKA_URL,
    error::NoteError,
    http::{CLIENT, convert_error},
};

/// Longest duration of the request that sends a note.
const SEND_TIMEOUT: Duration = Duration::from_secs(300);

/// Encrypted note as the body of a form.
pub struct Note {
    /// Type of the body with the boundary of the form.
    pub content_type: String,
    /// Encoded form.
    pub body: Vec<u8>,
}

/// Sends a note to the service and returns the status of the answer.
fn send(note: &Note) -> Result<u16, NoteError> {
    let token = account::access_token()?;
    CLIENT
        .post(format!("{ZNICHKA_URL}/api/notes"))
        .config()
        .timeout_global(Some(SEND_TIMEOUT))
        .build()
        .header("authorization", format!("Bearer {token}"))
        .content_type(&note.content_type)
        .send(&note.body)
        .map(|answer| answer.status().as_u16())
        .map_err(convert_error)
}

/// Saves a note in the service.
///
/// - sends the note
/// - repeats the request with a new access token if the service rejects the current one
pub fn save(note: &Note) -> Result<(), NoteError> {
    let mut status = send(note)?;
    if status == 401 {
        account::expire_access_token();
        status = send(note)?;
    }
    match status {
        201 => Ok(()),
        401 => Err(NoteError::SignedOut),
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
    #[ignore = "needs the service and an auth server that signs in without a user"]
    fn signs_in_and_saves_a_note() {
        account::sign_in(|page| {
            let page = page.to_string();
            std::thread::spawn(move || ureq::get(&page).call().unwrap());
            Ok(())
        })
        .unwrap();
        assert!(account::is_signed_in());
        let note = |id: &str| Note {
            content_type: "application/json".into(),
            body: format!(r#"{{"id":"{id}","ciphertext":"abc"}}"#).into_bytes(),
        };
        save(&note("AAAAAAAAAAAAAAAAAAAAAA")).unwrap();
        account::expire_access_token();
        save(&note("BBBBBBBBBBBBBBBBBBBBBB")).unwrap();
        account::sign_out().unwrap();
        assert!(matches!(
            save(&note("CCCCCCCCCCCCCCCCCCCCCC")),
            Err(NoteError::SignedOut)
        ));
    }
}
