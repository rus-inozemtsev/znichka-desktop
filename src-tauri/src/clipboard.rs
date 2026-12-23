//! @see https://docs.rs/objc2-app-kit/latest/objc2_app_kit/struct.NSPasteboard.html

use objc2_app_kit::{NSPasteboard, NSPasteboardTypeString};
use objc2_foundation::NSString;

use crate::error::NoteError;

/// Replaces the contents of the clipboard with a text.
pub fn write_text(text: &str) -> Result<(), NoteError> {
    let pasteboard = NSPasteboard::generalPasteboard();
    pasteboard.clearContents();
    let kind = unsafe { NSPasteboardTypeString };
    if pasteboard.setString_forType(&NSString::from_str(text), kind) {
        Ok(())
    } else {
        Err(NoteError::other("the clipboard rejected the text"))
    }
}
