/**
 * @see https://v2.tauri.app/develop/calling-rust/
 * @see https://v2.tauri.app/develop/calling-rust/#accessing-raw-request
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/requestSubmit
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Response/Response
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API/File_drag_and_drop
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
const fileList = find("files");
const fileSize = find("size");
const attachButton = find("attach");
const dropHint = find("drop");
const updateButton = find<HTMLButtonElement>("update");
const updateLabel = find("update-label");

/** Number of bytes in a megabyte. */
const MEGABYTE = 1024 * 1024;

/** Largest total size of the files in a note, in bytes. */
const MAX_TOTAL_SIZE = 20 * MEGABYTE;

/** Largest number of files in a note. */
const MAX_FILES = 100;

/** Text next to the button while there are no files. */
const SIZE_HINT = fileSize.textContent;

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
  row.append(name, formatSize(file.size), button);
  return row;
}

/** Replaces the attached files and shows them. */
function setFiles(next: File[]): void {
  files = next;
  fileList.replaceChildren(...files.map(createRow));
  fileList.hidden = files.length === 0;
  fileSize.textContent =
    files.length === 0
      ? SIZE_HINT
      : `${formatSize(totalSize(files))} of ${formatSize(MAX_TOTAL_SIZE)}`;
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
