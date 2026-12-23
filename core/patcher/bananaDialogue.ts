/**
 * The dialogue of an NPC that gives a banana, made by the patcher on the player's computer from a dialogue of the
 * player's own game, so that no dialogue of the game goes into a mod.
 *
 * The recipe keeps the opening and the closing of an ordinary conversation of the game (BANANA_DIALOGUE_BASE: the NPC
 * turns to DK, the camera frames them; at the end the camera comes back) and puts the banana part between them:
 *
 *   1. the NPC says its offer line ("<Id>_TalkMessage");
 *   2. it asks the game whether it still has a banana to give (query IsGetNpcBananamond);
 *        0, already given: the NPC says the "already given" line ("<Id>_Third"), then the base's closing;
 *        1, a banana to give: the NPC says the "given" line ("<Id>_TalkMessage_SwitchOn"), makes its "Give" gesture,
 *           ends the camera, then, at the same time: its "GiveEnd" gesture, the banana given (NpcGiveBananamond), a
 *           wait of 15 frames and DK's "TalkBanana" gesture.
 *
 * This is the order of the game's own banana giver (Cranky, SimpleTalkGetBanana_Balloon). A dialogue made by this
 * recipe was tested in the game: the banana is given and counted, on a copy of Cranky and on a copy of a zebra. The
 * NPC also needs a parameter file whose banana settings are on, listed in its actor's EvfcParams list: without it,
 * the query always answers 0 (also found in the game).
 *
 * The new events are added deepest first, as in the dialogue tested in the game, so that the patcher writes exactly
 * the same file. The base's own question and its lines stay in the file, never reached: removing them would change the
 * indexes of the other events.
 */

import {
  NO_EVENT,
  readBfevfl,
  writeBfevfl,
  type EventFlowActor,
  type EventFlowChart,
  type EventFlowEvent,
  type EventFlowParameter,
  type EventFlowParameterEntry,
} from "../formats/bfevfl.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

/** The game's conversation whose opening and closing the banana dialogue keeps. */
export const BANANA_DIALOGUE_BASE = "SimpleLookCameraTalk_LookCameraTalk";

/** The suffixes of the NPC's three lines: each message is "<placement Id>_<suffix>" in the map's texts. */
export const BANANA_DIALOGUE_LINES = {
  offer: "TalkMessage",
  given: "TalkMessage_SwitchOn",
  /** ⚠️ An odd name, kept because it is the one tested in the game. */
  alreadyGiven: "Third",
} as const;

/** The events of the base that the recipe uses, by name. */
const BASE_EVENTS = {
  /** The base's first line: the new lines take its parameters. */
  firstLine: "Event5",
  /** The join at the end of the opening (the camera is ready): the banana part starts after it. */
  openingEnd: "Event15",
  /** The start of the closing (the end of the talk, the camera comes back). */
  closing: "Event6",
  /** The last join of the closing: the dialogue ends there. */
  lastJoin: "Event12",
} as const;

/** The prefix of the names of the new events ("Kg0", "Kg1"…). */
const NEW_EVENT_PREFIX = "Kg";
/** How long the NPC waits after giving the banana before DK's gesture (frames), as the game's Cranky. */
const WAIT_AFTER_GIVING_FRAMES = 15;
/** The camera of the conversation (the base's "Look1"), ended before the banana is given. */
const CAMERA_NAME = "Look1";
/** A camera's interpolation step that means "the camera's own" in the game's files. */
const DEFAULT_INTERPOLATION_STEP = -1;

/** A parameter container from plain values: booleans, whole numbers and texts. */
export function container(values: readonly (readonly [string, boolean | number | string])[]): EventFlowParameter {
  return {
    type: "container",
    entries: values.map(([name, value]): EventFlowParameterEntry => {
      if (typeof value === "boolean") {
        return { name, value: { type: "bool", value } };
      }
      if (typeof value === "number") {
        return { name, value: { type: "int", value } };
      }
      return { name, value: { type: "string", value } };
    }),
  };
}

