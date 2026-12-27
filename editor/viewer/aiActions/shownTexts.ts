/**
 * The texts of a mod as the AI reads them.
 *
 * The AI never reads a text of the game in Japanese. It only knows if this language has a text.
 */

import { GAME_LANGUAGES, type GameLanguage, type TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import type { JsonValue } from "../../../core/formats/json.ts";
import { oneOf } from "../../../core/formats/jsonReaders.ts";
import type { SceneShot } from "../blocks/cameras/sceneShot.ts";
import type { ModDocument } from "../document/modDocument.ts";
import type { DialogueKind } from "../texts/dialogue/dialogueKinds.ts";
import type { LineKey } from "../texts/dialogue/dialogueLines.ts";
import type { NpcDialogue } from "../texts/dialogue/npcDialogue.ts";
import { elementTexts } from "../texts/elementTexts.ts";
import type { GameName } from "../texts/gameName.ts";
import { textsFileExport } from "../texts/textsFile/textsFileExport.ts";
import { elementOf } from "./elements.ts";

const HIDDEN_LANGUAGE: GameLanguage = "JPja";
const HIDDEN_TEXT = "(filled, not shown)";

/** By language. A language without a text is not there. */
export type ShownTexts = { readonly [language: string]: string };

export type DialogueLineView = { readonly key: LineKey; readonly texts: ShownTexts };

export type DialogueView = {
  readonly kind: DialogueKind;
  readonly lines: readonly DialogueLineView[];
  /** Only for a character that gives a banana. */
  readonly bananaName?: ShownTexts;
  /** Only for a conversation that shows a scene. */
  readonly scene?: SceneShot;
};

export function shownTexts(texts: TextsByLanguage): ShownTexts {
  const shown = GAME_LANGUAGES.map((language) => [language, language === HIDDEN_LANGUAGE && texts[language] ? HIDDEN_TEXT : (texts[language] ?? "")] as const);
  return Object.fromEntries(shown.filter(([, text]) => text !== ""));
}

/** The name of a banana or of a checkpoint. */
export function gameNameView({ texts }: GameName): ShownTexts {
  return shownTexts(texts);
}

/** What a character says. */
export function dialogueView({ kind, lines, bananaName, scene }: NpcDialogue): DialogueView {
  return {
    kind,
    lines: lines.map(({ key, texts }) => ({ key, texts: shownTexts(texts) })),
    ...(bananaName === undefined ? {} : { bananaName: shownTexts(bananaName) }),
    ...(scene === undefined ? {} : { scene }),
  };
}

/**
 * The file of the texts of an element. `source` is the language that the AI translates from. The texts in Japanese are
 * left empty.
 */
export function textsFileForAi(document: ModDocument, id: JsonValue | undefined, source: JsonValue | undefined): string {
  const language = oneOf(GAME_LANGUAGES.filter((each) => each !== HIDDEN_LANGUAGE))(source, "source");
  const placement = elementOf(document, id);
  const owner = elementTexts(document, placement.id);
  if (owner === null) {
    throw new Error(
      `${placement.label} has no texts yet. Change one first, with set_npc_texts, set_banana_name or set_checkpoint_name.`,
    );
  }
  const texts = owner.texts.map((entry) => {
    const { [HIDDEN_LANGUAGE]: _, ...shown } = entry.texts;
    return { ...entry, texts: shown };
  });
  return textsFileExport({ ...owner, texts }, language);
}
