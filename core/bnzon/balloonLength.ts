/**
 * How much text a character can say, in each language. The patcher checks it, and the editor's fields keep to it.
 *
 * The limits are the longest texts of the game itself. The codes in a text ("[[…]]") are not counted.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import type { GameLanguage } from "./gameLanguages.ts";

export const BALLOON_LINES_MAX = 2;

/**
 * How many characters a line of a balloon holds.
 *
 * A Chinese or a Japanese character is about as wide as two Latin letters. In Thai, the vowels and the tones are
 * characters of their own that take no room, so its number is larger.
 */
export const BALLOON_LINE_LENGTH: Readonly<Record<GameLanguage, number>> = {
  USen: 38,
  EUen: 38,
  USfr: 37,
  EUfr: 38,
  USes: 38,
  EUes: 36,
  EUde: 38,
  EUit: 37,
  EUnl: 38,
  EUpl: 38,
  EUru: 34,
  USpt: 36,
  JPja: 20,
  KRko: 24,
  CNzh: 19,
  TWzh: 19,
  THth: 52,
};

/** A conversation has a few pages, with an empty line between two of them. */
export const CONVERSATION_PAGES_MAX = 6;
export const CONVERSATION_PAGE_LINES = 3;
/** How many characters a line of a conversation holds. */
export const CONVERSATION_LINE_LENGTH: Readonly<Record<GameLanguage, number>> = {
  USen: 44,
  EUen: 44,
  USfr: 43,
  EUfr: 43,
  USes: 43,
  EUes: 43,
  EUde: 44,
  EUit: 43,
  EUnl: 43,
  EUpl: 43,
  EUru: 41,
  USpt: 42,
  JPja: 26,
  KRko: 28,
  CNzh: 23,
  TWzh: 22,
  THth: 58,
};
