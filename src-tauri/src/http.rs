//! @see https://docs.rs/ureq/latest/ureq/struct.Agent.html

use std::{sync::LazyLock, time::Duration};

use ureq::{Agent, Error};

use crate::error::NoteError;

/// Longest duration of a request.
const TIMEOUT: Duration = Duration::from_secs(20);

/// HTTP client. Answers with an error status are returned as usual answers.
pub static CLIENT: LazyLock<Agent> = LazyLock::new(|| {
    Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .http_status_as_error(false)
        .max_redirects(0)
        .build()
        .into()
});

/// Converts an error of the HTTP client.
pub fn convert_error(error: Error) -> NoteError {
    match error {
        Error::Io(_) | Error::HostNotFound | Error::ConnectionFailed | Error::Timeout(_) => {
            NoteError::Offline
        }
        error => NoteError::other(error),
    }
}
