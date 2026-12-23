/**
 * @see https://bun.sh/docs/test
 */
import { expect, test } from "bun:test";
import {
  deriveKeys,
  isSecret,
  sealNote,
  unsealFiles,
  unsealNote,
} from "../ui/crypto";

/** Secret, identifier and note that every client has to understand. */
const SAMPLE = {
  secret: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
  id: "DbYW-W5JmnsbOnfat5tqhQ",
  ciphertext: "BwcHBwcHBwcHBwcHNE9pOS9G1IPvEtwdpvOzDFk-FfOiNBlGVtYnCBuqimE",
  text: "Знічка ✨",
};

/** Encrypted file of a client that put a single file in a note. */
const SINGLE_FILE = {
  secret: "eKtTwiqIP8Ps3AGt9MftskmrKihvqIAoD_MQnzY6Z1M",
  sealed: "Ane_pLhGRSW8tnJl9kH27p54Raerguxj_ZbKiNnA7MtbZ7W345UxUwAva_hoNvE9TA",
};

/** Returns a text field of a form. */
function field(form: FormData, name: string): string {
  return form.get(name) as string;
}

test("decrypts a note only with its own secret", async () => {
  const text = "пароль: ✨\n".repeat(900);
  const { form, secret } = await sealNote(text);
  const { id, key } = await deriveKeys(secret);
  expect(isSecret(secret)).toBe(true);
  expect(id).toBe(field(form, "id"));
  expect(id).toHaveLength(22);
  expect(form.has("file")).toBe(false);
  expect(await unsealNote(field(form, "ciphertext"), key)).toBe(text);

  const other = await deriveKeys((await sealNote("")).secret);
  expect(other.id).not.toBe(id);
  await expect(
    unsealNote(field(form, "ciphertext"), other.key),
  ).rejects.toThrow();
});

test("encrypts files with their names", async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(5000));
  const { form, secret } = await sealNote("", [
    new File([bytes], "ключ ✨.pem", { type: "text/html" }),
    new File([], "empty"),
    new File(["last"], "ключ ✨.pem"),
  ]);
  const { key } = await deriveKeys(secret);
  const sealed = await (form.get("file") as File).arrayBuffer();
  expect(Buffer.from(sealed).includes("ключ")).toBe(false);
  expect(Buffer.from(sealed).includes(Buffer.from(bytes.subarray(0, 16)))).toBe(
    false,
  );

  const files = await unsealFiles(sealed, key);
  expect(files.map(({ name }) => name)).toEqual([
    "ключ ✨.pem",
    "empty",
    "ключ ✨.pem",
  ]);
  expect(files[1].content.size).toBe(0);
  expect(await files[2].content.text()).toBe("last");
  const [file] = files;
  expect(file.content.type).toBe("application/octet-stream");
  expect(new Uint8Array(await file.content.arrayBuffer())).toEqual(bytes);
  expect(await unsealNote(field(form, "ciphertext"), key)).toBe("");

  const swapped = Buffer.from(sealed).toString("base64url");
  await expect(unsealNote(swapped, key)).rejects.toThrow();
});

test("keeps the format of the notes", async () => {
  const { id, key } = await deriveKeys(SAMPLE.secret);
  expect(id).toBe(SAMPLE.id);
  expect(await unsealNote(SAMPLE.ciphertext, key)).toBe(SAMPLE.text);
});

test("decrypts a single file of an earlier client", async () => {
  const { key } = await deriveKeys(SINGLE_FILE.secret);
  const sealed = Uint8Array.from(Buffer.from(SINGLE_FILE.sealed, "base64url"));
  const [file, ...others] = await unsealFiles(sealed.buffer, key);
  expect(others).toEqual([]);
  expect(file.name).toBe("ключ.txt");
  expect(await file.content.text()).toBe("hello");
  sealed[20] ^= 1;
  await expect(unsealFiles(sealed.buffer, key)).rejects.toThrow();
});

test("rejects damaged secrets", () => {
  expect(isSecret("")).toBe(false);
  expect(isSecret(SAMPLE.secret.slice(1))).toBe(false);
  expect(isSecret(`${SAMPLE.secret}.`)).toBe(false);
});
