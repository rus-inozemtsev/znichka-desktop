//! @see https://docs.rs/security-framework/latest/security_framework/os/macos/passwords/fn.find_generic_password.html

use security_framework::os::macos::passwords::find_generic_password;

/// Name of the keychain item that the versions with a sign-in created.
const SERVICE: &str = "by.plotno.znichka";

/// Account of the keychain item.
const ACCOUNT: &str = "znichka-desktop";

/// Status of the keychain about a missing item.
const NOT_FOUND: i32 = -25300;

/// Deletes the sign-in key that an earlier version of the app left in the keychain.
///
/// - finds the key and deletes it
/// - looks for it again and logs a failure if it is still there
pub fn delete_old_key() {
    match find_generic_password(None, SERVICE, ACCOUNT) {
        Ok((_, item)) => {
            item.delete();
            if find_generic_password(None, SERVICE, ACCOUNT).is_ok() {
                eprintln!("The old sign-in key is still in the keychain");
            }
        }
        Err(error) if error.code() == NOT_FOUND => {}
        Err(error) => eprintln!("Failed to delete the old sign-in key: {error}"),
    }
}
