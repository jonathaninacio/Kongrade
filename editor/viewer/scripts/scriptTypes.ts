/**
 * What a script is made of. A script waits for something in the game, then acts on the elements of the mod.
 *
 * A script has one of three forms:
 *   - "steps": one start, then steps that follow each other;
 *   - "rules": rules that say "When … Then …". A rule can wait for another rule;
 *   - "lanes": some events, then rows of cards. All the rows play at the same time. The Script page writes this form.
 */

import type { SceneShot } from "../blocks/cameras/sceneShot.ts";

/**
 * What a script can wait for, in the order of its menus:
 *   - "taken": the player takes a banana;
 *   - "bananas": the player has taken some of the bananas of the mod, in any order;
 *   - "entered": the player enters a Trigger area;
 *   - "beaten": the player beats an enemy;
 *   - "broken": a Write block breaks;
 *   - "objectBroken": the player breaks an object of the game, such as a rock;
 *   - "talked": a conversation with a character ends;
 *   - "script": another script has played to its end;
 *   - "rule": another rule of the same script has played.
 */
export const SCRIPT_EVENT_KINDS = ["taken", "bananas", "entered", "beaten", "broken", "objectBroken", "talked", "script", "rule"] as const;
export type ScriptEventKind = (typeof SCRIPT_EVENT_KINDS)[number];
/** The events that can start the steps of a script. */
export const START_EVENT_KINDS = ["taken", "bananas", "entered", "beaten", "broken", "objectBroken", "talked"] as const satisfies readonly ScriptEventKind[];
/** The events that happen to one element of the mod. */
export type ElementEventKind = Exclude<ScriptEventKind, "bananas" | "script" | "rule">;

export type ScriptEvent = {
  readonly kind: ScriptEventKind;
  /**
   * The id of the element, of the other script or of the other rule. Empty while none is chosen, and always for
   * "bananas".
   */
  readonly target: string;
  /** How many bananas "bananas" waits for. All of them when it is not there. */
  readonly count?: number;
};

/**
 * What a script can do:
 *   - "appear": the element is not there before;
 *   - "disappear": the element goes away;
 *   - "break": a Write block breaks into pieces;
 *   - "nextLine": a character says its second line from now on.
 */
export const SCRIPT_ACTION_KINDS = ["appear", "disappear", "break", "nextLine"] as const;
export type ScriptActionKind = (typeof SCRIPT_ACTION_KINDS)[number];

export type ScriptAction = {
  readonly kind: ScriptActionKind;
  /** The id of the element. Empty while none is chosen. */
  readonly target: string;
};

/** "all": the rule waits for all its events. "any": one of them is enough. */
export const SCRIPT_WHENS = ["all", "any"] as const;
export type ScriptWhen = (typeof SCRIPT_WHENS)[number];

export type ScriptStep = {
  /** How many seconds to wait before the actions. */
  readonly wait: number;
  readonly then: readonly ScriptAction[];
};

export type ScriptRule = {
  readonly id: string;
  readonly when: ScriptWhen;
  readonly events: readonly ScriptEvent[];
  /** How many seconds to wait between the events and the actions. */
  readonly wait: number;
  readonly then: readonly ScriptAction[];
};

export const SCRIPT_CARD_KINDS = ["wait", ...SCRIPT_ACTION_KINDS, "replace"] as const;
export type ScriptCardKind = (typeof SCRIPT_CARD_KINDS)[number];

/** A card of a row. "replace" makes `from` go away and `to` appear. With `place`, `to` stands where `from` was. */
export type ScriptCard =
  | { readonly kind: "wait"; readonly seconds: number }
  | { readonly kind: ScriptActionKind; readonly target: string }
  | { readonly kind: "replace"; readonly from: string; readonly to: string; readonly place: boolean };

export type ScriptLanes = {
  readonly when: ScriptWhen;
  readonly events: readonly ScriptEvent[];
  /** The script ends when its first row ends. */
  readonly rows: readonly (readonly ScriptCard[])[];
};
export const DEFAULT_LANES: ScriptLanes = { when: "all", events: [], rows: [[]] };

/** The colours of the cube that shows a script in the Action mode. */
export const SCRIPT_COLOR_NAMES = ["amber", "red", "blue", "green", "purple", "pink", "teal", "white"] as const;
export type ScriptColor = (typeof SCRIPT_COLOR_NAMES)[number];
export const SCRIPT_COLORS: Readonly<Record<ScriptColor, string>> = {
  amber: "#e8b43a",
  red: "#e05a5a",
  blue: "#5ab0e0",
  green: "#62c46a",
  purple: "#b07ae0",
  pink: "#e07ac0",
  teal: "#4ad0c4",
  white: "#f0f0f0",
};

export const SCRIPT_FORMS = ["steps", "rules", "lanes"] as const;

/** A script keeps its three forms, so nothing is lost when the user changes the form. Only the one of `form` plays. */
export type Script = {
  readonly form: (typeof SCRIPT_FORMS)[number];
  /**
   * Whether the script plays only once. The save of the player then remembers it. Otherwise it can play again at each
   * visit.
   */
  readonly remembered: boolean;
  readonly color: ScriptColor;
  /** What starts the steps. Null while nothing is chosen: the script never plays. */
  readonly start: ScriptEvent | null;
  readonly steps: readonly ScriptStep[];
  readonly rules: readonly ScriptRule[];
  readonly lanes?: ScriptLanes | undefined;
  /**
   * The scene that the player sees from the start of the script. When a conversation starts the script, the character
   * holds the scene (`sceneOfScript.ts`).
   */
  readonly camera?: SceneShot | undefined;
};

/** The longest wait, in seconds. */
export const SCRIPT_WAIT_MAX = 600;
/** The most steps or rules in a script, and the most events or actions in one of them. */
export const SCRIPT_LIST_MAX = 32;
/** The most bananas that an event can wait for. A mod never has as many. */
export const SCRIPT_BANANAS_MAX = 999;

/** Whether the user has chosen what the event waits for. */
export function isEventSet({ kind, target }: ScriptEvent): boolean {
  return kind === "bananas" || target !== "";
}

/** Whether the target of an event is an element of the mod. */
export function isElementEvent({ kind }: ScriptEvent): boolean {
  return kind !== "bananas" && kind !== "script" && kind !== "rule";
}
