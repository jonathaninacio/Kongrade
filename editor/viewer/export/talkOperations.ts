/**
 * The characters that talk: each one is a copy of a character of the game, with the lines of the mod.
 */

import type { WrittenAddBanana, WrittenAddTalkingNpc, WrittenOperation, WrittenScene, WrittenTalk } from "../../../core/bnzon/writtenOperations.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { playsSceneOnce, sceneForGame, talkSeconds } from "../scripts/sceneOfScript.ts";
import { FRAMES_PER_SECOND } from "../scripts/scriptTimes.ts";
import { DIALOGUE_EVENT_FILES } from "../texts/dialogue/dialogueKinds.ts";
import type { NpcDialogue } from "../texts/dialogue/npcDialogue.ts";
import { type GameCopy, leftOutLinks } from "./copiesOfMod.ts";
import { copySeed, givenBananaName, givenBananaSeed } from "./exportNames.ts";
import type { PatchDraft } from "./patchDraft.ts";
import { talkOf } from "./talkLines.ts";
import { chosenSettings, rotateFields, scaleFields } from "./writtenPlaces.ts";

/**
 * The banana that a character gives is a copy of this one. In the game, nobody holds it.
 *
 * DK gets it from the character, so where it stands does not matter. It is put as far from the character as in the
 * game.
 */
const GIVEN_BANANA = {
  map: "LakeLevelStage",
  id: "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb",
  preload: ["Model/BananamondSub.BananamondSub.bfres", "AS/BananamondSub.root.asb", "AS/Bananamond.root.asb"],
} as const;
const GIVEN_BANANA_OFFSET: Vector3 = [0, 1.5, -4.7];

/** What a character of the mod says. Null when it says nothing. */
export function talkOfCharacter(draft: PatchDraft, { dialogue }: Pick<ModPlacement, "dialogue">): WrittenTalk | null {
  // The banana of a character belongs to the floor of a sublayer. A game layer has no such floor.
  const cannotGive = dialogue?.kind === "banana" && !draft.isSublayer;
  return dialogue === undefined || cannotGive ? null : talkOf(dialogue);
}

/** A character that talks and, when it gives one, its banana. */
export function talkingCharacter(draft: PatchDraft, copy: GameCopy, dialogue: NpcDialogue, talk: WrittenTalk): WrittenOperation[] {
  const character = characterCopy(draft, copy, dialogue, talk);
  return dialogue.kind === "banana" ? [character, givenBanana(draft, copy.placement, character.idSeed)] : [character];
}

function characterCopy(draft: PatchDraft, { placement, asset }: GameCopy, dialogue: NpcDialogue, talk: WrittenTalk): WrittenAddTalkingNpc {
  const { element, stage } = asset;
  const scene = sceneOf(draft, placement);
  // Without a camera to show, it is an ordinary conversation.
  const eventFile = DIALOGUE_EVENT_FILES[dialogue.kind === "scene" && scene === undefined ? "conversation" : dialogue.kind];
  const talksAsInGame = eventFile === null || element.fields["EventFileParamPath"] === eventFile;
  const does = dialogue.kind === "banana" ? "gives a banana" : scene === undefined ? "talking NPC" : "talks, then shows a scene";
  return {
    operation: "addTalkingNpc",
    ...draft.map,
    fromMap: stage === draft.map.map ? undefined : stage,
    copyOf: element.id,
    idSeed: copySeed(placement, element.id),
    remove: leftOutLinks(asset, element),
    moveTo: draft.point(placement.position),
    ...talk,
    scene,
    set: {
      comment: `MOD: ${placement.label} (${does})`,
      EventFileParamPath: talksAsInGame ? undefined : eventFile,
      ...rotateFields(placement.rotation),
      ...scaleFields(placement.scale),
      ...chosenSettings(placement),
    },
  };
}

/** What the camera shows at the end of a conversation. Undefined when it shows nothing. */
function sceneOf({ document, point }: PatchDraft, placement: ModPlacement): WrittenScene | undefined {
  const { id, dialogue } = placement;
  const shown = dialogue?.kind === "scene" ? sceneForGame(document, dialogue.scene, talkSeconds(document, id)) : null;
  if (shown === null) {
    return undefined;
  }
  const { seconds, lookAt, angleH, angleV, distance } = shown;
  return {
    waitFrames: Math.round(seconds * FRAMES_PER_SECOND),
    playsOnce: playsSceneOnce(document, placement) ? true : undefined,
    camera: { lookAt: point(lookAt), angleH: dataNumber(angleH), angleV: dataNumber(angleV), distance: dataNumber(distance) },
  };
}

function givenBanana(draft: PatchDraft, placement: ModPlacement, givenBy: string): WrittenAddBanana {
  const [x, y, z] = placement.position;
  const [right, up, ahead] = GIVEN_BANANA_OFFSET;
  draft.needsLoaded(GIVEN_BANANA.preload);
  return {
    operation: "addBanana",
    fromMap: GIVEN_BANANA.map,
    copyOf: GIVEN_BANANA.id,
    idSeed: givenBananaSeed(placement),
    moveTo: draft.point([x + right, y + up, z + ahead]),
    ...givenBananaName(placement),
    saveData: true,
    givenBy,
    set: rotateFields([0, 0, 0]),
  };
}