/** Builds the new events on a copy of the base's actors and events. */
export class DialogueBuilder {
  private readonly actors: { readonly name: string; readonly actions: string[]; readonly queries: string[]; readonly actor: EventFlowActor }[];
  readonly events: EventFlowEvent[];
  private newEventCount = 0;

  constructor(base: EventFlowChart) {
    this.actors = base.actors.map((actor) => ({ name: actor.name, actions: [...actor.actions], queries: [...actor.queries], actor }));
    this.events = [...base.events];
  }

  /** The actors with the actions and queries the new events call. */
  finalActors(): EventFlowActor[] {
    return this.actors.map(({ actor, actions, queries }) => ({ ...actor, actions, queries }));
  }

  private actorIndex(name: string): number {
    const index = this.actors.findIndex((actor) => actor.name === name);
    if (index < 0) {
      throw new Error(`the game's dialogue "${BANANA_DIALOGUE_BASE}" has no actor "${name}".`);
    }
    return index;
  }

  /** The index of a name in a list, added at its end if it is not there. */
  private static slot(list: string[], name: string): number {
    const index = list.indexOf(name);
    if (index >= 0) {
      return index;
    }
    list.push(name);
    return list.length - 1;
  }

  private add(event: EventFlowEvent): number {
    this.events.push(event);
    return this.events.length - 1;
  }

  private nextName(): string {
    return `${NEW_EVENT_PREFIX}${this.newEventCount++}`;
  }

  action(actorName: string, actionName: string, parameters: EventFlowParameter | null, nextEvent: number): number {
    const actorIndex = this.actorIndex(actorName);
    const actionIndex = DialogueBuilder.slot(this.actors[actorIndex]?.actions ?? [], actionName);
    return this.add({ kind: "action", name: this.nextName(), nextEvent, actorIndex, actionIndex, parameters });
  }

  /** A switch on a query: case n goes to `caseEvents[n]`. */
  ask(actorName: string, queryName: string, caseEvents: readonly number[]): number {
    const actorIndex = this.actorIndex(actorName);
    const queryIndex = DialogueBuilder.slot(this.actors[actorIndex]?.queries ?? [], queryName);
    const cases = caseEvents.map((event, value) => ({ value, event }));
    return this.add({ kind: "switch", name: this.nextName(), actorIndex, queryIndex, parameters: null, cases });
  }

  /** The branches at the same time, then `nextEvent` (the join is added before the fork). */
  forkThen(branches: readonly number[], nextEvent: number): number {
    const joinEvent = this.add({ kind: "join", name: this.nextName(), nextEvent });
    return this.add({ kind: "fork", name: this.nextName(), joinEvent, branches });
  }

  /** Changes where an event of the base goes next. */
  setNext(index: number, nextEvent: number): void {
    const event = this.events[index];
    if (event === undefined || event.kind !== "join") {
      throw new Error(`event ${index} of the game's dialogue "${BANANA_DIALOGUE_BASE}" is not a join.`);
    }
    this.events[index] = { ...event, nextEvent };
  }
}

/** The index of a base event, checked to be of the expected kind. */
export function baseEvent(base: EventFlowChart, name: string, kind: EventFlowEvent["kind"]): number {
  const index = base.events.findIndex((event) => event.name === name);
  if (index < 0 || base.events[index]?.kind !== kind) {
    throw new Error(
      `the game's dialogue "${BANANA_DIALOGUE_BASE}" is not the one this recipe knows: its event "${name}" is missing or ` +
        `is not a ${kind}.`,
    );
  }
  return index;
}

