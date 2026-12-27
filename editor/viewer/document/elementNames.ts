/**
 * The names that the user gives to the elements and to the groups.
 */

/** The longest name of an element or of a group. */
export const ELEMENT_NAME_MAX = 60;

const CONTROL_CHARACTER = /\p{Cc}/u;

/**
 * The name that the user typed, with its spaces tidied. Null when it is empty, too long, or has a character that nobody
 * can see.
 */
export function elementName(typed: string, longest = ELEMENT_NAME_MAX): string | null {
  const name = typed.replace(/\s+/g, " ").trim();
  return name === "" || name.length > longest || CONTROL_CHARACTER.test(name) ? null : name;
}
