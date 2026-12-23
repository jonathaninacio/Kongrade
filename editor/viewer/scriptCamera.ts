/**
 * The camera a script shows, and the one place that holds it: a
 * script that starts when an NPC's talk ends shows it through that conversation, whose
 * Type is then "Shows a scene" (the view goes from the NPC to the scene without coming back to DK); any other script
 * holds it itself (a camera zone that comes for that time). The Script environment's Camera card and the Dialogue tab
 * both go through here: they show and change the same setting.
 */

import { cameraAimOf, cameraAngles, camerasOf, isCamera } from "./cameraBlock.ts";
import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { modAssetOf, withPlacementDialogue, withScript } from "./modDocument.ts";
import { canShowScene, withDialogueKind, withDialogueScene } from "./npcDialogue.ts";
import { DEFAULT_SCENE_SHOT, onScreenSeconds, type SceneShot } from "./sceneShot.ts";
import { isScriptBlock, scriptOf, scriptSeconds, startRuleOf, type Script } from "./scriptBlock.ts";

/** A new scene's camera: the mod's first Camera, or none to choose yet. */
export function newSceneShot(document: ModDocument): SceneShot {
  return { ...DEFAULT_SCENE_SHOT, camera: camerasOf(document)[0]?.id ?? "" };
}

/** The Camera a scene shows (undefined: none chosen, or gone). */
export function cameraOfShot(document: ModDocument, shot: SceneShot | null | undefined): ModPlacement | undefined {
  return document.placements.find((placement) => placement.id === shot?.camera && isCamera(placement));
}

/** True when a copy's conversation can show a scene: an NPC of the game with a dialogue of the mod, that plays ours. */
export function npcCanShowScene(document: ModDocument, npc: ModPlacement): boolean {
  const element = modAssetOf(document, npc.assetKey)?.element;
  return element !== undefined && npc.dialogue !== undefined && npc.dialogue.kind !== "banana" && canShowScene(element.unitName, element.className);
}

/** The NPC whose talk, alone, starts a script: its conversation shows the script's camera (undefined: the script does). */
export function talkStarting(document: ModDocument, script: Script): ModPlacement | undefined {
  const [event, ...more] = startRuleOf(script)?.events ?? [];
  if (event?.kind !== "talked" || more.length > 0) {
    return undefined;
  }
  const npc = document.placements.find((placement) => placement.id === event.target);
  return npc !== undefined && npcCanShowScene(document, npc) ? npc : undefined;
}

/** The Script blocks an NPC's talk starts, alone: what plays while its scene is shown. */
export function scriptsOfTalk(document: ModDocument, npc: string): ModPlacement[] {
  return document.placements.filter((placement) => isScriptBlock(placement) && talkStarting(document, scriptOf(placement))?.id === npc);
}

function scriptPlacement(document: ModDocument, id: string): ModPlacement | undefined {
  return document.placements.find((placement) => placement.id === id && isScriptBlock(placement));
}

/** The camera a Script block shows, wherever it is held (null: none). */
export function shotOfScript(document: ModDocument, id: string): SceneShot | null {
  const placement = scriptPlacement(document, id);
  if (placement === undefined) {
    return null;
  }
  const script = scriptOf(placement);
  const npc = talkStarting(document, script);
  return (npc === undefined ? script.camera : npc.dialogue?.scene) ?? null;
}

/** The document with a Script block's camera changed where it is held (null: taken away; an NPC then only talks). */
export function withShotOfScript(document: ModDocument, id: string, shot: SceneShot | null): ModDocument {
  const placement = scriptPlacement(document, id);
  if (placement === undefined) {
    return document;
  }
  const { camera: _, ...script } = scriptOf(placement);
  const npc = talkStarting(document, script);
  if (npc === undefined) {
    return withScript(document, id, shot === null ? script : { ...script, camera: shot });
  }
  // Not kept in both: the conversation's is the one the game gets.
  const own = scriptOf(placement).camera === undefined ? document : withScript(document, id, script);
  if (npc.dialogue === undefined || (shot === null && npc.dialogue.kind !== "scene")) {
    return own;
  }
  const { dialogue } = withDialogueKind(npc.dialogue, shot === null ? "conversation" : "scene");
  return withPlacementDialogue(own, npc.id, shot === null ? dialogue : withDialogueScene(dialogue, shot));
}

