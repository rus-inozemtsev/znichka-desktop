/**
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HkdfParams
 * @see https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams
 */

/** Size of the secret in a link, in bytes. */
const SECRET_SIZE = 32;

/** Size of the initialization vector of AES-GCM, in bytes. */
const IV_SIZE = 12;

/** Size of the number before the list of files or before the name of a single file, in bytes. */
const LENGTH_SIZE = 4;

/** Size of the identifier of a note, in bits. */
const ID_BITS = 128;

/** Shape of a secret in a link. */
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Identifier and encryption key of a note. */
interface NoteKeys {
  id: string;
  key: CryptoKey;
}

/** Form that creates a note in the API, and the secret of its link. */
interface SealedNote {
  form: FormData;
  secret: string;
}

/** File of an opened note. */
export interface NoteFile {
  name: string;
  content: Blob;
}

/** Purpose of encrypted bytes. The kind "file" is a single file in notes of earlier clients. */
type Kind = "text" | "file" | "files";

/** Record of a file in the list before the contents. */
interface FileRecord {
  name: string;
  size: number;
}

/** Bytes that Web Crypto accepts. */
type Bytes = Uint8Array<ArrayBuffer>;

/** Encodes bytes as Base64 that is safe in addresses. */
function encode(bytes: Uint8Array): string {
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join(
    "",
  );
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/** Decodes Base64 that is safe in addresses. */
function decode(text: string): Bytes {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** Builds the HKDF parameters for one purpose. */
function hkdf(purpose: string): HkdfParams {
  return {
    name: "HKDF",
    hash: "SHA-256",
    salt: new Uint8Array(),
    info: new TextEncoder().encode(`znichka ${purpose}`),
  };
}

/** Generates a random text of the given size in bytes. */
function randomText(size: number): string {
  return encode(crypto.getRandomValues(new Uint8Array(size)));
}

/** Generates the claim with which a browser opens a note. */
export function newClaim(): string {
  return randomText(ID_BITS / 8);
}

/** Checks that a text has the shape of a secret. */
export function isSecret(text: string): boolean {
  return SECRET_PATTERN.test(text);
}

/**
 * Derives the identifier and the encryption key of a note from its secret.
 *
 * - imports the secret as HKDF key material
 * - derives the identifier and the key with different purposes
 */
export async function deriveKeys(secret: string): Promise<NoteKeys> {
  const material = await crypto.subtle.importKey(
    "raw",
    decode(secret),
    "HKDF",
    false,
    ["deriveBits", "deriveKey"],
  );
  const id = await crypto.subtle.deriveBits(hkdf("id"), material, ID_BITS);
  const key = await crypto.subtle.deriveKey(
    hkdf("key"),
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { id: encode(new Uint8Array(id)), key };
}

/** Builds the AES-GCM parameters. Bytes of different kinds cannot be exchanged. */
function aesGcm(iv: Bytes, kind: Kind): AesGcmParams {
  return kind === "text"
    ? { name: "AES-GCM", iv }
    : { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(kind) };
}

/** Encrypts bytes with a random initialization vector and puts the vector first. */
async function encrypt(
  bytes: Bytes,
  key: CryptoKey,
  kind: Kind,
): Promise<Bytes> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_SIZE));
  const encrypted = await crypto.subtle.encrypt(aesGcm(iv, kind), key, bytes);
  const result = new Uint8Array(IV_SIZE + encrypted.byteLength);
  result.set(iv);
  result.set(new Uint8Array(encrypted), IV_SIZE);
  return result;
}

/** Decrypts bytes. Throws an error if they were changed or the key is wrong. */
async function decrypt(
  bytes: Bytes,
  key: CryptoKey,
  kind: Kind,
): Promise<Bytes> {
  const iv = bytes.slice(0, IV_SIZE);
  const text = bytes.subarray(IV_SIZE);
  return new Uint8Array(
    await crypto.subtle.decrypt(aesGcm(iv, kind), key, text),
  );
}

/**
 * Joins files into one sequence of bytes.
 *
 * - lists the names and the sizes of the files as JSON
 * - puts the length of the list first, then the list and the contents
 */
async function packFiles(files: File[]): Promise<Bytes> {
  const records: FileRecord[] = files.map(({ name, size }) => ({ name, size }));
  const list = new TextEncoder().encode(JSON.stringify(records));
  const length = new Uint8Array(LENGTH_SIZE);
  new DataView(length.buffer).setUint32(0, list.length);
  return new Uint8Array(await new Blob([length, list, ...files]).arrayBuffer());
}

/** Splits decrypted bytes into the part that has its length first and the rest. */
function splitPacked(bytes: Bytes): { head: string; rest: Bytes } {
  const start = LENGTH_SIZE + new DataView(bytes.buffer).getUint32(0);
  return {
    head: new TextDecoder().decode(bytes.subarray(LENGTH_SIZE, start)),
    rest: bytes.subarray(start),
  };
}

/** Creates a file of an opened note. */
function toNoteFile(name: string, content: Bytes): NoteFile {
  return {
    name,
    content: new Blob([content], { type: "application/octet-stream" }),
  };
}

/**
 * Encrypts a note with a new secret.
 *
 * - generates the secret and derives the identifier and the key
 * - encrypts the text
 * - encrypts the files together with their names, if there are any
 * - puts the result in a form for the API
 */
export async function sealNote(
  text: string,
  files: File[] = [],
): Promise<SealedNote> {
  const secret = randomText(SECRET_SIZE);
  const { id, key } = await deriveKeys(secret);
  const form = new FormData();
  form.set("id", id);
  form.set(
    "ciphertext",
    encode(await encrypt(new TextEncoder().encode(text), key, "text")),
  );
  if (files.length > 0) {
    const sealed = await encrypt(await packFiles(files), key, "files");
    form.set("file", new Blob([sealed]));
  }
  return { form, secret };
}

/** Decrypts the text of a note. */
export async function unsealNote(
  ciphertext: string,
  key: CryptoKey,
): Promise<string> {
  return new TextDecoder().decode(
    await decrypt(decode(ciphertext), key, "text"),
  );
}

/** Decrypts the single file of a note of an earlier client. */
async function unsealSingleFile(
  sealed: Bytes,
  key: CryptoKey,
): Promise<NoteFile[]> {
  const { head, rest } = splitPacked(await decrypt(sealed, key, "file"));
  return [toNoteFile(head, rest)];
}

/**
 * Decrypts the files of a note.
 *
 * - decrypts the bytes as a list of files
 * - if they are of another kind, decrypts them as a single file of an earlier client
 * - splits the contents by the sizes in the list
 */
export async function unsealFiles(
  sealed: ArrayBuffer,
  key: CryptoKey,
): Promise<NoteFile[]> {
  const bytes = new Uint8Array(sealed);
  let packed: Bytes;
  try {
    packed = await decrypt(bytes, key, "files");
  } catch {
    return unsealSingleFile(bytes, key);
  }
  const { head, rest } = splitPacked(packed);
  const records: FileRecord[] = JSON.parse(head);
  let end = 0;
  return records.map(({ name, size }) => {
    end += size;
    return toNoteFile(name, rest.subarray(end - size, end));
  });
}
