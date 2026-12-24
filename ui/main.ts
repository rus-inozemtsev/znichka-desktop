/**
 * @see https://v2.tauri.app/develop/calling-rust/
 * @see https://v2.tauri.app/develop/calling-rust/#accessing-raw-request
 * @see https://v2.tauri.app/reference/javascript/api/namespacewindow/#isfullscreen
 * @see https://v2.tauri.app/develop/calling-frontend/#event-system
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal
 * @see https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/requestSubmit
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Response/Response
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API/File_drag_and_drop
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { sealNote } from "./crypto";

/** Finds an element of the window by its identifier. */
function find<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const form = find<HTMLFormElement>("form");
const text = find<HTMLTextAreaElement>("text");
const link = find<HTMLInputElement>("link");
const status = find("status");
const fileInput = find<HTMLInputElement>("file");
const fileList = find("files");
const fileSize = find("size");
const attachButton = find("attach");
const dropHint = find("drop");
const updateButton = find<HTMLButtonElement>("update");
const updateLabel = find("update-label");
const settings = find<HTMLDialogElement>("settings");
const settingsStatus = find("settings-status");
const shortcutButton = find("shortcut");
const autostart = find<HTMLInputElement>("autostart");
const account = find("account");
const accountButton = find<HTMLButtonElement>("toggle-account");
const versionLabel = find("version");
const checkButton = find<HTMLButtonElement>("check-updates");
const keys = find<HTMLDialogElement>("keys");
const globalKey = find("global-key");

/** State of the app. */
interface AppState {
  shortcut: string;
  isSignedIn: boolean;
  isLaunchedAtLogin: boolean;
  version: string;
}

/** Actions that the menu bar icon and the global shortcut request. */
const ACTIONS: Record<string, () => void> = {
  note: startNote,
  settings: openSettings,
  updates: () => {
    openSettings();
    void checkUpdates();
  },
};

/** Number of bytes in a megabyte. */
const MEGABYTE = 1024 * 1024;

/** Largest total size of the files in a note, in bytes. */
const MAX_TOTAL_SIZE = 20 * MEGABYTE;

/** Largest number of files in a note. */
const MAX_FILES = 100;

/** Time without drag events after which the drag is over, in milliseconds. */
const DRAG_TIMEOUT = 500;

/** Interval between checks for updates, in milliseconds. */
const UPDATE_INTERVAL = 6 * 60 * 60 * 1000;

/** Files that are attached to the note. */
let files: File[] = [];

/** Timer that hides the hint of a drag. */
let dragTimer: ReturnType<typeof setTimeout> | undefined;

/** Number of the latest attempt to create a note. */
let attempt = 0;

/** Shows a message under the note. */
function show(message: string, isError = false): void {
  status.textContent = message;
  status.toggleAttribute("data-error", isError);
}

/** Shows a message in the settings. */
function showInSettings(message: string, isError = false): void {
  settingsStatus.textContent = message;
  settingsStatus.toggleAttribute("data-error", isError);
}

/** Formats a size in kilobytes, or in megabytes if it is at least one. */
function formatSize(size: number): string {
  return size < MEGABYTE
    ? `${Math.ceil(size / 1024)} KB`
    : `${(size / MEGABYTE).toFixed(1)} MB`;
}

/** Returns the total size of files, in bytes. */
function totalSize(items: File[]): number {
  return items.reduce((total, { size }) => total + size, 0);
}

/** Creates the row of an attached file with a button that removes it. */
function createRow(file: File): HTMLLIElement {
  const row = document.createElement("li");
  const name = document.createElement("span");
  name.textContent = file.name;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Remove";
  button.ariaLabel = `Remove ${file.name}`;
  button.addEventListener("click", () => {
    setFiles(files.filter((item) => item !== file));
    text.focus();
  });
  const size = document.createElement("small");
  size.textContent = formatSize(file.size);
  row.append(name, size, button);
  return row;
}

