/**
 * @see https://developer.mozilla.org/en-US/docs/Web/API/HkdfParams
 * @see https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams
 */

/** Size of the secret in a link, in bytes. */
const SECRET_SIZE = 32;

/** Size of the initialization vector of AES-GCM, in bytes. */
const IV_SIZE = 12;

/** Size of the identifier of a note, in bits. */
const ID_BITS = 128;

/** Shape of a secret in a link. */
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Identifier and encryption key of a note. */
interface NoteKeys {
  id: string;
  key: CryptoKey;
}

/** Note that is ready to be sent to the API, and the secret of its link. */
interface SealedNote {
  id: string;
  ciphertext: string;
  secret: string;
}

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
function decode(text: string): Uint8Array<ArrayBuffer> {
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

/**
 * Encrypts a note with a new secret.
 *
 * - generates the secret and derives the identifier and the key
 * - encrypts the text with a random initialization vector
 * - puts the vector before the encrypted text
 */
export async function sealNote(text: string): Promise<SealedNote> {
  const secret = encode(crypto.getRandomValues(new Uint8Array(SECRET_SIZE)));
  const { id, key } = await deriveKeys(secret);
  const iv = crypto.getRandomValues(new Uint8Array(IV_SIZE));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(text),
  );
  const bytes = new Uint8Array([...iv, ...new Uint8Array(encrypted)]);
  return { id, ciphertext: encode(bytes), secret };
}

/**
 * Decrypts a note.
 *
 * - splits the initialization vector from the encrypted text
 * - throws an error if the note was changed or the key is wrong
 * - returns the text
 */
export async function unsealNote(
  ciphertext: string,
  key: CryptoKey,
): Promise<string> {
  const bytes = decode(ciphertext);
  const text = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, IV_SIZE) },
    key,
    bytes.slice(IV_SIZE),
  );
  return new TextDecoder().decode(text);
}
