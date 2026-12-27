/**
 * Finds the characters that a text of a mod must not have. A mod can come from anyone, and some characters can deceive
 * the reader or break a program:
 *   - the control characters, except the tab and the line breaks;
 *   - the marks that change the direction of the writing: a name could look like another one;
 *   - the invisible "tag" letters: a person does not see them, but an AI reads them;
 *   - the halves of characters, and the numbers that are not characters.
 */
const UNSAFE =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufdd0-\ufdef\ufffe\uffff]|\udb40[\udc00-\udc7f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
const EVERY_UNSAFE = new RegExp(UNSAFE.source, "g");
/**
 * The characters that show nothing. They do no harm in a sentence, but two names could look the same with them. Some
 * writings and the emojis need a few invisible characters (U+200C to U+200F), so these ones are allowed.
 */
const INVISIBLE = /[\u00ad\u115f\u1160\u17b4\u17b5\u180e\u200b\u2060-\u2065\u206a-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb]/;
const EVERY_INVISIBLE = new RegExp(INVISIBLE.source, "g");
const LINE_BREAK_OR_TAB = /[\t\r\n]/;

/** The first unsafe character of a text, such as "U+202E". Null when the text has none. */
export function unsafeCharacter(text: string): string | null {
  return codeOf(UNSAFE.exec(text)?.[0]);
}

/** The first character that a name must not have. A name has one line, and all its characters show. */
export function unsafeNameCharacter(name: string): string | null {
  return codeOf((UNSAFE.exec(name) ?? INVISIBLE.exec(name) ?? LINE_BREAK_OR_TAB.exec(name))?.[0]);
}

export function withoutUnsafeCharacters(text: string): string {
  return text.replace(EVERY_UNSAFE, "");
}

/** A line break or a tab becomes a space. */
export function withoutUnsafeNameCharacters(name: string): string {
  return withoutUnsafeCharacters(name).replace(EVERY_INVISIBLE, "").replace(/[\t\r\n]+/g, " ");
}

/** Names a character by its number, as in the tables of Unicode. */
function codeOf(character: string | undefined): string | null {
  const number = character?.codePointAt(0);
  return number === undefined ? null : `U+${number.toString(16).toUpperCase().padStart(4, "0")}`;
}
