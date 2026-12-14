/**
 * API token checks. Pure: unit-tested in Node.
 */

/** Minimum token length we accept as "set up" (generated tokens are 64 hex chars). */
export const MIN_TOKEN_LENGTH = 32;

/**
 * Compares two tokens in time that doesn't depend on where they first differ,
 * so response timing can't reveal how much of a guessed token is right.
 */
export function tokensEqual(given: unknown, expected: string): boolean {
  if (typeof given !== 'string' || expected.length < MIN_TOKEN_LENGTH) return false;
  let diff = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) {
    diff |= (given.charCodeAt(i % Math.max(1, given.length)) || 0) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}
