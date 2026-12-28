/**
 * The scene that a script shows: a Camera of the mod that the player sees while the script plays.
 *
 * The scene is kept in one place only. When the end of a conversation starts the script, the character holds the scene:
 * the view then goes from the character to the Camera without a cut. In all the other cases, the script holds it. The
 * Script page and the Dialogue tab both use these functions, so they always show the same scene.
 */

import { cameraAngles, type CameraAngles } from "../blocks/cameras/cameraAngles.ts";
import { cameraAimOf, camerasOf, isCamera } from "../blocks/cameras/cameraBlock.ts";
import { DEFAULT_SCENE_SHOT, onScreenSeconds, type SceneShot } from "../blocks/cameras/sceneShot.ts";
import { modAssetOf } from "../document/modAssets.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { placementWithId } from "../document/placementList.ts";
import { withPlacementDialogue, withScript } from "../document/placementSettings.ts";
import { withDialogueKind } from "../texts/dialogue/changeDialogueKind.ts";
import { takesNewDialogue } from "../texts/dialogue/dialogueKinds.ts";
import { withDialogueScene } from "../texts/dialogue/npcDialogue.ts";
import { isScriptBlock, scriptOf } from "./scriptBlock.ts";
import { startRuleOf } from "./scriptRules.ts";
import { scriptSeconds } from "./scriptTimes.ts";
import type { Script } from "./scriptTypes.ts";

/** A new scene. It shows the first Camera of the mod, if there is one. */
export function newSceneShot(document: ModDocument): SceneShot {
  return { ...DEFAULT_SCENE_SHOT, camera: camerasOf(document)[0]?.id ?? "" };
}

export function cameraOfShot(document: ModDocument, shot: SceneShot | null | undefined): ModPlacement | undefined {
  return document.placements.find((placement) => placement.id === shot?.camera && isCamera(placement));
}

// ---------- Who holds the scene ----------

/** The character whose conversation starts a script by itself, when it can also hold the scene. */
export function talkStarting(document: ModDocument, script: Script): ModPlacement | undefined {
  const [event, ...more] = startRuleOf(script)?.events ?? [];
  if (event?.kind !== "talked" || more.length > 0) {
    return undefined;
  }
  const character = placementWithId(document, event.target);
  return character !== undefined && canHoldScene(document, character) ? character : undefined;
}

function canHoldScene(document: ModDocument, { assetKey, dialogue }: ModPlacement): boolean {
  const element = modAssetOf(document, assetKey)?.element;
  return element !== undefined && dialogue !== undefined && dialogue.kind !== "banana" && takesNewDialogue(element);
}

/** The scripts that the conversation of a character starts. */
export function scriptsOfTalk(document: ModDocument, characterId: string): ModPlacement[] {
  return document.placements.filter((placement) => isScriptBlock(placement) && talkStarting(document, scriptOf(placement))?.id === characterId);
}

function scriptBlockOf(document: ModDocument, id: string): ModPlacement | undefined {
  const placement = placementWithId(document, id);
  return placement !== undefined && isScriptBlock(placement) ? placement : undefined;
}

// ---------- The scene of a script ----------

/** The scene that a script shows, wherever it is kept. */
export function shotOfScript(document: ModDocument, id: string): SceneShot | null {
  const placement = scriptBlockOf(document, id);
  if (placement === undefined) {
    return null;
  }
  const script = scriptOf(placement);
  const character = talkStarting(document, script);
  return (character === undefined ? script.camera : character.dialogue?.scene) ?? null;
}

/**
 * The mod with a new scene for a script, or with none. A character that has no scene any more keeps its conversation.
 */
export function withShotOfScript(document: ModDocument, id: string, shot: SceneShot | null): ModDocument {
  const placement = scriptBlockOf(document, id);
  if (placement === undefined) {
    return document;
  }
  const { camera: oldCamera, ...script } = scriptOf(placement);
  const character = talkStarting(document, script);
  if (character === undefined) {
    return withScript(document, id, shot === null ? script : { ...script, camera: shot });
  }
  const cleaned = oldCamera === undefined ? document : withScript(document, id, script);
  return shot === null ? withoutScene(cleaned, character.id) : withSceneInTalk(cleaned, character, shot);
}

function withSceneInTalk(document: ModDocument, { id, dialogue }: ModPlacement, shot: SceneShot): ModDocument {
  return dialogue === undefined ? document : withPlacementDialogue(document, id, withDialogueScene(withDialogueKind(dialogue, "scene").dialogue, shot));
}

