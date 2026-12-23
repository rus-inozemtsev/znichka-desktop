/**
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HkdfParams
 * @see https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams
 */

/** Size of the secret in a link, in bytes. */
const SECRET_SIZE = 32;

/** Size of the initialization vector of AES-GCM, in bytes. */
const IV_SIZE = 12;

/** Size of the length of a file name, in bytes. */
const NAME_LENGTH_SIZE = 4;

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

/** Builds the AES-GCM parameters. A file and a text cannot be exchanged. */
function aesGcm(iv: Bytes, kind: "text" | "file"): AesGcmParams {
  return kind === "text"
    ? { name: "AES-GCM", iv }
    : { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(kind) };
}

/** Encrypts bytes with a random initialization vector and puts the vector first. */
async function encrypt(
  bytes: Bytes,
  key: CryptoKey,
  kind: "text" | "file",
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
  kind: "text" | "file",
): Promise<Bytes> {
  const iv = bytes.slice(0, IV_SIZE);
  const text = bytes.subarray(IV_SIZE);
  return new Uint8Array(
    await crypto.subtle.decrypt(aesGcm(iv, kind), key, text),
  );
}

/** Joins the length of the file name, the name and the content of a file. */
async function packFile(file: File): Promise<Bytes> {
  const name = new TextEncoder().encode(file.name);
  const length = new Uint8Array(NAME_LENGTH_SIZE);
  new DataView(length.buffer).setUint32(0, name.length);
  return new Uint8Array(await new Blob([length, name, file]).arrayBuffer());
}

/**
 * Encrypts a note with a new secret.
 *
 * - generates the secret and derives the identifier and the key
 * - encrypts the text
 * - encrypts the file together with its name, if there is one
 * - puts the result in a form for the API
 */
export async function sealNote(text: string, file?: File): Promise<SealedNote> {
  const secret = randomText(SECRET_SIZE);
  const { id, key } = await deriveKeys(secret);
  const form = new FormData();
  form.set("id", id);
  form.set(
    "ciphertext",
    encode(await encrypt(new TextEncoder().encode(text), key, "text")),
  );
  if (file) {
    const sealed = await encrypt(await packFile(file), key, "file");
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

/** Decrypts the file of a note and splits its name from its content. */
export async function unsealFile(
  sealed: ArrayBuffer,
  key: CryptoKey,
): Promise<NoteFile> {
  const bytes = await decrypt(new Uint8Array(sealed), key, "file");
  const start = NAME_LENGTH_SIZE + new DataView(bytes.buffer).getUint32(0);
  return {
    name: new TextDecoder().decode(bytes.subarray(NAME_LENGTH_SIZE, start)),
    content: new Blob([bytes.subarray(start)], {
      type: "application/octet-stream",
    }),
  };
}
