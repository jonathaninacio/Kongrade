/**
 * How long a balloon's line may be, by language: shared by the patcher (core/bnzon/parseBnzon.ts) and the editor's
 * fields (editor/viewer/npcDialogue.ts). Without dependencies: the editor's window reads it.
 */

/** The game's text languages (core/bnzon/bnzonTypes.ts GAME_TEXT_LANGUAGES). */
export type BalloonLanguage =
  | "CNzh" | "EUde" | "EUen" | "EUes" | "EUfr" | "EUit" | "EUnl" | "EUpl" | "EUru"
  | "JPja" | "KRko" | "THth" | "TWzh" | "USen" | "USes" | "USfr" | "USpt";

/**
 * The characters a balloon's line holds, at most, by language: the longest line of the game's own balloons in it (the
 * [[…]] tokens not counted). A Chinese or Japanese character is about two Latin letters wide;
 * Thai's vowels and tones are characters of their own that take no room, hence its larger number. The editor holds
 * its fields to the same lengths (editor/viewer/npcDialogue.ts).
 */
export const BALLOON_LINE_LENGTH: Readonly<Record<BalloonLanguage, number>> = {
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

/**
 * A conversation (DK talks to the NPC: its event file "SimpleLookCameraTalk_…", message "<Id>_TalkMessage"): pages
 * separated by an empty line, each of a few lines, a line at most CONVERSATION_LINE_LENGTH[language] characters (the
 * longest of the game's own conversations in that language, the [[…]] tokens not counted; read 2026-12-14 from all of
 * them: 6 pages and 3 lines a page at most).
 */
export const CONVERSATION_PAGES_MAX = 6;
export const CONVERSATION_PAGE_LINES = 3;
export const CONVERSATION_LINE_LENGTH: Readonly<Record<BalloonLanguage, number>> = {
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