function withoutScene(document: ModDocument, characterId: string): ModDocument {
  const dialogue = placementWithId(document, characterId)?.dialogue;
  return dialogue?.kind === "scene" ? withPlacementDialogue(document, characterId, withDialogueKind(dialogue, "conversation").dialogue) : document;
}

/**
 * The mod with a changed script that keeps its scene. When something else now starts the script, the scene moves: from
 * the character to the script, or the other
 * way. A scene that the new character already has is not replaced.
 */
export function withScriptKeepingCamera(document: ModDocument, id: string, script: Script): ModDocument {
  const old = scriptBlockOf(document, id);
  const shot = shotOfScript(document, id);
  const changed = withScript(document, id, script);
  if (old === undefined || shot === null) {
    return changed;
  }
  const oldCharacter = talkStarting(document, scriptOf(old))?.id;
  const character = talkStarting(changed, script)?.id;
  if (oldCharacter === character) {
    return changed;
  }
  // The old character keeps its scene when it still starts another script.
  const isStillUsed = oldCharacter === undefined || scriptsOfTalk(changed, oldCharacter).length > 0;
  const cleaned = isStillUsed ? changed : withoutScene(changed, oldCharacter);
  const sceneOfCharacter = character === undefined ? undefined : placementWithId(cleaned, character)?.dialogue?.scene;
  return withShotOfScript(cleaned, id, sceneOfCharacter ?? shot);
}

// ---------- How long, and which Camera ----------

/** How many seconds the longest script of a conversation takes. */
export function talkSeconds(document: ModDocument, characterId: string): number {
  return Math.max(0, ...scriptsOfTalk(document, characterId).map((placement) => scriptSeconds(scriptOf(placement))));
}

/**
 * Whether the scene of a character plays only once, as the scripts of its conversation do. A scene without a script only
 * shows something to the player, so it plays each time.
 */
export function playsSceneOnce(document: ModDocument, { id, dialogue }: Pick<ModPlacement, "id" | "dialogue">): boolean {
  return dialogue?.kind === "scene" && cameraOfShot(document, dialogue.scene) !== undefined && scriptsOfTalk(document, id).length > 0;
}

/** How many seconds the player sees the scene of a script. Null when the script has no scene. */
export function shownSecondsOfScript(document: ModDocument, id: string): number | null {
  const placement = scriptBlockOf(document, id);
  const shot = shotOfScript(document, id);
  if (placement === undefined || shot === null) {
    return null;
  }
  const character = talkStarting(document, scriptOf(placement));
  return onScreenSeconds(shot, character === undefined ? scriptSeconds(scriptOf(placement)) : talkSeconds(document, character.id));
}

/** The elements that show a Camera. For a conversation that starts a script, it is the script. */
export function usersOfCamera(document: ModDocument, cameraId: string): ModPlacement[] {
  return document.placements.filter((placement) => {
    if (isScriptBlock(placement)) {
      return shotOfScript(document, placement.id)?.camera === cameraId;
    }
    return sceneInTalk(placement)?.camera === cameraId && scriptsOfTalk(document, placement.id).length === 0;
  });
}

/** The scene that the conversation of an element shows. */
function sceneInTalk({ dialogue }: ModPlacement): SceneShot | undefined {
  return dialogue?.kind === "scene" ? (dialogue.scene ?? DEFAULT_SCENE_SHOT) : undefined;
}

/** The names of the elements that have a scene without a Camera: none was chosen, or it is gone. */
export function scenesWithoutCamera(document: ModDocument): string[] {
  const missing = document.placements.filter((placement) => {
    const shot = isScriptBlock(placement) ? scriptOf(placement).camera : sceneInTalk(placement);
    return shot !== undefined && cameraOfShot(document, shot) === undefined;
  });
  return missing.map(({ label }) => label);
}

/** A scene as a patch writes it. */
export interface SceneForGame extends CameraAngles {
  readonly seconds: number;
  readonly lookAt: ModPlacement["position"];
  readonly distance: number;
}

/** Null when there is no Camera to show. */
export function sceneForGame(document: ModDocument, shot: SceneShot | null | undefined, scriptTime: number): SceneForGame | null {
  const camera = cameraOfShot(document, shot);
  if (camera === undefined || shot === null || shot === undefined) {
    return null;
  }
  const aim = cameraAimOf(camera);
  return { seconds: onScreenSeconds(shot, scriptTime), lookAt: aim.lookAt, ...cameraAngles(aim) };
}
