/**
 * Makes the dialogue of a character that shows a scene:
 *
 *   1. the character says its line;
 *   2. a second camera goes to the scene;
 *   3. once the camera is there, the switch of the character turns on, and a script of the mod plays;
 *   4. the camera stays on the scene as long as the patch says, then comes back.
 *
 * The second line of the character shows the scene too, because DK may never have heard the first one. When the patch
 * says that the scene plays once, a second switch of the character says that it has played. Both lines then end the
 * conversation without it.
 *
 * The two switches are read by two questions. The game has one question for both, but its answer hides the second switch
 * when the first one is on.
 *
 * Some characters of the game show something in the same way.
 */

import type { NpcScene } from "../../bnzon/characterTypes.ts";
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
/** The links to the switch that says that the scene has played. A character has one of them. */
const PLAYED_LINKS = ["NewSwitchEventChange2Save", "NewSwitchEventChange2"] as const;

/** What the dialogue of a scene needs to know. The camera has a file of its own. */
export type SceneTiming = Pick<NpcScene, "waitFrames" | "playsOnce">;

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
export function makeSceneDialogue(talk: EventFlowChart, name: string, { waitFrames, playsOnce }: SceneTiming): EventFlowChart {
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
  const line = (textSuffix: string, next: number): number => npc("TalkMessage", settingsOf(textSuffix), next);
  const firstLine = (next: number): number => line("TalkMessage", next);
  const secondLine = (next: number): number => line("TalkMessage_SwitchOn", next);
  // The answer is 0 when the switch of the second line is on, and 1 when it is off. The other switch does not count.
  const itsLine = (next: number): number => builder.ask("NpcCommon", "IsOnNpcEventChangeSwitch", [secondLine(next), firstLine(next)]);
  const withScene = itsLine(leaveTalk);
  if (playsOnce) {
    const withoutScene = itsLine(usualEvent(talk, USUAL_EVENTS.end));
    // The answer is 1 when the switch of this link is on. It is 0 when the switch is off, or when there is no such link.
    const askFor = (otherwise: number, link: string): number =>
      builder.ask("NpcCommon", "IsOnStageSwitch", [otherwise, withoutScene], eventSettings({ StageSwitchName: link }));
    builder.setNext(startIsOver, PLAYED_LINKS.reduce(askFor, withScene));
  } else {
    builder.setNext(startIsOver, withScene);
  }
  return builder.chart(name);
}

/** The file of the dialogue. It is not compressed. */
export function makeSceneDialogueFile(source: GameFileSource, name: string, timing: SceneTiming): Uint8Array {
  return writeBfevfl(makeSceneDialogue(readUsualTalk(source, "a scene's dialogue"), name, timing));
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
