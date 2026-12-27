/** The texts of the game in each of its languages. */

import type { GameLanguage } from "../../../core/bnzon/gameLanguages.ts";

/** Texts by language, then by key. A language without any of these texts is not there. */
export type TextsOfGame = Readonly<Partial<Record<GameLanguage, Readonly<Record<string, string>>>>>;
