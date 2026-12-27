/**
 * The dialogue of the game that the dialogues of the mod are made from: a character that turns to DK and says a line.
 *
 * The dialogues of the mod keep its start and its end, and have other events between them. They are made on the
 * player's computer, so no dialogue of the game goes into a mod.
 */

import type { EventFlowChart, EventFlowParameter } from "../../formats/eventFlow/eventFlowTypes.ts";
import { readBfevfl } from "../../formats/eventFlow/readBfevfl.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { EventKind } from "./DialogueBuilder.ts";

export const USUAL_TALK = "SimpleLookCameraTalk_LookCameraTalk";
/** The camera of this dialogue. */
export const TALK_CAMERA = "Look1";

/** The events of this dialogue that the ones of the mod use. */
export const USUAL_EVENTS = {
  firstLine: { name: "Event5", kind: "action" },
  /** The character and DK look at each other, and the camera is in place. */
  startIsOver: { name: "Event15", kind: "join" },
  /** The start of the end: the talk is over and the camera comes back. */
  end: { name: "Event6", kind: "action" },
  /** The second event of the end: the camera is back already, and the talk is over. */
  talkIsOver: { name: "Event7", kind: "action" },
  /** The last event of the end. */
  lastEvent: { name: "Event12", kind: "join" },
} as const satisfies Record<string, { readonly name: string; readonly kind: EventKind }>;

/** In the settings of a line, the end of the name of its text. The name starts with the Id of the character. */
const TEXT_SUFFIX = "MessageLabelSuffix";

/** The path of a dialogue in the game. */
export function dialogueGamePath(name: string): string {
  return `Event/EventFlow/${name}.bfevfl.zs`;
}

/** Reads this dialogue in the player's game. `purpose` says what it is for, in the refusal. */
export function readUsualTalk(source: GameFileSource, purpose: string): EventFlowChart {
  const path = dialogueGamePath(USUAL_TALK);
  if (!source.has(path)) {
    throw new Error(`the game has no dialogue "${USUAL_TALK}", from which ${purpose} is made.`);
  }
  return readBfevfl(source.readFile(path));
}

/** The number of an event of this dialogue. */
export function usualEvent(talk: EventFlowChart, { name, kind }: { readonly name: string; readonly kind: EventKind }): number {
  const index = talk.events.findIndex((event) => event.name === name);
  if (talk.events[index]?.kind !== kind) {
    throw new Error(`the game's dialogue "${USUAL_TALK}" is not the one this recipe knows: its event "${name}" is missing or is not a ${kind}.`);
  }
  return index;
}

/**
 * Gives what makes the settings of a line from the end of the name of its text. The rest is as in the first line of the
 * game.
 */
export function lineSettings(talk: EventFlowChart): (textSuffix: string) => EventFlowParameter {
  const event = talk.events[usualEvent(talk, USUAL_EVENTS.firstLine)];
  const settings = event?.kind === "action" ? event.parameters : null;
  if (settings?.type !== "container" || !settings.entries.some(({ name }) => name === TEXT_SUFFIX)) {
    throw new Error(`the first line of the game's dialogue "${USUAL_TALK}" has no message suffix.`);
  }
  return (textSuffix) => ({
    type: "container",
    entries: settings.entries.map((entry) => (entry.name === TEXT_SUFFIX ? { name: entry.name, value: { type: "string", value: textSuffix } } : entry)),
  });
}
