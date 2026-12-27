/**
 * The codes that a text of the game can have. A code is not shown: it changes the colour or the size of the next
 * characters, makes a pause, or puts an icon or a number in the text.
 *
 * In the texts of a mod, a code is written between double brackets: "[[group.type]]" or "[[group.type:parameters]]".
 * The parameters are numbers of 16 bits, in hexadecimal. For example, "[[0.3:0001]]" changes the colour.
 */

export interface TextCode {
  readonly group: number;
  readonly type: number;
  readonly parameters: readonly number[];
}

/**
 * A part of a text: some characters, or a mark between double brackets. `written` is the mark as it is in the text.
 * `code` is null when the mark is not written like a code.
 */
export type TextPart = { readonly plain: string } | { readonly written: string; readonly code: TextCode | null };

/** A mark cannot have a bracket inside it. So a text full of brackets is still read in one pass. */
const MARK = /\[\[([^[\]]*)\]\]/g;
const CODE = /^(\d{1,5})\.(\d{1,5})(?::((?:[0-9a-fA-F]{4})+))?$/;
/** How many hexadecimal digits a parameter has. */
const PARAMETER_DIGITS = 4;

/** Cuts a text into its characters and its marks. */
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const mark of text.matchAll(MARK)) {
    if (mark.index > from) {
      parts.push({ plain: text.slice(from, mark.index) });
    }
    parts.push({ written: mark[0], code: readCode(mark[1] ?? "") });
    from = mark.index + mark[0].length;
  }
  if (from < text.length) {
    parts.push({ plain: text.slice(from) });
  }
  return parts;
}

/** Reads what is between the brackets of a mark. */
function readCode(content: string): TextCode | null {
  const found = CODE.exec(content);
  if (found === null) {
    return null;
  }
  const digits = found[3] ?? "";
  const parameters = Array.from({ length: digits.length / PARAMETER_DIGITS }, (_, index) =>
    Number.parseInt(digits.slice(PARAMETER_DIGITS * index, PARAMETER_DIGITS * (index + 1)), 16),
  );
  return { group: Number(found[1]), type: Number(found[2]), parameters };
}

/** The characters that the player sees. */
export function withoutTextCodes(text: string): string {
  return text.replace(MARK, "");
}

/** A code as a text writes it. The same code always gives the same text, with small letters. */
export function writtenTextCode({ group, type, parameters }: TextCode): string {
  const digits = parameters.map((parameter) => parameter.toString(16).padStart(PARAMETER_DIGITS, "0")).join("");
  return `[[${group}.${type}${digits === "" ? "" : `:${digits}`}]]`;
}
