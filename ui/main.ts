/**
 * @see https://v2.tauri.app/develop/calling-rust/
 * @see https://v2.tauri.app/develop/calling-rust/#accessing-raw-request
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/requestSubmit
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Response/Response
 */
import { invoke } from "@tauri-apps/api/core";
import { sealNote } from "./crypto";

/** Finds an element of the window by its identifier. */
function find<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const form = find<HTMLFormElement>("form");
const text = find<HTMLTextAreaElement>("text");
const link = find<HTMLInputElement>("link");
const status = find("status");
const signOut = find("sign-out");
const fileInput = find<HTMLInputElement>("file");
const fileName = find("file-name");
const attachButton = find("attach");
const removeButton = find("remove");
const updateButton = find<HTMLButtonElement>("update");
const updateLabel = find("update-label");

/** Largest size of a file in a note, in bytes. */
const MAX_FILE_SIZE = 5 * 1024 * 1024;

/** Interval between checks for updates, in milliseconds. */
const UPDATE_INTERVAL = 6 * 60 * 60 * 1000;

/** File that is attached to the note. */
let file: File | undefined;

/** Number of the latest attempt to create a note. */
let attempt = 0;

/** Shows a message under the note. */
function show(message: string, isError = false): void {
  status.textContent = message;
  status.toggleAttribute("data-error", isError);
}

/** Attaches a file or removes the attached one. Shows an error if the file is too large. */
function attach(next: File | undefined): void {
  if (next && next.size > MAX_FILE_SIZE) {
    show("The file is too large. You can attach up to 5 MB.", true);
    return;
  }
  file = next;
  fileName.textContent = next?.name ?? "";
  attachButton.hidden = next !== undefined;
  removeButton.hidden = next === undefined;
  text.focus();
}

/** Attaches the first file of a paste or a drop instead of the default action. */
function attachFrom(event: Event, data: DataTransfer | null): void {
  if (data?.files[0]) {
    event.preventDefault();
    attach(data.files[0]);
  }
}

/** Shows the sign-out button only to a signed-in user. */
async function refreshAccount(): Promise<boolean> {
  const isSignedIn = await invoke<boolean>("is_signed_in");
  signOut.hidden = !isSignedIn;
  return isSignedIn;
}

/** Looks for a new version and shows the button that installs it. */
async function findUpdate(): Promise<void> {
  try {
    const version = await invoke<string | null>("find_update");
    updateLabel.textContent = `Update to ${version} and restart`;
    updateButton.hidden = version === null;
  } catch (error) {
    console.error(error);
  }
}

/**
 * Installs the new version, after which the app restarts.
 *
 * - asks to finish the note if the window has one
 * - blocks the button during the installation
 * - shows an error if the installation fails
 */
async function installUpdate(): Promise<void> {
  if (text.value.trim() || file) {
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
 * - does nothing if there is no text and no file
 * - encrypts the text and the file
 * - saves the note and copies its link
 * - clears the note and shows the link
 * - ignores the result if a newer attempt has started
 */
async function createNote(): Promise<void> {
  const source = text.value;
  const attached = file;
  if (!source.trim() && !attached) {
    return;
  }
  attempt += 1;
  const current = attempt;
  link.hidden = true;
  try {
    show(
      (await refreshAccount())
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
      if (file === attached) {
        attach(undefined);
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
  await refreshAccount();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void createNote();
});

window.addEventListener("keydown", (event) => {
  if (!event.metaKey) {
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    form.requestSubmit();
  } else if (event.code === "KeyO") {
    event.preventDefault();
    fileInput.click();
  } else if (event.code === "KeyU" && !updateButton.hidden) {
    event.preventDefault();
    updateButton.click();
  } else if (event.code === "KeyE" && event.shiftKey && !signOut.hidden) {
    event.preventDefault();
    signOut.click();
  }
});

fileInput.addEventListener("change", () => {
  attach(fileInput.files?.[0]);
  fileInput.value = "";
});

attachButton.addEventListener("click", () => fileInput.click());

removeButton.addEventListener("click", () => attach(undefined));

updateButton.addEventListener("click", () => void installUpdate());

window.addEventListener("paste", (event) =>
  attachFrom(event, event.clipboardData),
);

window.addEventListener("dragover", (event) => event.preventDefault());

window.addEventListener("drop", (event) =>
  attachFrom(event, event.dataTransfer),
);

link.addEventListener("focus", () => link.select());

signOut.addEventListener("click", async () => {
  try {
    await invoke("sign_out");
    show("Signed out.");
  } catch (error) {
    show(String(error), true);
  }
  await refreshAccount();
  text.focus();
});

void refreshAccount();

void findUpdate();
setInterval(findUpdate, UPDATE_INTERVAL);
