//! @see https://docs.rs/security-framework/latest/security_framework/passwords/fn.delete_generic_password.html

use security_framework::passwords::delete_generic_password;

/// Name of the keychain item that the versions with a sign-in created.
const SERVICE: &str = "by.plotno.znichka";

/// Account of the keychain item.
const ACCOUNT: &str = "znichka-desktop";

/// Status of the keychain about a missing item.
const NOT_FOUND: i32 = -25300;

/// Deletes the sign-in key that an earlier version of the app left in the keychain.
pub fn delete_old_key() {
    if let Err(error) = delete_generic_password(SERVICE, ACCOUNT)
        && error.code() != NOT_FOUND
    {
        eprintln!("Failed to delete the old sign-in key: {error}");
    }
}
