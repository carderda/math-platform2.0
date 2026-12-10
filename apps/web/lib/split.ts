/** Splits a line at its first "=" so the three cells can line up; a line with no "=" sits in the left cell. */
export function splitAtEquals(text: string): [string, string | null] {
  const i = text.indexOf("=");
  return i < 0 ? [text.trim(), null] : [text.slice(0, i).trim(), text.slice(i + 1).trim()];
}
