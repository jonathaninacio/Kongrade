/**
 * An NPC's texts for the AI, as Create's Dialogue tab gives them (viewer.ts `showDialogue`), with the same choices: its
 * Type among those the tab offers (`dialogueOffer`), its lines in one language at a time held to the language's
 * shape, a banana giver's banana name, and "Clear all". When a line is said is chosen by a Script block ("nextLine",
 * set_script), as the tab sends the user there.
 *
 * The game's Japanese texts are never shown to the AI (they are not stored nor
 * translated): `dialogueView` says only whether that language is filled.
 */

import type { CatalogueAsset } from "./assetCatalogue.ts";
import { changedShot } from "./aiCameras.ts";
import { textCodeProblem } from "../../core/formats/textCodes.ts";
import { newSceneShot } from "./scriptCamera.ts";
import type { ModDocument } from "./modDocument.ts";
import { withPlacementDialogue, withPlacementName } from "./modDocument.ts";
import { BANANA_NAME_SHAPE } from "./bananaName.ts";
import { withGameNameText, type GameName, type GameNameKind } from "./gameName.ts";
import {
  balloonLines,
  balloonText,
  canGiveBanana,
  canShowScene,
  DIALOGUE_LINES,
  dialogueKindOfAsset,
  dialogueKindsFor,
  isConversationLine,
  newDialogue,
  lineShape,
  withDialogueKind,
  withDialogueScene,
  withGivenBananaName,
  withLineText,
  withoutTexts,
  type DialogueKind,
  type LineKey,
  type NpcDialogue,
} from "./npcDialogue.ts";
import { fitsShape, GAME_LANGUAGES, LANGUAGE_NAMES, textsFileExport, type GameLanguage, type LanguageTexts, type TextShape } from "./gameTexts.ts";
import { elementTexts } from "./modTexts.ts";

/** The language whose game texts the AI never reads. */
const HIDDEN_LANGUAGE: GameLanguage = "JPja";

/**
 * What the Dialogue tab offers a copy: `own`, the kind of conversation it has in the game (null: it talks its own way,
 * and may only give a banana), and the Types to choose from. Null: the copy has no Dialogue tab.
 */
export function dialogueOffer(asset: Pick<CatalogueAsset, "element" | "leftOutLinks"> | undefined, documentKind: ModDocument["kind"]): { own: DialogueKind | null; kinds: DialogueKind[] } | null {
  if (asset === undefined) {
    return null;
  }
  const own = dialogueKindOfAsset(asset);
  // "Shows a scene": an NPC whose dialogue the patcher can make (not Grumpy).
  const sceneOffered = canShowScene(asset.element.unitName, asset.element.className);
  // "Gives a banana": an NPC that can give one (not Grumpy), in a sublayer (its banana is one of the sublayer's floor).
  const bananaOffered = documentKind === "sublayer" && canGiveBanana(asset.element.unitName, asset.element.className);
  if (own !== null) {
    return { own, kinds: dialogueKindsFor(own, bananaOffered, sceneOffered) };
  }
  // An NPC that talks its own way in the game (Cranky…): only to make it give a banana; its own lines stay.
  const eventFile = asset.element.fields["EventFileParamPath"];
  const ownWay = asset.element.className.startsWith("Npc") && typeof eventFile === "string" && eventFile !== "" && bananaOffered;
  return ownWay ? { own: null, kinds: ["banana"] } : null;
}

/** Texts as the AI reads them: each language's text, the game's Japanese only as filled or not. */
function textsView(texts: LanguageTexts): Record<string, string> {
  return Object.fromEntries(
    GAME_LANGUAGES.filter((language) => (texts[language] ?? "") !== "").map((language) => [language, language === HIDDEN_LANGUAGE ? "(filled, not shown)" : (texts[language] ?? "")]),
  );
}

/** A banana's or a checkpoint's name as describe_mod shows it. */
export function gameNameView(name: GameName): object {
  return textsView(name.texts);
}

/** An NPC's dialogue as describe_mod shows it. */
export function dialogueView(dialogue: NpcDialogue): object {
  return {
    kind: dialogue.kind,
    lines: dialogue.lines.map((line) => ({ key: line.key, texts: textsView(line.texts) })),
    ...(dialogue.bananaName === undefined ? {} : { bananaName: textsView(dialogue.bananaName) }),
    ...(dialogue.scene === undefined ? {} : { scene: dialogue.scene }),
  };
}