/** Replaces the attached files and shows them. */
function setFiles(next: File[]): void {
  files = next;
  fileList.replaceChildren(...files.map(createRow));
  fileList.hidden = files.length === 0;
  fileSize.textContent =
    files.length === 0
      ? ""
      : `${(totalSize(files) / MEGABYTE).toFixed(1)} / ${MAX_TOTAL_SIZE / MEGABYTE} MB`;
}

/** Attaches files. Shows an error if there are too many or they are too large. */
function attach(added: File[]): void {
  const next = [...files, ...added];
  if (next.length > MAX_FILES || totalSize(next) > MAX_TOTAL_SIZE) {
    show("You can attach up to 100 files, 20 MB in total.", true);
    return;
  }
  setFiles(next);
  if (status.hasAttribute("data-error")) {
    show("");
  }
  text.focus();
}

/** Attaches pasted or dropped files. Shows an error if there is a folder. */
function attachFrom(data: DataTransfer): void {
  const hasFolder = Array.from(data.items).some(
    (item) => item.webkitGetAsEntry()?.isDirectory,
  );
  if (hasFolder) {
    show("You cannot attach a folder. Compress it first.", true);
  } else {
    attach(Array.from(data.files));
  }
}

/** Hides the hint of a drag. */
function finishDrag(): void {
  clearTimeout(dragTimer);
  dropHint.hidden = true;
}

/**
 * Handles files that are dragged over the window.
 *
 * - ignores drags without files
 * - shows the hint while the files are over the window
 * - attaches the dropped files
 */
function handleDrag(event: DragEvent): void {
  const data = event.dataTransfer;
  if (!data?.types.includes("Files")) {
    return;
  }
  event.preventDefault();
  if (event.type === "drop") {
    finishDrag();
    attachFrom(data);
    return;
  }
  dropHint.hidden = false;
  clearTimeout(dragTimer);
  dragTimer = setTimeout(finishDrag, DRAG_TIMEOUT);
}

/** Loads the state of the app and shows it in the settings and in the list of keys. */
async function refreshState(): Promise<AppState> {
  const state = await invoke<AppState>("get_state");
  shortcutButton.textContent = state.shortcut;
  globalKey.textContent = state.shortcut;
  autostart.checked = state.isLaunchedAtLogin;
  account.textContent = state.isSignedIn
    ? "You are signed in"
    : "Sign in to create links";
  accountButton.textContent = state.isSignedIn ? "Sign out" : "Sign in";
  versionLabel.textContent = `Version ${state.version}`;
  return state;
}

/** Shows what the window does, how to open it and when the sign-in is needed. */
async function showHint(): Promise<void> {
  const { shortcut, isSignedIn } = await refreshState();
  show(
    `A link opens once, within 7 days. ${shortcut} opens this window from any app.${
      isSignedIn ? "" : " The first link asks you to sign in in the browser."
    }`,
  );
}

/** Opens the settings instead of the list of keys. */
function openSettings(): void {
  keys.close();
  if (!settings.open) {
    showInSettings("");
    settings.showModal();
  }
  void refreshState();
}

/** Opens the list of keys instead of the settings. */
function openKeys(): void {
  settings.close();
  if (!keys.open) {
    keys.showModal();
  }
}

/** Hides the last link and moves the focus to the note. */
function startNote(): void {
  settings.close();
  keys.close();
  link.hidden = true;
  text.focus();
}

/** Signs the user in or out. */
async function toggleAccount(): Promise<void> {
  accountButton.disabled = true;
  const report = settings.open ? showInSettings : show;
  try {
    const { isSignedIn } = await refreshState();
    report(isSignedIn ? "" : "Sign in in the browser to continue.");
    await invoke(isSignedIn ? "sign_out" : "sign_in");
    report(isSignedIn ? "Signed out." : "Signed in.");
  } catch (error) {
    report(String(error), true);
  }
  accountButton.disabled = false;
  await refreshState();
}

/** Signs the user out if they are signed in. */
async function signOut(): Promise<void> {
  if ((await refreshState()).isSignedIn) {
    await toggleAccount();
  }
}

