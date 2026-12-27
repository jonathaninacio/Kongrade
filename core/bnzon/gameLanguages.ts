/**
 * The languages of the game's texts. The game keeps the texts of each one in "Mals/<language>.Product…".
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

export const GAME_LANGUAGES = [
  "USen", "EUen", "USfr", "EUfr", "USes", "EUes", "EUde", "EUit", "EUnl", "EUpl", "EUru", "USpt", "JPja", "KRko", "CNzh", "TWzh", "THth",
] as const;

export type GameLanguage = (typeof GAME_LANGUAGES)[number];

/** A text by language. */
export type TextsByLanguage = Readonly<Partial<Record<GameLanguage, string>>>;
