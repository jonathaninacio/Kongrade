/**
 * The languages of the texts, as the editor shows them.
 */

import { GAME_LANGUAGES, type GameLanguage } from "../../../core/bnzon/gameLanguages.ts";
import type { JsonValue } from "../../../core/formats/json.ts";
import { isOneOf } from "../../../core/lists.ts";

export const DEFAULT_LANGUAGE: GameLanguage = "USen";

export const LANGUAGE_NAMES: Readonly<Record<GameLanguage, string>> = {
  USen: "English (America)",
  EUen: "English (Europe)",
  USfr: "French (Canada)",
  EUfr: "French (France)",
  USes: "Spanish (Latin America)",
  EUes: "Spanish (Spain)",
  EUde: "German",
  EUit: "Italian",
  EUnl: "Dutch",
  EUpl: "Polish",
  EUru: "Russian",
  USpt: "Portuguese (Brazil)",
  JPja: "Japanese",
  KRko: "Korean",
  CNzh: "Chinese (simplified)",
  TWzh: "Chinese (traditional)",
  THth: "Thai",
};

export function isGameLanguage(value: JsonValue | undefined): value is GameLanguage {
  return isOneOf(GAME_LANGUAGES, value);
}