/** The parameters of a line: the base's first line's, with another message suffix. */
export function lineParametersFrom(base: EventFlowChart, firstLine: number): (suffix: string) => EventFlowParameter {
  const event = base.events[firstLine];
  const parameters = event?.kind === "action" ? event.parameters : null;
  if (parameters === null || parameters.type !== "container" || !parameters.entries.some((entry) => entry.name === "MessageLabelSuffix")) {
    throw new Error(`the first line of the game's dialogue "${BANANA_DIALOGUE_BASE}" has no message suffix.`);
  }
  return (suffix) => ({
    type: "container",
    entries: parameters.entries.map((entry) =>
      entry.name === "MessageLabelSuffix" ? { name: entry.name, value: { type: "string", value: suffix } } : entry,
    ),
  });
}

/** The banana dialogue named `name`, made from the base conversation (see the file's header). */
export function makeBananaDialogue(base: EventFlowChart, name: string): EventFlowChart {
  const firstLine = baseEvent(base, BASE_EVENTS.firstLine, "action");
  const openingEnd = baseEvent(base, BASE_EVENTS.openingEnd, "join");
  const closing = baseEvent(base, BASE_EVENTS.closing, "action");
  const lastJoin = baseEvent(base, BASE_EVENTS.lastJoin, "join");
  const lineParameters = lineParametersFrom(base, firstLine);
  const builder = new DialogueBuilder(base);
  const line = (suffix: string, nextEvent: number): number => builder.action("NpcCommon", "TalkMessage", lineParameters(suffix), nextEvent);

  // The closing ends the dialogue: the base's own question after it is never reached.
  builder.setNext(lastJoin, NO_EVENT);
  // Deepest first (see the file's header).
  const alreadyGivenLine = line(BANANA_DIALOGUE_LINES.alreadyGiven, closing);
  const giving = [
    builder.action("NpcCommon", "ActionOneTime", container([["ActionName", "GiveEnd"]]), NO_EVENT),
    builder.action("NpcCommon", "NpcGiveBananamond", container([["IsEnableGetRepeat", false]]), NO_EVENT),
    builder.action("NpcCommon", "WaitFrames", container([["WaitFrames", WAIT_AFTER_GIVING_FRAMES]]), NO_EVENT),
    builder.action("Player", "PlayerActionOneTime", container([["ActionName", "TalkBanana"], ["IsValidSuffixHoldUp", true]]), NO_EVENT),
  ];
  const afterCamera = builder.forkThen(giving, lastJoin);
  const cameraEnd = builder.action(
    "NpcCommon",
    "CameraEnd",
    container([
      ["IsKeepPose", false],
      ["IsWaitDuringInterpole", false],
      ["IsEndOnlyPlaying", false],
      ["InterpoleStep", DEFAULT_INTERPOLATION_STEP],
      ["CameraName", CAMERA_NAME],
    ]),
    afterCamera,
  );
  const giveGesture = builder.action("NpcCommon", "ActionOneTime", container([["ActionName", "Give"]]), cameraEnd);
  const givenLine = line(BANANA_DIALOGUE_LINES.given, giveGesture);
  const question = builder.ask("NpcCommon", "IsGetNpcBananamond", [alreadyGivenLine, givenLine]);
  const offerLine = line(BANANA_DIALOGUE_LINES.offer, question);
  builder.setNext(openingEnd, offerLine);
  return { name, actors: builder.finalActors(), events: builder.events, entryPoints: base.entryPoints };
}

/** The game path of a dialogue file. */
export function dialogueGamePath(name: string): string {
  return `Event/EventFlow/${name}.bfevfl.zs`;
}

/** The banana dialogue file named `name` (not compressed), made from the base conversation of the player's game. */
export function makeBananaDialogueFile(source: GameFileSource, name: string): Uint8Array {
  const basePath = dialogueGamePath(BANANA_DIALOGUE_BASE);
  if (!source.has(basePath)) {
    throw new Error(`the game has no dialogue "${BANANA_DIALOGUE_BASE}", from which a banana dialogue is made.`);
  }
  return writeBfevfl(makeBananaDialogue(readBfevfl(source.readFile(basePath)), name));
}
