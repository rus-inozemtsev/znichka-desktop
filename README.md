# Znichka for Mac

A small window that turns a text and small files into a one-time note of [Znichka](https://github.com/rus-inozemtsev/znichka) and copies its link. It is built with [Tauri](https://v2.tauri.app).

## Use

1. Press `⌃⌥⌘Z` in any app or open Znichka from the Dock or the menu bar, type or paste a secret, attach or drop files if you need them, and press `⌘↩`.
2. The first time, sign in on the page that opens in the browser.
3. Paste the link to the recipient. The note opens once at <https://znichka.plotno.by>.

Closing the window hides it, and the app stays in the Dock and in the menu bar. The settings change the global shortcut, turn on the launch at login, sign in or out and check for updates.

If the app runs from the disk image, it offers to move itself to Applications. After that it offers to eject the disk image and move it to the Trash.

Every function works from the keyboard:

| Keys      | Action                            |
| --------- | --------------------------------- |
| `⌃⌥⌘Z`    | open the window from any app      |
| `⌘↩`      | create and copy the link          |
| `⌘N`      | new note                          |
| `⌘O`      | attach files                      |
| `⌘,`      | settings                          |
| `⇧⌘L`     | sign in or sign out               |
| `⇧⌘O`     | open the website                  |
| `⌘U`      | install an update                 |
| `?`, `⌘/` | list of keys                      |
| `Esc`     | close a dialog or hide the window |

The text is encrypted in the window. The service receives only the encrypted text, and the secret stays in the link. The format is described in the [repository of the service](https://github.com/rus-inozemtsev/znichka#how-a-note-is-protected). `ui/crypto.ts` is a copy of `web/lib/crypto.ts` from there, and the tests of both check the same sample note.

The app signs in through the system browser with OAuth and PKCE. The refresh token is in the keychain.

The app looks for new versions in the GitHub releases at launch and then at regular intervals. When there is one, the window offers to install it.

## Development

```bash
bun install
bun tauri dev
```

`ZNICHKA_URL` and `ZNICHKA_AUTH_URL` set other addresses of the services when the app is built.

`ui/plotno.css` holds the design values that all plotno products share.

`bun icons` generates the icons from the ornament in `scripts/icons.ts`.

## Checks

`bun install` sets up a pre-commit hook that checks the window and the scripts with the tools of Bun and the format of the Rust code. Run the same checks by hand:

```bash
bun run check
```

Run the tests of the encryption with `bun test`. Run in `src-tauri`:

```bash
cargo clippy --all-targets -- -D warnings && cargo test
```

## Release

The release uses the Developer ID certificate in the login keychain and the variables `APPLE_SIGNING_IDENTITY`, `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_PATH`, `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` from `~/.tauri/znichka-desktop.env`. The last two sign the updates. Installed apps accept only updates with this key, so keep a copy of it.

1. Change `version` in `package.json` and commit it.
2. Run `bun release:build`. It builds, signs and notarizes the app.
3. Run `bun release:publish`. It creates the release on GitHub, and installed apps find it there.

## License

The code is available under the [Apache License 2.0](LICENSE). You may read, change and distribute it if you keep the license and the [NOTICE](NOTICE) file with the link to the original source.

The interface uses the [Commissioner](https://github.com/kosbarts/Commissioner) font under the SIL Open Font License, see `ui/fonts/OFL.txt`.
