const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/**
 * URL-safe random id. Uses getRandomValues instead of randomUUID because the
 * latter is unavailable on insecure origins (e.g. the app opened over LAN http).
 */
export function createId(size = 16): string {
  const bytes = crypto.getRandomValues(new Uint8Array(size));
  let id = "";
  for (const byte of bytes) id += ALPHABET[byte % ALPHABET.length];
  return id;
}