function shapeText(shape: TextShape, language: GameLanguage): string {
  const page = `${shape.lines} line(s) of at most ${shape.length[language]} characters ([[…]] tokens not counted)`;
  return shape.pages === undefined ? page : `at most ${shape.pages} page(s), an empty line between two, each ${page}`;
}

/** A text given for a line or a name, as the tab saves it, refused past the language's shape. */
function readText(value: unknown, language: GameLanguage, shape: TextShape, conversation: boolean, where: string): string {
  if (typeof value !== "string") {
    throw new Error(`${where} must be a text ("" empties it).`);
  }
  // As the tab saves them: a balloon's two lines, a conversation's pages (an empty line between two).
  const lines = value.replace(/\r\n?/g, "\n");
  const read = conversation ? lines.replace(/\n{3,}/g, "\n\n").trim() : balloonText(...balloonLines(lines));
  const problem = textCodeProblem(read);
  if (problem !== null) {
    throw new Error(`${where}: ${problem}`);
  }
  if (read !== "" && !fitsShape(read, language, shape)) {
    throw new Error(`${where} does not fit in ${LANGUAGE_NAMES[language]}: ${shapeText(shape, language)}.`);
  }
  return read;
}

/**
 * An NPC's dialogue changed as the Dialogue tab changes it: `kind` first (its Type; the texts that do not fit the new
 * kind's lines are left out and counted), then `clear` (every text of every language emptied, the tab's "Clear all"),
 * then `scene` (what a conversation that shows a scene shows: a new one shows the mod's first Camera, as the tab's),
 * then in `language` each line of `lines` (by its key) and `bananaName` (a banana giver's). A copy without its dialogue
 * yet starts from `gameDialogue`, its game lines (`newDialogue` with the game's texts, as the tab makes it when it opens;
 * null for an NPC that talks its own way).
 */
export function withNpcTextsChanged(
  document: ModDocument,
  id: unknown,
  given: Readonly<Record<string, unknown>>,
  offer: { own: DialogueKind | null; kinds: readonly DialogueKind[] } | null,
  gameDialogue: NpcDialogue | null,
): { document: ModDocument; dropped: number } {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${String(id)}.`);
  }
  if (offer === null) {
    throw new Error(`${placement.label} has no Dialogue tab: only a copy of a game NPC that talks has texts here.`);
  }
  // A copy without its dialogue yet starts from the game's lines, as the tab makes it when it opens (an NPC that talks
  // its own way has none: only kind banana makes it one).
  let dialogue: NpcDialogue | null = placement.dialogue ?? gameDialogue;
  if (dialogue === null && offer.own !== null) {
    throw new Error(`The game's lines of ${placement.label} could not be read.`);
  }
  let dropped = 0;
  if (given["kind"] !== undefined) {
    if (typeof given["kind"] !== "string" || !(offer.kinds as readonly string[]).includes(given["kind"])) {
      throw new Error(`kind must be one of ${offer.kinds.join(", ")} (${offer.own === null ? "this NPC talks its own way: it may only give a banana" : `its own: ${offer.own}`}).`);
    }
    // An NPC that talks its own way starts as the tab's "Gives a banana": a new banana giver's dialogue, empty.
    const made = withDialogueKind(dialogue ?? newDialogue("banana", {}, []), given["kind"] as DialogueKind);
    dialogue = dialogue?.kind === "scene" ? made.dialogue : withDialogueScene(made.dialogue, newSceneShot(document));
    dropped = made.dropped;
  }
  if (dialogue === null) {
    throw new Error(`${placement.label} talks its own way in the game: choose kind banana first (it may only give a banana).`);
  }
  if (given["clear"] !== undefined && given["clear"] !== false) {
    if (given["clear"] !== true) {
      throw new Error("clear must be true (every text emptied, in every language) or false.");
    }
    dialogue = withoutTexts(dialogue);
  }
  if (given["scene"] !== undefined) {
    if (dialogue.kind !== "scene") {
      throw new Error("Only an NPC that shows a scene (kind scene) has a scene.");
    }
    dialogue = withDialogueScene(dialogue, changedShot(document, dialogue.scene ?? null, given["scene"], "scene"));
  }
  const lines = given["lines"];
  const bananaName = given["bananaName"];
  if (lines !== undefined || bananaName !== undefined) {
    const language = given["language"];
    if (typeof language !== "string" || !(GAME_LANGUAGES as readonly string[]).includes(language)) {
      throw new Error(`language must be one of ${GAME_LANGUAGES.join(", ")} (texts are given one language at a time).`);
    }
    const chosen = language as GameLanguage;
    if (lines !== undefined) {
      if (typeof lines !== "object" || lines === null || Array.isArray(lines)) {
        throw new Error(`lines must be an object { line key: text }, the keys of a ${dialogue.kind}: ${DIALOGUE_LINES[dialogue.kind].join(", ")}.`);
      }
      for (const [key, value] of Object.entries(lines as Record<string, unknown>)) {
        if (!(DIALOGUE_LINES[dialogue.kind] as readonly string[]).includes(key)) {
          throw new Error(`A ${dialogue.kind} has no line ${key}: its lines are ${DIALOGUE_LINES[dialogue.kind].join(", ")}.`);
        }
        const lineKey = key as LineKey;
        dialogue = withLineText(dialogue, lineKey, chosen, readText(value, chosen, lineShape(lineKey), isConversationLine(lineKey), `lines.${key}`));
      }
    }
    if (bananaName !== undefined) {
      if (dialogue.kind !== "banana") {
        throw new Error("Only an NPC that gives a banana (kind banana) has a bananaName.");
      }
      dialogue = withGivenBananaName(dialogue, chosen, readText(bananaName, chosen, BANANA_NAME_SHAPE, false, "bananaName"));
    }
  }
  return { document: withPlacementDialogue(document, placement.id, dialogue), dropped };
}

