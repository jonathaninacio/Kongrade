/**
 * The dialogue of an NPC that shows a scene, made by the patcher on the player's computer from a conversation of the
 * player's own game, so that no dialogue of the game goes into a mod.
 *
 * The game's NPCs that show something while they talk (SimpleLookCamera2Talk_Balloon: 54 of them talk under the
 * ordinary camera, then look somewhere else) end their first camera, start a second one ("Look2", a camera ticket of
 * the NPC: core/patcher/cameraTickets.ts), and end it. One of them (RambiIslandLevel2) turns its switch on, then waits
 * under that camera. This recipe does the same, from the ordinary conversation of the banana dialogue's base:
 *
 *   1. the base's opening: the NPC and DK turn to each other, the ordinary camera frames them;
 *   2. the NPC says its line ("<Id>_TalkMessage", or "<Id>_TalkMessage_SwitchOn" once its event switch is on);
 *   3. the ordinary camera ends, the scene's starts, and the dialogue waits LEAD_IN_FRAMES (the camera gets there);
 *   4. the NPC's switch turns on (its link "SwitchEventEndOn": a script of the mod plays);
 *   5. the dialogue waits as long as the patch says, the camera on the scene;
 *   6. the camera comes back and the talk ends, as in the base.
 *
 * Tested in the game: the script's timers go on while the dialogue holds the camera.
 */

import { NO_EVENT, readBfevfl, writeBfevfl, type EventFlowChart, type EventFlowParameter } from "../formats/bfevfl.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { isBymlArray, isBymlHash } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { BANANA_DIALOGUE_BASE, baseEvent, container, DialogueBuilder, dialogueGamePath, lineParametersFrom } from "./bananaDialogue.ts";
import { dialogueReference, PARAMETER_FILE_PACK, parameterFileGamePath } from "./bananaParameterFile.ts";

/** The game's conversation whose opening and end the scene's dialogue keeps. */
export const SCENE_DIALOGUE_BASE = BANANA_DIALOGUE_BASE;
/** The game's parameter file whose settings a scene's keeps: an NPC with two cameras, "Look1" and "Look2". */
export const SCENE_PARAMETER_MODEL = "SimpleLookCamera2Talk_Balloon";
/** How long the camera has to reach the scene before the switch turns on, in frames (one second). */
export const LEAD_IN_FRAMES = 60;

/** The camera of the line, and the scene's. */
const TALK_CAMERA = "Look1";
const SCENE_CAMERA = "Look2";
/** A camera's interpolation step that means "the camera's own" in the game's files. */
const OWN_INTERPOLATION = -1;

/** The events of the base that the recipe uses, by name. */
const BASE_EVENTS = { firstLine: "Event5", openingEnd: "Event15", talkOff: "Event7" } as const;

function cameraEnd(cameraName: string, waitsForIt: boolean): EventFlowParameter {
  return container([
    ["CameraName", cameraName],
    ["IsKeepPose", false],
    ["IsEndOnlyPlaying", false],
    ["InterpoleStep", OWN_INTERPOLATION],
    ["IsWaitDuringInterpole", waitsForIt],
  ]);
}

/** The scene's dialogue named `name`: the camera stays `waitFrames` frames once the switch is on. */
export function makeSceneDialogue(base: EventFlowChart, name: string, waitFrames: number): EventFlowChart {
  const openingEnd = baseEvent(base, BASE_EVENTS.openingEnd, "join");
  const talkOff = baseEvent(base, BASE_EVENTS.talkOff, "action");
  const lineParameters = lineParametersFrom(base, baseEvent(base, BASE_EVENTS.firstLine, "action"));
  const builder = new DialogueBuilder(base);
  const npc = (action: string, parameters: EventFlowParameter | null, next: number): number => builder.action("NpcCommon", action, parameters, next);
  const wait = (frames: number, next: number): number => npc("WaitFrames", container([["WaitFrames", frames]]), next);

  // Last first: each event names the one after it.
  const cameraBack = builder.forkThen(
    [npc("CameraEnd", cameraEnd(SCENE_CAMERA, true), NO_EVENT), npc("StartSystemHitReactionAtLastCameraEnd", null, NO_EVENT)],
    talkOff,
  );
  const watching = wait(waitFrames, npc("StartTalkEndIfExist", null, cameraBack));
  const switchOn = npc("SwitchEventEndOn", null, watching);
  const sceneCamera = npc("CameraStart", container([["CameraName", SCENE_CAMERA], ["InterpoleStep", OWN_INTERPOLATION]]), wait(LEAD_IN_FRAMES, switchOn));
  const leaveTalk = npc("CameraEnd", cameraEnd(TALK_CAMERA, false), sceneCamera);
  const line = (suffix: string): number => npc("TalkMessage", lineParameters(suffix), leaveTalk);
  // As the base asks it: 0, its event switch is on (its next line); 1, it is not.
  const lines = builder.ask("NpcCommon", "IsOnNpcEventChangeSwitch", [line("TalkMessage_SwitchOn"), line("TalkMessage")]);
  builder.setNext(openingEnd, lines);
  return { name, actors: builder.finalActors(), events: builder.events, entryPoints: base.entryPoints };
}

/** The scene's dialogue file named `name` (not compressed), made from the base conversation of the player's game. */
export function makeSceneDialogueFile(source: GameFileSource, name: string, waitFrames: number): Uint8Array {
  const basePath = dialogueGamePath(SCENE_DIALOGUE_BASE);
  if (!source.has(basePath)) {
    throw new Error(`the game has no dialogue "${SCENE_DIALOGUE_BASE}", from which a scene's dialogue is made.`);
  }
  return writeBfevfl(makeSceneDialogue(readBfevfl(source.readFile(basePath)), name, waitFrames));
}

/** The parameter file of an NPC that shows a scene: the model's settings, naming the dialogue `dialogueName`. */
export function makeSceneParameterFile(source: GameFileSource, dialogueName: string): Uint8Array {
  const model = source.has(PARAMETER_FILE_PACK) ? readSarc(source.readFile(PARAMETER_FILE_PACK)).files.get(parameterFileGamePath(SCENE_PARAMETER_MODEL)) : undefined;
  if (model === undefined) {
    throw new Error(`the game has no parameter file "${SCENE_PARAMETER_MODEL}", whose cameras a scene's copies.`);
  }
  const { root, version, endianness } = readByml(model);
  const cameras = root !== null && isBymlHash(root) ? root.entries.get("ObjectCameras") : undefined;
  if (root === null || !isBymlHash(root) || !isBymlArray(cameras) || ![TALK_CAMERA, SCENE_CAMERA].every((camera) => cameras.items.includes(camera))) {
    throw new Error(`the game's parameter file "${SCENE_PARAMETER_MODEL}" does not have the cameras "${TALK_CAMERA}" and "${SCENE_CAMERA}".`);
  }
  return writeByml({ kind: "hash", entries: new Map([...root.entries, ["EvfcPath", dialogueReference(dialogueName)]]) }, { version, endianness });
}