/**
 * The document with a script changed, its camera kept: when what starts it changes, the camera goes where it is now held
 * (from an NPC's conversation to the script, or the other way), unless the new conversation already shows one.
 */
export function withScriptKeepingCamera(document: ModDocument, id: string, script: Script): ModDocument {
  const old = scriptPlacement(document, id);
  const shot = shotOfScript(document, id);
  const changed = withScript(document, id, script);
  if (old === undefined || shot === null) {
    return changed;
  }
  const from = talkStarting(document, scriptOf(old))?.id;
  const to = talkStarting(changed, script)?.id;
  if (from === to) {
    return changed;
  }
  // The conversation left keeps its scene while another script still plays during it.
  const left = from === undefined || scriptsOfTalk(changed, from).length > 0 ? changed : withoutScene(changed, from);
  const target = left.placements.find((placement) => placement.id === to);
  return withShotOfScript(left, id, target?.dialogue?.scene ?? shot);
}

function withoutScene(document: ModDocument, npc: string): ModDocument {
  const dialogue = document.placements.find((placement) => placement.id === npc)?.dialogue;
  return dialogue?.kind === "scene" ? withPlacementDialogue(document, npc, withDialogueKind(dialogue, "conversation").dialogue) : document;
}

/** How long what an NPC's talk starts takes to play, in seconds (its longest script; 0: none). */
export function talkSeconds(document: ModDocument, npc: string): number {
  return Math.max(0, ...scriptsOfTalk(document, npc).map((placement) => scriptSeconds(scriptOf(placement))));
}

/** How long a Script block's camera is shown, in seconds (null: it shows none). */
export function shownSecondsOfScript(document: ModDocument, id: string): number | null {
  const placement = scriptPlacement(document, id);
  const shot = shotOfScript(document, id);
  if (placement === undefined || shot === null) {
    return null;
  }
  const npc = talkStarting(document, scriptOf(placement));
  return onScreenSeconds(shot, npc === undefined ? scriptSeconds(scriptOf(placement)) : talkSeconds(document, npc.id));
}

/** The Script blocks and the NPCs that show a Camera: a script, or the NPC when its conversation starts no script. */
export function usersOfCamera(document: ModDocument, camera: string): ModPlacement[] {
  return document.placements.filter((placement) =>
    isScriptBlock(placement)
      ? shotOfScript(document, placement.id)?.camera === camera
      : placement.dialogue?.kind === "scene" && placement.dialogue.scene?.camera === camera && scriptsOfTalk(document, placement.id).length === 0,
  );
}

/** What shows a camera without one chosen, or whose Camera is gone, by name: the export says it. */
export function scenesWithoutCamera(document: ModDocument): string[] {
  const missing = document.placements.filter((placement) => {
    const shot = isScriptBlock(placement) ? scriptOf(placement).camera : placement.dialogue?.kind === "scene" ? (placement.dialogue.scene ?? DEFAULT_SCENE_SHOT) : undefined;
    // A script whose camera its NPC's conversation holds keeps none of its own.
    return shot !== undefined && cameraOfShot(document, shot) === undefined;
  });
  return missing.map((placement) => placement.label);
}

/** A scene as the game gets it: how long it is shown, the point it looks at, and where it stands from there. */
export interface SceneForGame {
  readonly seconds: number;
  readonly lookAt: ModPlacement["position"];
  readonly angleH: number;
  readonly angleV: number;
  readonly distance: number;
}

/** What the game's fixed camera is told for a scene (null: no Camera to show). */
export function sceneForGame(document: ModDocument, shot: SceneShot | null | undefined, scriptTime: number): SceneForGame | null {
  const camera = cameraOfShot(document, shot);
  if (camera === undefined || shot === null || shot === undefined) {
    return null;
  }
  const aim = cameraAimOf(camera);
  return { seconds: onScreenSeconds(shot, scriptTime), lookAt: aim.lookAt, ...cameraAngles(aim) };
}
