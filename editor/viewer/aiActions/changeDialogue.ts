/**
 * Changes what a character says for the AI, as the Dialogue tab does.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { type JsonFields, oneOf, ownFieldsOf, readYesOrNo } from "../../../core/formats/jsonReaders.ts";
import { requireJsonObject } from "../../../core/formats/readJson.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withPlacementDialogue } from "../document/placementSettings.ts";
import { newSceneShot } from "../scripts/sceneOfScript.ts";
import { BANANA_NAME_SHAPE } from "../texts/bananaName.ts";
import { withDialogueKind } from "../texts/dialogue/changeDialogueKind.ts";
import type { DialogueOffer } from "../texts/dialogue/dialogueKinds.ts";
import { DIALOGUE_LINES, lineShape } from "../texts/dialogue/dialogueLines.ts";
import { newDialogue, type NpcDialogue, withDialogueScene, withGivenBananaName, withLineText, withoutTexts } from "../texts/dialogue/npcDialogue.ts";
import { elementOf } from "./elements.ts";
import { gameTextOf, readLanguage } from "./readGameText.ts";
import { readScene } from "./readScene.ts";

/** The dialogue of a character that the user did not change yet. */
export interface UnchangedDialogue {
  /** The kinds that it can have. Null when it does not talk. */
  readonly offer: DialogueOffer | null;
  /** What it says in the game. Null when it talks in a way of its own, or when the element already has a dialogue. */
  readonly gameDialogue: NpcDialogue | null;
}

type DialogueChange = (document: ModDocument, dialogue: NpcDialogue, given: JsonFields) => NpcDialogue;

const CHANGES: readonly DialogueChange[] = [withClearRead, withSceneRead, withLinesRead, withBananaNameRead];

/** `dropped`: how many texts were lost, because they do not fit in the new kind of dialogue. */
export function withDialogueChanged(
  document: ModDocument,
  id: JsonValue | undefined,
  given: JsonObject,
  { offer, gameDialogue }: UnchangedDialogue,
): { readonly document: ModDocument; readonly dropped: number } {
  const character = elementOf(document, id);
  if (offer === null) {
    throw new Error(`${character.label} has no Dialogue tab: only a copy of a game NPC that talks has texts here.`);
  }
  const fields = ownFieldsOf(given);
  const { dialogue, dropped } = readKind(document, character, fields, { offer, gameDialogue });
  const changed = CHANGES.reduce((next, change) => change(document, next, fields), dialogue);
  return { document: withPlacementDialogue(document, character.id, changed), dropped };
}

/** The dialogue in the kind that the AI asks for, or in its own kind. */
function readKind(
  document: ModDocument,
  { label, dialogue }: ModPlacement,
  { readIfGiven }: JsonFields,
  { offer, gameDialogue }: { readonly offer: DialogueOffer; readonly gameDialogue: NpcDialogue | null },
): { readonly dialogue: NpcDialogue; readonly dropped: number } {
  const current = dialogue ?? gameDialogue;
  if (current === null && offer.own !== null) {
    throw new Error(`The game's lines of ${label} could not be read.`);
  }
  const kind = readIfGiven("kind", oneOf(offer.kinds));
  if (kind !== undefined) {
    const made = withDialogueKind(current ?? newDialogue("banana", {}, []), kind);
    return current?.kind === "scene" ? made : { ...made, dialogue: withDialogueScene(made.dialogue, newSceneShot(document)) };
  }
  if (current === null) {
    throw new Error(`${label} talks in its own way in the game, so its lines cannot be changed. It can only give a banana: choose kind banana first.`);
  }
  return { dialogue: current, dropped: 0 };
}

/** Empties all the texts, in every language. */
function withClearRead(_document: ModDocument, dialogue: NpcDialogue, { readIfGiven }: JsonFields): NpcDialogue {
  return readIfGiven("clear", readYesOrNo) === true ? withoutTexts(dialogue) : dialogue;
}

function withSceneRead(document: ModDocument, dialogue: NpcDialogue, { readIfGiven }: JsonFields): NpcDialogue {
  const scene = readIfGiven("scene", (value, where) => {
    if (dialogue.kind !== "scene") {
      throw new Error("Only an NPC that shows a scene (kind scene) has a scene.");
    }
    return readScene(document, dialogue.scene, value, where);
  });
  return scene === undefined ? dialogue : withDialogueScene(dialogue, scene);
}

function withLinesRead(_document: ModDocument, dialogue: NpcDialogue, { read, readIfGiven }: JsonFields): NpcDialogue {
  const keys = DIALOGUE_LINES[dialogue.kind];
  const lines = readIfGiven("lines", (value, where) => requireJsonObject(
    value,
    where,
    `an object { line key: text }, the keys of a ${dialogue.kind}: ${keys.join(", ")}`,
  ));
  return Object.entries(lines ?? {}).reduce((changed, [name, typed]) => {
    const language = read("language", readLanguage);
    const key = keys.find((candidate) => candidate === name);
    if (key === undefined) {
      throw new Error(`A ${dialogue.kind} has no line ${name}: its lines are ${keys.join(", ")}.`);
    }
    return withLineText(changed, key, language, gameTextOf(language, lineShape(key))(typed, `lines.${key}`));
  }, dialogue);
}

function withBananaNameRead(_document: ModDocument, dialogue: NpcDialogue, { read, readIfGiven }: JsonFields): NpcDialogue {
  if (readIfGiven("bananaName", () => true) === undefined) {
    return dialogue;
  }
  if (dialogue.kind !== "banana") {
    throw new Error("Only an NPC that gives a banana (kind banana) has a bananaName.");
  }
  const language = read("language", readLanguage);
  return withGivenBananaName(dialogue, language, read("bananaName", gameTextOf(language, BANANA_NAME_SHAPE)));
}