/** Opens a page of the product in the browser. */
async function openPage(command: "open_docs" | "open_website"): Promise<void> {
  const report = settings.open ? showInSettings : show;
  try {
    await invoke(command);
  } catch (error) {
    report(String(error), true);
  }
}

/** Turns the launch at login on or off. */
async function changeAutostart(): Promise<void> {
  try {
    await invoke("set_launch_at_login", { isEnabled: autostart.checked });
    showInSettings("");
  } catch (error) {
    showInSettings(String(error), true);
  }
  await refreshState();
}

/** Starts waiting for a new global shortcut. */
function startRecording(): void {
  shortcutButton.toggleAttribute("data-recording", true);
  shortcutButton.textContent = "Press the keys";
  showInSettings("");
}

/** Stops waiting for a new global shortcut and shows the current one. */
function stopRecording(): void {
  if (shortcutButton.hasAttribute("data-recording")) {
    shortcutButton.removeAttribute("data-recording");
    void refreshState();
  }
}

/**
 * Takes the new global shortcut from the pressed keys.
 *
 * - waits until a key that is not a modifier is pressed
 * - leaves the shortcut unchanged if the key is Escape or Tab
 * - replaces the shortcut, or shows why it is not possible
 */
async function recordShortcut(event: KeyboardEvent): Promise<void> {
  if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) {
    return;
  }
  if (event.code === "Tab") {
    stopRecording();
    return;
  }
  event.preventDefault();
  if (event.code !== "Escape") {
    const shortcut = [
      event.ctrlKey && "Control",
      event.altKey && "Alt",
      event.shiftKey && "Shift",
      event.metaKey && "Super",
      event.code,
    ]
      .filter(Boolean)
      .join("+");
    try {
      await invoke("set_shortcut", { shortcut });
      showInSettings("");
    } catch (error) {
      showInSettings(String(error), true);
    }
  }
  stopRecording();
}

/** Marks the document while the window fills the screen and has no buttons. */
async function refreshFullscreen(): Promise<void> {
  const isFullscreen = await getCurrentWindow().isFullscreen();
  document.documentElement.toggleAttribute("data-fullscreen", isFullscreen);
}

/** Looks for a new version, shows the button that installs it and returns its number. */
async function findUpdate(): Promise<string | null> {
  const version = await invoke<string | null>("find_update");
  updateLabel.textContent = `Update to ${version} and restart`;
  updateButton.hidden = version === null;
  return version;
}

/** Looks for a new version without messages. */
async function findUpdateSilently(): Promise<void> {
  try {
    await findUpdate();
  } catch (error) {
    console.error(error);
  }
}

/** Looks for a new version and shows the result in the settings. */
async function checkUpdates(): Promise<void> {
  checkButton.disabled = true;
  showInSettings("Looking for a new version…");
  try {
    const version = await findUpdate();
    showInSettings(
      version
        ? `Version ${version} is available. Close the settings and press ⌘U.`
        : "You have the latest version.",
    );
  } catch (error) {
    showInSettings(String(error), true);
  }
  checkButton.disabled = false;
}

/**
 * Installs the new version, after which the app restarts.
 *
 * - asks to finish the note if the window has one
 * - blocks the button during the installation
 * - shows an error if the installation fails
 */
async function installUpdate(): Promise<void> {
  if (text.value.trim() || files.length > 0) {
    show("Finish or clear the note first: the app will restart.", true);
    return;
  }
  updateButton.disabled = true;
  show("Installing the update…");
  try {
    await invoke("install_update");
  } catch (error) {
    show(String(error), true);
  }
  updateButton.disabled = false;
}

/**
 * Creates a note from the text of the window.
 *
 * - does nothing if there is no text and no files
 * - encrypts the text and the files
 * - saves the note and copies its link
 * - clears the note and shows the link
 * - ignores the result if a newer attempt has started
 */
