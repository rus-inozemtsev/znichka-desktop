//! @see https://github.com/rus-inozemtsev/znichka#api
//! @see https://docs.rs/ureq/latest/ureq/struct.RequestBuilder.html

use serde::Serialize;

use crate::{
    account,
    config::ZNICHKA_URL,
    error::NoteError,
    http::{CLIENT, convert_error},
};

/// Encrypted note.
#[derive(Serialize)]
pub struct Note {
    /// Identifier that is derived from the secret of the link.
    pub id: String,
    /// Encrypted text.
    pub ciphertext: String,
}

/// Sends a note to the service and returns the status of the answer.
fn send(note: &Note) -> Result<u16, NoteError> {
    let token = account::access_token()?;
    CLIENT
        .post(format!("{ZNICHKA_URL}/api/notes"))
        .header("authorization", format!("Bearer {token}"))
        .send_json(note)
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
            id: id.into(),
            ciphertext: "abc".into(),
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
