const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Generates a random 6-character Base36 public ID.
 * Format: uppercase alphanumeric, e.g. "A7K3Q9"
 * 36^6 = ~2.1 billion combinations — sufficient for any foreseeable scale.
 */
export function generatePublicId(length = 6): string {
  let id = "";
  for (let i = 0; i < length; i++) {
    id += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  }
  return id;
}
