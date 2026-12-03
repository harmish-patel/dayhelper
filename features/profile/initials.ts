// "Margaret Chen" -> "MC"; single-word names fall back to its first two letters.
// Works on whole characters (code points), so an emoji is never cut in half, and skips words that
// start with anything other than a letter or digit (an emoji, a dash): "🦄 Bart Max III" -> "BI".
const STARTS_WITH_LETTER = /^[\p{L}\p{N}]/u;

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => STARTS_WITH_LETTER.test(part));
  if (parts.length === 0) return '';
  if (parts.length === 1) {
    return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  }
  const first = Array.from(parts[0])[0];
  const last = Array.from(parts[parts.length - 1])[0];
  return (first + last).toUpperCase();
}
