/**
 * Characters a mod's texts never need, and that can deceive or break: control characters (all but the tab and the line
 * breaks), the marks that turn the writing direction around (a name could then read as another one), the invisible
 * "tag" letters (a text no one sees, but an AI reads), half characters and the codes that are no character.
 */
const UNSAFE =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufdd0-\ufdef\ufffe\uffff]|\udb40[\udc00-\udc7f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
const EVERY_UNSAFE = new RegExp(UNSAFE.source, "g");
/**
 * Characters that show nothing: harmless in a sentence, never in a name, which could look the same as another one. The
 * joiners and marks that some writings and the emojis need (U+200C to U+200F) are not among them.
 */
const INVISIBLE = /[\u00ad\u115f\u1160\u17b4\u17b5\u180e\u200b\u2060-\u2065\u206a-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb]/;

/** The first unsafe character of a text, as "U+202E"; null when it has none. */
export function unsafeCharacter(text: string): string | null {
  return codeOf(UNSAFE.exec(text)?.[0]);
}

/** The first character of a one-line name that is unsafe, invisible, or a line break; null when it has none. */
export function unsafeNameCharacter(name: string): string | null {
  return codeOf(UNSAFE.exec(name)?.[0] ?? INVISIBLE.exec(name)?.[0] ?? /[\t\r\n]/.exec(name)?.[0]);
}

/** The text without its unsafe characters. */
export function withoutUnsafeCharacters(text: string): string {
  return text.replace(EVERY_UNSAFE, "");
}

/** A name without the characters that no name may hold (a line break or a tab made a space). */
export function withoutUnsafeNameCharacters(name: string): string {
  return withoutUnsafeCharacters(name).replace(new RegExp(INVISIBLE.source, "g"), "").replace(/[\t\r\n]+/g, " ");
}

function codeOf(character: string | undefined): string | null {
  return character === undefined ? null : `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`;
}
