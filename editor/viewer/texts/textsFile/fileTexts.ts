/**
 * What a file of texts holds: all the texts of one element, in every language.
 *
 * The user exports the file, and gives it to a person or an AI that fills the missing languages. The editor then reads
 * it back. The editor itself never sends a text to a service.
 */

import type { TextsByLanguage } from "../../../../core/bnzon/gameLanguages.ts";
import type { TextShape } from "../textShape.ts";

export type TextOwnerKind = "NPC" | "BANANA" | "CHECKPOINT";

export interface FileText {
  readonly key: string;
  /** When the player sees the text, or where. */
  readonly about: string;
  readonly shape: TextShape;
  readonly texts: TextsByLanguage;
}

/** An element of the mod that has texts. */
export interface TextOwner {
  readonly kind: TextOwnerKind;
  readonly id: string;
  readonly label: string;
  readonly texts: readonly FileText[];
}

/** The texts of an element, by key, as a file gives them. */
export type FilledTexts = ReadonlyMap<string, TextsByLanguage>;

/** What an import did. `refused` counts the new texts that are too long. */
export interface ImportCounts {
  readonly changed: number;
  readonly refused: number;
}
