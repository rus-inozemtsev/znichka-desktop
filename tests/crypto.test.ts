/**
 * @see https://bun.sh/docs/test
 */
import { expect, test } from "bun:test";
import { deriveKeys, isSecret, sealNote, unsealNote } from "../ui/crypto";

/** Secret, identifier and note that every client has to understand. */
const SAMPLE = {
  secret: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
  id: "DbYW-W5JmnsbOnfat5tqhQ",
  ciphertext: "BwcHBwcHBwcHBwcHNE9pOS9G1IPvEtwdpvOzDFk-FfOiNBlGVtYnCBuqimE",
  text: "Знічка ✨",
};

test("decrypts a note only with its own secret", async () => {
  const text = "пароль: ✨\n".repeat(900);
  const note = await sealNote(text);
  const { id, key } = await deriveKeys(note.secret);
  expect(isSecret(note.secret)).toBe(true);
  expect(id).toBe(note.id);
  expect(id).toHaveLength(22);
  expect(await unsealNote(note.ciphertext, key)).toBe(text);

  const other = await deriveKeys((await sealNote("")).secret);
  expect(other.id).not.toBe(id);
  await expect(unsealNote(note.ciphertext, other.key)).rejects.toThrow();
});

test("keeps the format of the notes", async () => {
  const { id, key } = await deriveKeys(SAMPLE.secret);
  expect(id).toBe(SAMPLE.id);
  expect(await unsealNote(SAMPLE.ciphertext, key)).toBe(SAMPLE.text);
});

test("rejects damaged secrets", () => {
  expect(isSecret("")).toBe(false);
  expect(isSecret(SAMPLE.secret.slice(1))).toBe(false);
  expect(isSecret(`${SAMPLE.secret}.`)).toBe(false);
});
