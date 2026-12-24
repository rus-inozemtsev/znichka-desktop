//! @see https://doc.rust-lang.org/std/macro.option_env.html

/// Public address of Znichka.
pub const ZNICHKA_URL: &str = match option_env!("ZNICHKA_URL") {
    Some(url) => url,
    None => "https://znichka.plotno.by",
};

/// Address of the documentation.
pub const DOCS_URL: &str = "https://plotno.by/docs/znichka";
