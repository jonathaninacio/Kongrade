/**
 * The dialogues of the game (EventFlow). A dialogue is a file `Event/EventFlow/<name>.bfevfl`.
 *
 * A dialogue is a graph of events. It starts at an entry point, such as "Talk" when DK talks to a character, and each
 * event says which one comes next. An event uses an actor, such as the character ("NpcCommon") or DK ("Player"). The
 * events name each other, and the actors, by their place in their list.
 */

/** Instead of the place of an event: there is no next event. */
export const NO_EVENT = 0xffff;

/** A setting of an actor or of an event. A container has other settings, by name. */
export type EventFlowParameter =
  | { readonly type: "argument"; readonly value: string }
  | { readonly type: "container"; readonly entries: readonly EventFlowParameterEntry[] }
  | { readonly type: "int"; readonly value: number }
  | { readonly type: "bool"; readonly value: boolean }
  | { readonly type: "float"; readonly value: number }
  | { readonly type: "string"; readonly value: string }
  | { readonly type: "wstring"; readonly value: string }
  | { readonly type: "intArray"; readonly value: readonly number[] }
  | { readonly type: "boolArray"; readonly value: readonly boolean[] }
  | { readonly type: "floatArray"; readonly value: readonly number[] }
  | { readonly type: "stringArray"; readonly value: readonly string[] }
  | { readonly type: "wstringArray"; readonly value: readonly string[] }
  | { readonly type: "actor"; readonly name: string; readonly secondaryName: string };

export interface EventFlowParameterEntry {
  readonly name: string;
  readonly value: EventFlowParameter;
}

export interface EventFlowActor {
  readonly name: string;
  readonly secondaryName: string;
  readonly argumentName: string;
  /** What the events of this dialogue make it do. */
  readonly actions: readonly string[];
  /** The questions that the events of this dialogue ask it. */
  readonly queries: readonly string[];
  readonly parameters: EventFlowParameter | null;
  readonly entryPointIndex: number;
  readonly cutNumber: number;
}

/** What comes after an answer. */
export interface EventFlowCase {
  readonly value: number;
  readonly event: number;
}

/** Makes an actor do something. */
export interface ActionEvent {
  readonly kind: "action";
  readonly name: string;
  readonly nextEvent: number;
  readonly actorIndex: number;
  readonly actionIndex: number;
  readonly parameters: EventFlowParameter | null;
}

/** Asks a question to an actor. The answer chooses the next event. */
export interface SwitchEvent {
  readonly kind: "switch";
  readonly name: string;
  readonly actorIndex: number;
  readonly queryIndex: number;
  readonly parameters: EventFlowParameter | null;
  readonly cases: readonly EventFlowCase[];
}

/** Starts several events together. */
export interface ForkEvent {
  readonly kind: "fork";
  readonly name: string;
  /** The event that waits until all of them are over. */
  readonly joinEvent: number;
  readonly branches: readonly number[];
}

/** Waits until the events of a fork are over. */
export interface JoinEvent {
  readonly kind: "join";
  readonly name: string;
  readonly nextEvent: number;
}

/** Plays another entry point, then continues. */
export interface SubflowEvent {
  readonly kind: "subflow";
  readonly name: string;
  readonly nextEvent: number;
  readonly parameters: EventFlowParameter | null;
  /** The file of the entry point. It is empty when it is in the same file. */
  readonly flowchartName: string;
  readonly entryPointName: string;
}

export type EventFlowEvent = ActionEvent | SwitchEvent | ForkEvent | JoinEvent | SubflowEvent;

/** Where the game starts, such as "Talk" or "Wait". */
export interface EventFlowEntryPoint {
  readonly name: string;
  readonly mainEvent: number;
  /** The subflows that this entry point goes through. */
  readonly subflowEvents: readonly number[];
}

export interface EventFlowChart {
  readonly name: string;
  readonly actors: readonly EventFlowActor[];
  readonly events: readonly EventFlowEvent[];
  readonly entryPoints: readonly EventFlowEntryPoint[];
}
