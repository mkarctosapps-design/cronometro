/**
 * Character set without ambiguous glyphs (no 0/O, no 1/I)
 */
const SAFE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates an uppercase 6-character room code.
 */
export function generateRoomCode(): string {
  let result = '';
  for (let i = 0; i < 6; i++) {
    const randomIndex = Math.floor(Math.random() * SAFE_CHARS.length);
    result += SAFE_CHARS[randomIndex];
  }
  return result;
}

/**
 * Validates whether a given string is a valid 6-character room code.
 */
export function isValidRoomCode(code: string): boolean {
  if (!code || typeof code !== 'string') return false;
  const trimmed = code.trim().toUpperCase();
  return /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(trimmed);
}

/**
 * Formats a room code for clean presentation (e.g. "ABC-123")
 */
export function formatRoomCodeDisplay(code: string): string {
  if (!code || code.length !== 6) return code || '';
  return `${code.slice(0, 3)}-${code.slice(3, 6)}`.toUpperCase();
}