async function createNote(): Promise<void> {
  const source = text.value;
  const attached = files;
  if (!source.trim() && attached.length === 0) {
    return;
  }
  attempt += 1;
  const current = attempt;
  link.hidden = true;
  try {
    show(
      (await refreshState()).isSignedIn
        ? "Creating the link…"
        : "Sign in in the browser to continue.",
    );
    const { form: note, secret } = await sealNote(source, attached);
    const encoded = new Response(note);
    const address = await invoke<string>(
      "create_note",
      await encoded.arrayBuffer(),
      {
        headers: {
          "form-type": encoded.headers.get("content-type") ?? "",
          secret,
        },
      },
    );
    if (current === attempt) {
      if (text.value === source) {
        text.value = "";
      }
      if (files === attached) {
        setFiles([]);
      }
      link.value = address;
      link.hidden = false;
      text.focus();
      show("The link is copied. It opens once, within 7 days.");
    }
  } catch (error) {
    if (current === attempt) {
      show(String(error), true);
    }
  }
  await refreshState();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void createNote();
});

/**
 * Finds the action of a key.
 *
 * - identifies a letter by its position, so that every keyboard layout works
 * - returns the actions of the note only while no dialog is open
 */
function findAction(event: KeyboardEvent): (() => void) | undefined {
  const isDialogOpen = settings.open || keys.open;
  const isField =
    event.target instanceof HTMLElement &&
    event.target.matches("textarea, input:not([type=checkbox])");
  if (!event.metaKey) {
    if (event.key === "Escape" && !isDialogOpen) {
      return () => void invoke("dismiss");
    }
    return event.code === "Slash" && event.shiftKey && !isField
      ? openKeys
      : undefined;
  }
  if (event.shiftKey) {
    return {
      KeyL: () => void toggleAccount(),
      KeyE: () => void signOut(),
      KeyO: () => void openPage("open_website"),
      Slash: openKeys,
    }[event.code];
  }
  const action = { Comma: openSettings, Slash: openKeys, KeyN: startNote }[
    event.code
  ];
  if (action || isDialogOpen) {
    return action;
  }
  if (event.key === "Enter") {
    return () => form.requestSubmit();
  }
  return {
    KeyO: () => fileInput.click(),
    KeyU: () => {
      if (!updateButton.hidden) {
        updateButton.click();
      }
    },
  }[event.code];
}

window.addEventListener("keydown", (event) => {
  if (event.isComposing) {
    return;
  }
  if (shortcutButton.hasAttribute("data-recording")) {
    void recordShortcut(event);
    return;
  }
  const action = findAction(event);
  if (action) {
    event.preventDefault();
    if (!event.repeat) {
      action();
    }
  }
});

fileInput.addEventListener("change", () => {
  attach(Array.from(fileInput.files ?? []));
  fileInput.value = "";
});

attachButton.addEventListener("click", () => fileInput.click());

updateButton.addEventListener("click", () => void installUpdate());

window.addEventListener("paste", (event) => {
  if (event.clipboardData?.files.length) {
    event.preventDefault();
    attachFrom(event.clipboardData);
  }
});

window.addEventListener("dragover", handleDrag);

window.addEventListener("drop", handleDrag);

link.addEventListener("focus", () => link.select());

find("open-settings").addEventListener("click", openSettings);

find("open-keys").addEventListener("click", openKeys);

find("open-website").addEventListener(
  "click",
  () => void openPage("open_website"),
);

find("open-docs").addEventListener("click", () => void openPage("open_docs"));

shortcutButton.addEventListener("click", startRecording);

shortcutButton.addEventListener("blur", stopRecording);

autostart.addEventListener("change", () => void changeAutostart());

accountButton.addEventListener("click", () => void toggleAccount());

checkButton.addEventListener("click", () => void checkUpdates());

for (const dialog of [settings, keys]) {
  dialog.addEventListener("close", () => text.focus());
}

window.addEventListener("blur", () => {
  document.documentElement.dataset.window = "inactive";
});

window.addEventListener("focus", () => {
  delete document.documentElement.dataset.window;
});

window.addEventListener("resize", () => void refreshFullscreen());

void listen<string>("action", ({ payload }) => ACTIONS[payload]?.());

void showHint();

void findUpdateSilently();
setInterval(findUpdateSilently, UPDATE_INTERVAL);
