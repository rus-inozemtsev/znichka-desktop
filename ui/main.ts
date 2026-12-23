/**
 * @see https://v2.tauri.app/develop/calling-rust/
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/requestSubmit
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

/** Number of the latest attempt to create a note. */
let attempt = 0;

/** Shows a message under the note. */
function show(message: string, isError = false): void {
  status.textContent = message;
  status.toggleAttribute("data-error", isError);
}

/** Shows the sign-out button only to a signed-in user. */
async function refreshAccount(): Promise<boolean> {
  const isSignedIn = await invoke<boolean>("is_signed_in");
  signOut.hidden = !isSignedIn;
  return isSignedIn;
}

/**
 * Creates a note from the text of the window.
 *
 * - encrypts the text
 * - saves the note and copies its link
 * - clears the text and shows the link
 * - ignores the result if a newer attempt has started
 */
async function createNote(): Promise<void> {
  attempt += 1;
  const current = attempt;
  link.hidden = true;
  try {
    show(
      (await refreshAccount())
        ? "Creating the link…"
        : "Sign in in the browser to continue.",
    );
    const source = text.value;
    const address = await invoke<string>("create_note", {
      ...(await sealNote(source)),
    });
    if (current === attempt) {
      if (text.value === source) {
        text.value = "";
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
  } else if (event.code === "KeyE" && event.shiftKey && !signOut.hidden) {
    event.preventDefault();
    signOut.click();
  }
});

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