/**
 * A game banana's name changed as its Name tab changes it: `clear` first (every language emptied, the tab's Clear all),
 * then in `language` its `name` (one line, held to the language's length; "" empties it). A copy without its name yet
 * starts from `gameName`, the game's names of that banana (`newBananaName`, as the tab makes it when it opens).
 */
export function withNameChanged(
  document: ModDocument,
  id: unknown,
  given: Readonly<Record<string, unknown>>,
  kind: GameNameKind,
  own: GameNameKind | null,
  gameName: GameName | null,
): ModDocument {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${String(id)}.`);
  }
  if (own !== kind) {
    throw new Error(`${placement.label} has no such name: ${kind.noName}.`);
  }
  let name = placement[kind.field] ?? gameName;
  if (name === null) {
    throw new Error(`The game's names of ${placement.label} could not be read.`);
  }
  if (given["clear"] !== undefined && given["clear"] !== false) {
    if (given["clear"] !== true) {
      throw new Error("clear must be true (every language emptied) or false.");
    }
    name = { texts: {} };
  }
  if (given["name"] !== undefined) {
    const language = given["language"];
    if (typeof language !== "string" || !(GAME_LANGUAGES as readonly string[]).includes(language)) {
      throw new Error(`language must be one of ${GAME_LANGUAGES.join(", ")} (a name is given one language at a time).`);
    }
    const chosen = language as GameLanguage;
    name = withGameNameText(name, chosen, readText(given["name"], chosen, kind.shape, false, "name"));
  }
  return withPlacementName(document, placement.id, kind, name);
}

/**
 * An element's Export texts as the AI gets it: the same file of its texts, translated from `source`, the game's Japanese
 * texts left empty (never shown to the AI): filled in the file, they replace them at the import.
 */
export function textsFileForAi(document: ModDocument, id: unknown, source: unknown): string {
  if (typeof source !== "string" || !(GAME_LANGUAGES as readonly string[]).includes(source) || source === HIDDEN_LANGUAGE) {
    throw new Error(`source must be one of ${GAME_LANGUAGES.filter((language) => language !== HIDDEN_LANGUAGE).join(", ")}: the language the texts are translated from.`);
  }
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${String(id)}: id is the element whose texts are exported (each has its own file).`);
  }
  const owner = elementTexts(document, placement.id);
  if (owner === null) {
    throw new Error(`${placement.label} has no texts yet: an NPC's dialogue, a banana's or a checkpoint's name is made at its first change (set_npc_texts, set_banana_name, set_checkpoint_name).`);
  }
  const texts = owner.texts.map((entry) => {
    const { [HIDDEN_LANGUAGE]: _, ...shown } = entry.texts;
    return { ...entry, texts: shown };
  });
  return textsFileExport({ ...owner, texts }, source as GameLanguage);
}
