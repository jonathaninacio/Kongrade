/**
 * Makes the dialogue of a character that gives a banana. It does the same as the characters of the game that give one:
 *
 *   1. the character says what it offers;
 *   2. if DK already has the banana, the character says another line, and the talk ends;
 *   3. if not, it says that it gives the banana, and gives it. DK then shows the banana.
 *
 * ⚠️ The character also needs a file of settings where the banana is on (see parameterFiles.ts), and its actor must
 * list this file. Without it, the game always answers that DK already has the banana.
 */

import { type EventFlowChart, NO_EVENT } from "../../formats/eventFlow/eventFlowTypes.ts";
import { writeBfevfl } from "../../formats/eventFlow/writeBfevfl.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { DialogueBuilder, eventSettings, OWN_CAMERA_SPEED } from "./DialogueBuilder.ts";
import { lineSettings, readUsualTalk, TALK_CAMERA, USUAL_EVENTS, usualEvent } from "./usualTalk.ts";

/** The ends of the names of the three texts. A text is named "<Id of the character>_<end>". */
export const BANANA_DIALOGUE_LINES = {
  offer: "TalkMessage",
  given: "TalkMessage_SwitchOn",
  alreadyGiven: "Third",
} as const;

/** Before DK shows the banana, in frames. The characters of the game wait as long. */
const WAIT_AFTER_GIVING_FRAMES = 15;

export function makeBananaDialogue(talk: EventFlowChart, name: string): EventFlowChart {
  const startIsOver = usualEvent(talk, USUAL_EVENTS.startIsOver);
  const end = usualEvent(talk, USUAL_EVENTS.end);
  const lastEvent = usualEvent(talk, USUAL_EVENTS.lastEvent);
  const settingsOf = lineSettings(talk);
  const builder = new DialogueBuilder(talk);
  const line = (textSuffix: string, next: number): number => builder.action("NpcCommon", "TalkMessage", settingsOf(textSuffix), next);

  // The talk of the game asks a question after its end. The dialogue stops before it.
  builder.setNext(lastEvent, NO_EVENT);
  // An event names the next one, so the last ones are made first.
  const alreadyGiven = line(BANANA_DIALOGUE_LINES.alreadyGiven, end);
  const given = line(BANANA_DIALOGUE_LINES.given, giveBanana(builder, lastEvent));
  const isGiven = builder.ask("NpcCommon", "IsGetNpcBananamond", [alreadyGiven, given]);
  builder.setNext(startIsOver, line(BANANA_DIALOGUE_LINES.offer, isGiven));
  return builder.chart(name);
}

/** The character holds out the banana, the camera leaves it, and DK gets the banana. Gives the first event. */
function giveBanana(builder: DialogueBuilder, next: number): number {
  const getBanana = builder.together(
    [
      builder.action("NpcCommon", "ActionOneTime", eventSettings({ ActionName: "GiveEnd" }), NO_EVENT),
      builder.action("NpcCommon", "NpcGiveBananamond", eventSettings({ IsEnableGetRepeat: false }), NO_EVENT),
      builder.action("NpcCommon", "WaitFrames", eventSettings({ WaitFrames: WAIT_AFTER_GIVING_FRAMES }), NO_EVENT),
      builder.action("Player", "PlayerActionOneTime", eventSettings({ ActionName: "TalkBanana", IsValidSuffixHoldUp: true }), NO_EVENT),
    ],
    next,
  );
  const cameraSettings = eventSettings({
    IsKeepPose: false,
    IsWaitDuringInterpole: false,
    IsEndOnlyPlaying: false,
    InterpoleStep: OWN_CAMERA_SPEED,
    CameraName: TALK_CAMERA,
  });
  const leaveCamera = builder.action("NpcCommon", "CameraEnd", cameraSettings, getBanana);
  return builder.action("NpcCommon", "ActionOneTime", eventSettings({ ActionName: "Give" }), leaveCamera);
}

/** The file of the dialogue. It is not compressed. */
export function makeBananaDialogueFile(source: GameFileSource, name: string): Uint8Array {
  return writeBfevfl(makeBananaDialogue(readUsualTalk(source, "a banana dialogue"), name));
}
