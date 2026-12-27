/**
 * Makes the dialogue of a character that shows a scene:
 *
 *   1. the character says its line;
 *   2. a second camera goes to the scene;
 *   3. once the camera is there, the switch of the character turns on, and a script of the mod plays;
 *   4. the camera stays on the scene as long as the patch says, then comes back.
 *
 * Some characters of the game show something in the same way.
 */

import { fieldOf, itemsOf, withFields } from "../../formats/byml/bymlEdits.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { writeByml } from "../../formats/byml/bymlWriter.ts";
import { type EventFlowChart, type EventFlowParameter, NO_EVENT } from "../../formats/eventFlow/eventFlowTypes.ts";
import { writeBfevfl } from "../../formats/eventFlow/writeBfevfl.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { DialogueBuilder, eventSettings, OWN_CAMERA_SPEED } from "./DialogueBuilder.ts";
import { DIALOGUE_FIELD, dialogueReference, findGameParameterFile } from "./parameterFiles.ts";
import { lineSettings, readUsualTalk, TALK_CAMERA, USUAL_EVENTS, usualEvent } from "./usualTalk.ts";

/** The settings of the game that the ones of a scene are made from. They are for a character with two cameras. */
export const SCENE_PARAMETER_MODEL = "SimpleLookCamera2Talk_Balloon";
/** How long the camera has to reach the scene before the switch turns on, in frames: one second. */
export const LEAD_IN_FRAMES = 60;
const SCENE_CAMERA = "Look2";

function leaveCamera(camera: string, waitsUntilBack: boolean): EventFlowParameter {
  return eventSettings({
    CameraName: camera,
    IsKeepPose: false,
    IsEndOnlyPlaying: false,
    InterpoleStep: OWN_CAMERA_SPEED,
    IsWaitDuringInterpole: waitsUntilBack,
  });
}

/** The camera stays on the scene for `waitFrames` once the switch is on. */
export function makeSceneDialogue(talk: EventFlowChart, name: string, waitFrames: number): EventFlowChart {
  const startIsOver = usualEvent(talk, USUAL_EVENTS.startIsOver);
  const talkIsOver = usualEvent(talk, USUAL_EVENTS.talkIsOver);
  const settingsOf = lineSettings(talk);
  const builder = new DialogueBuilder(talk);
  const npc = (action: string, settings: EventFlowParameter | null, next: number): number => builder.action("NpcCommon", action, settings, next);
  const wait = (frames: number, next: number): number => npc("WaitFrames", eventSettings({ WaitFrames: frames }), next);

  // An event names the next one, so the last ones are made first.
  const comeBack = builder.together(
    [npc("CameraEnd", leaveCamera(SCENE_CAMERA, true), NO_EVENT), npc("StartSystemHitReactionAtLastCameraEnd", null, NO_EVENT)],
    talkIsOver,
  );
  const watch = wait(waitFrames, npc("StartTalkEndIfExist", null, comeBack));
  const turnSwitchOn = npc("SwitchEventEndOn", null, watch);
  const goToScene = npc("CameraStart", eventSettings({ CameraName: SCENE_CAMERA, InterpoleStep: OWN_CAMERA_SPEED }), wait(LEAD_IN_FRAMES, turnSwitchOn));
  const leaveTalk = npc("CameraEnd", leaveCamera(TALK_CAMERA, false), goToScene);
  const line = (textSuffix: string): number => npc("TalkMessage", settingsOf(textSuffix), leaveTalk);
  // The answer is 0 when the character already has its second line, and 1 when it has its first one.
  const lines = builder.ask("NpcCommon", "IsOnNpcEventChangeSwitch", [line("TalkMessage_SwitchOn"), line("TalkMessage")]);
  builder.setNext(startIsOver, lines);
  return builder.chart(name);
}

/** The file of the dialogue. It is not compressed. */
export function makeSceneDialogueFile(source: GameFileSource, name: string, waitFrames: number): Uint8Array {
  return writeBfevfl(makeSceneDialogue(readUsualTalk(source, "a scene's dialogue"), name, waitFrames));
}

/** The settings of a character that shows a scene. They name the dialogue `dialogueName`. */
export function makeSceneParameterFile(source: GameFileSource, dialogueName: string): Uint8Array {
  const model = findGameParameterFile(source, SCENE_PARAMETER_MODEL);
  if (model === undefined) {
    throw new Error(`the game has no parameter file "${SCENE_PARAMETER_MODEL}", whose cameras a scene's copies.`);
  }
  const { root, version, endianness } = readByml(model);
  const cameras = itemsOf(fieldOf(root ?? undefined, "ObjectCameras"));
  if (root === null || !isBymlHash(root) || !cameras.includes(TALK_CAMERA) || !cameras.includes(SCENE_CAMERA)) {
    throw new Error(`the game's parameter file "${SCENE_PARAMETER_MODEL}" does not have the cameras "${TALK_CAMERA}" and "${SCENE_CAMERA}".`);
  }
  return writeByml(withFields(root, [[DIALOGUE_FIELD, dialogueReference(dialogueName)]]), { version, endianness });
}
