/**
 * Finds what a character of the game does while it waits: it stands, it dances, it digs and so on.
 *
 * A character of a map has a field "WaitAnim", which is only a number. It is a place in a list of names, such as
 * "Wait", "WaitDig", "WaitDance". Each kind of character has its own list. These lists are in the program of the game
 * and nowhere else, so they are read there, on the computer of the user.
 *
 * Each name is also a command of the animation graph of the character (`core/formats/asb.ts`).
 */

/** A list in the program: at least three names that start with "Wait". One or more zeros come after each name. */
const LIST = /(?:Wait[A-Za-z0-9_]*\0+){3,}/g;
/** The first name of a list is always this one. */
const FIRST_NAME = "Wait";

/** The lists in the data of the program (`nsoDataSegment`). */
export function findWaitLists(data: Uint8Array): string[][] {
  const runs = new TextDecoder("latin1").decode(data).matchAll(LIST);
  const lists = [...runs].map(([run]) => run.split("\0").filter((name) => name !== ""));
  return lists.filter(([first]) => first === FIRST_NAME);
}

/**
 * The list of a character, from the commands of its animation graph. All the names of its list must be commands of the
 * graph. When several lists are possible, it is the longest one. Null: there is no such list, or the longest ones are
 * not the same.
 */
export function waitListFor(lists: readonly (readonly string[])[], commands: readonly string[]): readonly string[] | null {
  const possible = lists.filter((list) => list.every((name) => commands.includes(name)));
  const longest = Math.max(0, ...possible.map((list) => list.length));
  const [best, ...others] = possible.filter((list) => list.length === longest);
  const isOnlyOne = others.every((list) => list.join() === best?.join());
  return best !== undefined && isOnlyOne ? best : null;
}
