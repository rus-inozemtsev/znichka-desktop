//! @see https://doc.rust-lang.org/std/macro.option_env.html

/// Public address of Znichka. It is also the resource for which access tokens are issued.
pub const ZNICHKA_URL: &str = match option_env!("ZNICHKA_URL") {
    Some(url) => url,
    None => "https://znichka.plotno.by",
};

/// Address of the documentation.
pub const DOCS_URL: &str = "https://plotno.by/docs/znichka";

/// Address of the auth API. It is also the issuer of the tokens.
pub const AUTH_URL: &str = match option_env!("ZNICHKA_AUTH_URL") {
    Some(url) => url,
    None => "https://auth.plotno.by/api/auth",
};

/// Identifier of the app in the auth service.
pub const CLIENT_ID: &str = "znichka-desktop";
