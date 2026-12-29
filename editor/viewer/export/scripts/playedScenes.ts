/**
 * The scenes that play once. A second switch of the character says that its scene has played, and its dialogue asks for
 * it (core/patcher/dialogues/sceneDialogue.ts).
 */

import { readsSwitch } from "../../../../core/bnzon/writtenValues.ts";
import { eventSwitch } from "./eventSwitches.ts";
import { keptSwitch } from "./gates.ts";
import type { PlayedScene, ScriptRun } from "./scriptRun.ts";

/** The link that makes a character say its second line. */
const SECOND_LINE_LINK = "SwitchEventChange";
/** The same link, for a character that has two switches. The game never mixes it with the other one. */
const FIRST_OF_TWO_LINK = "NewSwitchEventChange";
const SECOND_OF_TWO_LINK = "NewSwitchEventChange2";

const linkFor = (name: string, isSaved: boolean): string => (isSaved ? `${name}Save` : name);

/** The link that reads the switch of the second line. */
export function secondLineLink(isSaved: boolean, hasSceneOnce: boolean): string {
  return linkFor(hasSceneOnce ? FIRST_OF_TWO_LINK : SECOND_LINE_LINK, isSaved);
}

/** Makes the switch that says that a scene has played: the end of the conversation turns it on. */
export function addPlayedScene(run: ScriptRun, { character, remembered }: PlayedScene): void {
  const target = run.targetOf(character);
  const at = target?.at ?? run.world.center;
  const talked = eventSwitch(run, { kind: "talked", id: character, scriptPlace: at });
  if (target === null || talked === null) {
    return;
  }
  const place = { seed: `script-scene/${character}/played`, at, comment: `${target.label}, scene played` };
  const played = remembered ? keptSwitch(run.draft, talked, place) : talked;
  run.draft.scenesOnce.add(target.seed);
  run.draft.addLink(target.seed, linkFor(SECOND_OF_TWO_LINK, played.saved), readsSwitch(played.seed));
}
