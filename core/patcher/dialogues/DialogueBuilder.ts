/**
 * Adds events to a dialogue of the game. A dialogue is a graph: each event says which one comes next.
 *
 * The new events go at the end of the list, so the events of the game keep their numbers. An event names the next one
 * by its number, so the last events of a dialogue are added first.
 */

import type { EventFlowActor, EventFlowChart, EventFlowEvent, EventFlowParameter, EventFlowParameterEntry } from "../../formats/eventFlow/eventFlowTypes.ts";

/** The new events are named "Kg0", "Kg1"… */
const NEW_EVENT_PREFIX = "Kg";
/** In the settings of a camera, this number means that it moves at its own speed. */
export const OWN_CAMERA_SPEED = -1;

/** A kind of event, such as "action". */
export type EventKind = EventFlowEvent["kind"];

/** The settings of an event, from plain values. */
export function eventSettings(values: Readonly<Record<string, boolean | number | string>>): EventFlowParameter {
  const entries = Object.entries(values).map(([name, value]): EventFlowParameterEntry => ({ name, value: settingValue(value) }));
  return { type: "container", entries };
}

function settingValue(value: boolean | number | string): EventFlowParameter {
  switch (typeof value) {
    case "boolean":
      return { type: "bool", value };
    case "number":
      return { type: "int", value };
    case "string":
      return { type: "string", value };
  }
}

/**
 * Something in a dialogue that does things and answers questions, such as the character ("NpcCommon") or DK ("Player").
 */
interface ActorInProgress {
  readonly actor: EventFlowActor;
  readonly actions: string[];
  readonly queries: string[];
}

export class DialogueBuilder {
  readonly #base: EventFlowChart;
  readonly #actors: readonly ActorInProgress[];
  readonly #events: EventFlowEvent[];
  #newEventCount = 0;

  constructor(base: EventFlowChart) {
    this.#base = base;
    this.#actors = base.actors.map((actor) => ({ actor, actions: [...actor.actions], queries: [...actor.queries] }));
    this.#events = [...base.events];
  }

  /** Makes `actorName` do something, then goes to `nextEvent`. Gives the number of the new event. */
  action(actorName: string, actionName: string, parameters: EventFlowParameter | null, nextEvent: number): number {
    const actorIndex = this.#actorIndex(actorName);
    const actionIndex = indexIn(this.#actors[actorIndex]?.actions ?? [], actionName);
    return this.#add({ kind: "action", name: this.#nextName(), nextEvent, actorIndex, actionIndex, parameters });
  }

  /** Asks a question to `actorName`. The answer is a number, and answer n goes to `caseEvents[n]`. */
  ask(actorName: string, queryName: string, caseEvents: readonly number[], parameters: EventFlowParameter | null = null): number {
    const actorIndex = this.#actorIndex(actorName);
    const queryIndex = indexIn(this.#actors[actorIndex]?.queries ?? [], queryName);
    const cases = caseEvents.map((event, value) => ({ value, event }));
    return this.#add({ kind: "switch", name: this.#nextName(), actorIndex, queryIndex, parameters, cases });
  }

  /** Starts several events together, and goes to `nextEvent` when all of them are over. */
  together(branches: readonly number[], nextEvent: number): number {
    const joinEvent = this.#add({ kind: "join", name: this.#nextName(), nextEvent });
    return this.#add({ kind: "fork", name: this.#nextName(), joinEvent, branches });
  }

  /** Changes what comes after an event of the game. The event must be the end of events that play together. */
  setNext(index: number, nextEvent: number): void {
    const event = this.#events[index];
    if (event?.kind !== "join") {
      throw new Error(`event ${index} of the game's dialogue "${this.#base.name}" is not a join.`);
    }
    this.#events[index] = { ...event, nextEvent };
  }

  /** The dialogue with all its events. It starts as the one of the game does. */
  chart(name: string): EventFlowChart {
    const actors = this.#actors.map(({ actor, actions, queries }) => ({ ...actor, actions, queries }));
    return { name, actors, events: this.#events, entryPoints: this.#base.entryPoints };
  }

  #actorIndex(name: string): number {
    const index = this.#actors.findIndex(({ actor }) => actor.name === name);
    if (index < 0) {
      throw new Error(`the game's dialogue "${this.#base.name}" has no actor "${name}".`);
    }
    return index;
  }

  #add(event: EventFlowEvent): number {
    this.#events.push(event);
    return this.#events.length - 1;
  }

  #nextName(): string {
    const name = `${NEW_EVENT_PREFIX}${this.#newEventCount}`;
    this.#newEventCount += 1;
    return name;
  }
}

/** The place of a name in a list. A name that is not there is added at the end. */
function indexIn(list: string[], name: string): number {
  const index = list.indexOf(name);
  return index >= 0 ? index : list.push(name) - 1;
}
