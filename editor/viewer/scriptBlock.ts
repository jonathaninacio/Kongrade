/**
 * The Script block of Create: one block of the Action mode that tells a chain of events, in
 * place of switches made by hand. The editor makes the switches and the logic objects at export
 * (editor/viewer/scriptExport.ts).
 *
 * Three forms:
 *   - "steps": a start event, then step 1, step 2… each after the one before (and its wait);
 *   - "rules": "When … → Then …" rules; a rule waits for all (AND) or one (OR) of its events, which can be another rule
 *     of the script;
 *   - "lanes": the Script environment's: its events (all or one of them), then lanes of cards
 *     played left to right, each lane at the same time as the others: waits, and actions (a card "Replaces" makes one
 *     copy disappear and another appear, at its place if asked). An event can be another Script block's end ("After").
 * Each script is remembered (saved switches: its effect stays after a sublayer reload) or not (plain switches: its
 * effect resets on a sublayer reload, and it can play again).
 * A script may show a Camera of the mod while it plays (`camera`; when an NPC's talk starts it, that conversation holds the
 * camera instead: editor/viewer/scriptCamera.ts).
 * Plain data.
 */

import { readSceneShot, type SceneShot } from "./sceneShot.ts";

/** The catalogue key of the Script block. */
export const SCRIPT_KEY = "builtin:Script";
/** Its name in the catalogue and its first label. */
export const SCRIPT_NAME = "Script";

/** The colours a Script block can take (its cube in the Action mode). */
export const SCRIPT_COLORS = {
  amber: "#e8b43a",
  red: "#e05a5a",
  blue: "#5ab0e0",
  green: "#62c46a",
  purple: "#b07ae0",
  pink: "#e07ac0",
  teal: "#4ad0c4",
  white: "#f0f0f0",
} as const;
export type ScriptColor = keyof typeof SCRIPT_COLORS;

/** What a script waits for, in the order of its menus. */
export const SCRIPT_EVENT_KINDS = ["taken", "bananas", "entered", "beaten", "broken", "objectBroken", "talked", "script", "rule"] as const;
export type ScriptEventKind = (typeof SCRIPT_EVENT_KINDS)[number];
/**
 * "taken": a banana of the mod is taken; "bananas": `count` of the mod's bananas are taken, in any order (absent: all of
 * them, those added later too); "entered": DK enters a Trigger area; "beaten": DK beats an enemy; "broken": a Write block
 * breaks; "objectBroken": DK breaks an object of the game (a rock, never a crate or a barrel); "talked": the conversation with an NPC
 * ends; "script": another Script block has played to its end (`target` is its placement id; its end: `scriptEndRule`);
 * "rule": another rule of the same script has played (`target` is the rule's id).
 */
export interface ScriptEvent {
  readonly kind: ScriptEventKind;
  /** The copy's placement id (a rule's id for "rule"); "" while none is chosen, and always for "bananas". */
  readonly target: string;
  /** "bananas" only: how many (1 or more); absent: all. */
  readonly count?: number;
}
/** The most bananas an event can wait for (a mod never holds as many). */
export const SCRIPT_BANANAS_MAX = 999;

/** Whether an event says what it waits for ("bananas" names no copy: it always does). */
export function isEventSet(event: ScriptEvent): boolean {
  return event.kind === "bananas" || event.target !== "";
}

/** What a script does. */
export const SCRIPT_ACTION_KINDS = ["appear", "disappear", "break", "nextLine"] as const;
export type ScriptActionKind = (typeof SCRIPT_ACTION_KINDS)[number];
/**
 * "appear" / "disappear": a copy or a Write block (absent until then / taken away); "break": a Write block breaks into
 * fragments; "nextLine": an NPC says its line after the switch ("TalkBalloon_SwitchOn").
 */
export interface ScriptAction {
  readonly kind: ScriptActionKind;
  /** The copy's placement id; "" while none is chosen. */
  readonly target: string;
}

/** A step of the "steps" form: after the step before (or the start), wait, then do. */
export interface ScriptStep {
  /** Seconds to wait before it (0: at once). */
  readonly wait: number;
  readonly then: readonly ScriptAction[];
}

/** A rule of the "rules" form. */
export interface ScriptRule {
  /** Its id in the script ("r1"), for the rules that wait for it. */
  readonly id: string;
  /** "all": every event (AND); "any": one of them (OR). */
  readonly when: "all" | "any";
  readonly events: readonly ScriptEvent[];
  /** Seconds to wait once its events are there (0: at once). */
  readonly wait: number;
  readonly then: readonly ScriptAction[];
}

/**
 * A card of a lane: a wait, an action, or "replace" (`from` disappears, `to` appears; `place`: `to` stands where `from`
 * stood, the export copying its place, turn and stretch).
 */
export type ScriptCard =
  | { readonly kind: "wait"; readonly seconds: number }
  | { readonly kind: ScriptActionKind; readonly target: string }
  | { readonly kind: "replace"; readonly from: string; readonly to: string; readonly place: boolean };
export const SCRIPT_CARD_KINDS = ["wait", ...SCRIPT_ACTION_KINDS, "replace"] as const;
export type ScriptCardKind = (typeof SCRIPT_CARD_KINDS)[number];

/** The "lanes" form: its events, then its lanes (the first one is the script's own: its end is the script's end). */
export interface ScriptLanes {
  readonly when: "all" | "any";
  readonly events: readonly ScriptEvent[];
  readonly rows: readonly (readonly ScriptCard[])[];
}

export const DEFAULT_LANES: ScriptLanes = { when: "all", events: [], rows: [[]] };

export interface Script {
  readonly form: "steps" | "rules" | "lanes";
  /** True: played once for good (it stays played after a reload); false: plays again at each visit. */
  readonly remembered: boolean;
  readonly color: ScriptColor;
  /** The "steps" form: what starts it (null: not chosen, the script never plays). */
  readonly start: ScriptEvent | null;
  readonly steps: readonly ScriptStep[];
  /** The "rules" form. Both forms are kept: changing the form loses nothing. */
  readonly rules: readonly ScriptRule[];
  /** The "lanes" form (absent: `DEFAULT_LANES`). */
  readonly lanes?: ScriptLanes;
  /** The Camera shown from its start (absent: none, or its NPC's conversation shows it). */
  readonly camera?: SceneShot;
}

/** The longest wait, in seconds (the game counts in frames, 60 a second). */
export const SCRIPT_WAIT_MAX = 600;
/** The most steps, rules, events of a rule and actions of a step or rule. */
export const SCRIPT_LIST_MAX = 32;

export const DEFAULT_SCRIPT: Script = { form: "steps", remembered: true, color: "amber", start: null, steps: [{ wait: 0, then: [] }], rules: [] };

/** A placement's script (the default when it has none yet). */
export function scriptOf(placement: { readonly script?: Script }): Script {
  return placement.script ?? DEFAULT_SCRIPT;
}

/** A script's lanes (the default when it has none yet). */
export function lanesOf(script: Script): ScriptLanes {
  return script.lanes ?? DEFAULT_LANES;
}

/** The actions a card does ("replace": the old one disappears, the new one appears). */
export function cardActions(card: ScriptCard): ScriptAction[] {
  if (card.kind === "wait") {
    return [];
  }
  if (card.kind === "replace") {
    return [
      { kind: "disappear", target: card.from },
      { kind: "appear", target: card.to },
    ];
  }
  return [{ kind: card.kind, target: card.target }];
}

/**
 * A "steps" script as lanes (the Script environment shows it so; it becomes "lanes" once changed there): its start, then
 * one lane, each step's wait then its actions.
 */
export function stepsAsLanes(script: Script): ScriptLanes {
  const cards: ScriptCard[] = [];
  for (const step of script.steps) {
    if (step.wait > 0) {
      cards.push({ kind: "wait", seconds: step.wait });
    }
    cards.push(...step.then.map((action): ScriptCard => ({ kind: action.kind, target: action.target })));
  }
  return { when: "all", events: script.start === null ? [] : [script.start], rows: [cards] };
}

/** A rule's cards in the Script environment: its wait (when it has one), then its actions. */
export function ruleCards(rule: ScriptRule): ScriptCard[] {
  return [...(rule.wait > 0 ? [{ kind: "wait" as const, seconds: rule.wait }] : []), ...rule.then.map((action): ScriptCard => ({ kind: action.kind, target: action.target }))];
}

/** A rule with these cards: its wait is the first wait card's (a rule waits once, before its actions); "replace" is not a rule's. */
export function withRuleCards(rule: ScriptRule, cards: readonly ScriptCard[]): ScriptRule {
  const wait = cards.find((card) => card.kind === "wait");
  const then = cards.flatMap((card): ScriptAction[] => (card.kind === "wait" || card.kind === "replace" ? [] : [{ kind: card.kind, target: card.target }]));
  return { ...rule, wait: wait?.kind === "wait" ? wait.seconds : 0, then };
}

/**
 * A "rules" script of one rule that waits for no other rule, as lanes (the Script environment shows it so; it becomes
 * "lanes" once changed there): its events, then one lane, its wait then its actions. Null: several rules, shown one row
 * each.
 */
export function rulesAsLanes(script: Script): ScriptLanes | null {
  const [rule, ...more] = script.rules;
  if (rule === undefined) {
    return DEFAULT_LANES;
  }
  if (more.length > 0 || rule.events.some((event) => event.kind === "rule")) {
    return null;
  }
  return { when: rule.when, events: rule.events, rows: [ruleCards(rule)] };
}

/** The script as the Script environment shows it as lanes (null: a "rules" script of several rules, one row each there). */
export function shownLanes(script: Script): ScriptLanes | null {
  return script.form === "lanes" ? lanesOf(script) : script.form === "steps" ? stepsAsLanes(script) : rulesAsLanes(script);
}

/** The rules without the one at `index`; the events that waited for it go too. */
export function withoutRule(rules: readonly ScriptRule[], index: number): ScriptRule[] {
  const gone = rules[index]?.id;
  return rules.filter((_, at) => at !== index).map((rule) => ({ ...rule, events: rule.events.filter((event) => event.kind !== "rule" || event.target !== gone) }));
}

/** A rule with nothing in it: no event, no wait, no action. */
export function isEmptyRule(rule: ScriptRule): boolean {
  return rule.events.length === 0 && rule.wait === 0 && rule.then.length === 0;
}

/** The ids of the rules lanes make: "l0" for the events, then "l<lane>.<part>" (a lane split at its waits). */
function lanesRules(lanes: ScriptLanes): ScriptRule[] {
  const chosen = <Item extends { readonly target: string }>(items: readonly Item[]): Item[] => items.filter((item) => item.target !== "");
  const events = lanes.events.filter((event) => isEventSet(event) && event.kind !== "rule");
  if (events.length === 0) {
    return [];
  }
  const rules: ScriptRule[] = [{ id: "l0", when: lanes.when, events, wait: 0, then: [] }];
  lanes.rows.forEach((cards, lane) => {
    let after = "l0";
    let wait = 0;
    let then: ScriptAction[] = [];
    let part = 0;
    const close = (): void => {
      part++;
      const id = `l${lane + 1}.${part}`;
      rules.push({ id, when: "all", events: [{ kind: "rule", target: after }], wait: Math.min(wait, SCRIPT_WAIT_MAX), then });
      after = id;
      wait = 0;
      then = [];
    };
    for (const card of cards) {
      if (card.kind === "wait") {
        if (then.length > 0) {
          close();
        }
        wait += card.seconds;
      } else {
        then.push(...chosen(cardActions(card)));
      }
    }
    if (then.length > 0 || wait > 0) {
      close();
    }
  });
  return rules;
}

/**
 * The rule whose playing is the script's end, for the Script blocks that wait for it ("After"): the last rule of the
 * first lane (the events' rule when it is empty), the last step, or the last rule. Null: it never plays.
 */
export function scriptEndRule(script: Script): string | null {
  const rules = scriptRules(script);
  if (script.form === "lanes") {
    const own = rules.filter((rule) => rule.id.startsWith("l1."));
    return own.at(-1)?.id ?? (rules.length > 0 ? "l0" : null);
  }
  return rules.at(-1)?.id ?? null;
}

/**
 * The copies that a "replace" card asks to stand at the place of the one they replace: the new one's id → the old
 * one's (the first card asking wins).
 */
export function replacedPlaces(placements: readonly { readonly assetKey: string; readonly script?: Script }[]): Map<string, string> {
  const places = new Map<string, string>();
  for (const placement of placements) {
    const script = scriptOf(placement);
    if (!isScriptBlock(placement) || script.form !== "lanes") {
      continue;
    }
    for (const card of lanesOf(script).rows.flat()) {
      if (card.kind === "replace" && card.place && card.from !== "" && card.to !== "" && card.from !== card.to && !places.has(card.to)) {
        places.set(card.to, card.from);
      }
    }
  }
  return places;
}

/**
 * The copies that one script makes appear and another (or the same) makes disappear: the game cannot (an NPC that
 * appeared by a switch never disappears; for NPCs, the game's pair).
 */
export function appearingThenDisappearing(placements: readonly { readonly assetKey: string; readonly script?: Script }[]): string[] {
  const appear = new Set<string>();
  const disappear = new Set<string>();
  for (const placement of placements) {
    if (!isScriptBlock(placement)) {
      continue;
    }
    for (const rule of scriptRules(scriptOf(placement))) {
      for (const action of rule.then) {
        if (action.kind === "appear") {
          appear.add(action.target);
        } else if (action.kind === "disappear") {
          disappear.add(action.target);
        }
      }
    }
  }
  return [...appear].filter((id) => disappear.has(id));
}

/** The copies scripts make appear (as written, whether the script plays or not): the NPCs the environment greys. */
export function appearingTargets(placements: readonly { readonly assetKey: string; readonly script?: Script }[]): Set<string> {
  const found = new Set<string>();
  for (const placement of placements) {
    if (isScriptBlock(placement)) {
      for (const action of writtenActions(scriptOf(placement))) {
        if (action.kind === "appear") {
          found.add(action.target);
        }
      }
    }
  }
  return found;
}

/** The actions of a script as written in its form, its start chosen or not. */
export function writtenActions(script: Script): ScriptAction[] {
  if (script.form === "lanes") {
    return lanesOf(script).rows.flatMap((cards) => cards.flatMap(cardActions));
  }
  return (script.form === "steps" ? script.steps : script.rules).flatMap((part) => part.then);
}

/** The events of a script as written in its form. */
export function writtenEvents(script: Script): ScriptEvent[] {
  if (script.form === "lanes") {
    return [...lanesOf(script).events];
  }
  return script.form === "steps" ? (script.start === null ? [] : [script.start]) : script.rules.flatMap((rule) => rule.events);
}

export function isScriptBlock(placement: { readonly assetKey: string }): boolean {
  return placement.assetKey === SCRIPT_KEY;
}

/** A free rule id of a script ("r1", "r2"…). */
export function newRuleId(script: Script): string {
  const taken = new Set(script.rules.map((rule) => rule.id));
  let index = 1;
  while (taken.has(`r${index}`)) {
    index++;
  }
  return `r${index}`;
}

/**
 * The script as rules, whatever its form: the steps become a chain of rules ("s1" waits for the start, "s2" for "s1"…).
 * Events and actions without a target are left out, and so are rules left without events.
 */
export function scriptRules(script: Script): ScriptRule[] {
  const chosen = <Item extends { readonly target: string }>(items: readonly Item[]): Item[] => items.filter((item) => item.target !== "");
  if (script.form === "lanes") {
    return lanesRules(lanesOf(script));
  }
  if (script.form === "steps") {
    if (script.start === null || !isEventSet(script.start) || script.start.kind === "rule") {
      return [];
    }
    return script.steps.map((step, index) => ({
      id: `s${index + 1}`,
      when: "all",
      events: [index === 0 ? script.start ?? { kind: "rule", target: "" } : { kind: "rule", target: `s${index}` }],
      wait: step.wait,
      then: chosen(step.then),
    }));
  }
  const ids = new Set(script.rules.map((rule) => rule.id));
  return script.rules
    .map((rule) => ({ ...rule, events: rule.events.filter((event) => isEventSet(event) && (event.kind !== "rule" || (ids.has(event.target) && event.target !== rule.id))), then: chosen(rule.then) }))
    .filter((rule) => rule.events.length > 0);
}

const startsScript = (rule: ScriptRule): boolean => rule.events.length > 0 && rule.events.every((event) => event.kind !== "rule");

/** The rule that starts a script: its first one that waits for no other rule of it (undefined: it never plays). */
export function startRuleOf(script: Script): ScriptRule | undefined {
  return scriptRules(script).find(startsScript);
}

/** The id of the rule that starts a "rules" script, even while its events have no target yet (undefined: none does). */
export function startRowOf(script: Script): string | undefined {
  return (startRuleOf(script) ?? script.rules.find(startsScript))?.id;
}

/**
 * When each rule of a script plays, in seconds after the script's start (its first rule's events), by rule id. A rule that
 * waits for something else than that start (another event) has no known time: absent.
 */
export function ruleTimes(script: Script): Map<string, number> {
  const rules = scriptRules(script);
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const start = rules.find(startsScript);
  const times = new Map<string, number>();
  const timeOf = (rule: ScriptRule, path: readonly string[]): number | undefined => {
    if (rule === start) {
      return rule.wait;
    }
    const waited = rule.events.map((event) => {
      const other = event.kind === "rule" && !path.includes(event.target) ? byId.get(event.target) : undefined;
      return other === undefined ? undefined : timeOf(other, [...path, rule.id]);
    });
    const known = waited.filter((time) => time !== undefined);
    if (known.length === 0 || (rule.when === "all" && known.length < waited.length)) {
      return undefined;
    }
    return (rule.when === "all" ? Math.max(...known) : Math.min(...known)) + rule.wait;
  };
  for (const rule of rules) {
    const time = timeOf(rule, []);
    if (time !== undefined) {
      times.set(rule.id, time);
    }
  }
  return times;
}

/** How long a script takes from its start to the last thing it does, in seconds. */
export function scriptSeconds(script: Script): number {
  return Math.max(0, ...ruleTimes(script).values());
}

/** When each card of a lane plays, in seconds after the lane's start (a wait: when it starts). */
export function cardTimes(cards: readonly ScriptCard[]): number[] {
  let time = 0;
  return cards.map((card) => {
    const at = time;
    time += card.kind === "wait" ? card.seconds : 0;
    return at;
  });
}

/** The copies a script uses (its events' and actions' targets; not all the bananas "bananas" counts), for the lines of the Action mode. */
export function scriptTargets(script: Script): { readonly events: readonly string[]; readonly actions: readonly string[] } {
  const rules = scriptRules(script);
  return {
    events: [...new Set(rules.flatMap((rule) => rule.events.filter((event) => event.kind !== "rule" && event.kind !== "script" && event.kind !== "bananas").map((event) => event.target)))],
    actions: [...new Set(rules.flatMap((rule) => rule.then.map((action) => action.target)))],
  };
}

/**
 * A script whose targets named in `renamed` (placement id → another) are the other ones; the same script when it uses
 * none. What it then does twice (several blocks baked into one: bakeTogether.ts) is done once.
 */
export function withScriptTargets(script: Script, renamed: ReadonlyMap<string, string>): Script {
  let changed = false;
  const made = withTargets(script, (id) => {
    const to = renamed.get(id);
    changed ||= to !== undefined && to !== id;
    return to ?? id;
  }, (id) => id);
  return changed ? made : script;
}

/**
 * A script where every element it names (its targets, the other Script blocks it waits for, its camera) is `other`'s
 * answer for it ("": none chosen). For a group's copy: what is in the group follows it, the rest is to be chosen again.
 */
export function withEachScriptTarget(script: Script, other: (id: string) => string): Script {
  const named = (id: string): string => (id === "" ? "" : other(id));
  const made = withTargets(script, named, named);
  return made.camera === undefined ? made : { ...made, camera: { ...made.camera, camera: named(made.camera.camera) } };
}

/** A script with its targets changed by `other`, and the Script blocks it waits for by `block`. */
function withTargets(script: Script, other: (id: string) => string, block: (id: string) => string): Script {
  const once = <Item extends { readonly kind: string }>(items: readonly Item[]): Item[] => {
    const seen = new Set<string>();
    return items.filter((item) => {
      const key = JSON.stringify(item);
      // A wait may come twice; so may an action not chosen yet.
      const kept = item.kind === "wait" || !seen.has(key) || key.includes('"target":""');
      seen.add(key);
      return kept;
    });
  };
  const event = (one: ScriptEvent): ScriptEvent => (one.kind === "rule" || one.kind === "bananas" ? one : { ...one, target: one.kind === "script" ? block(one.target) : other(one.target) });
  const action = (one: ScriptAction): ScriptAction => ({ ...one, target: other(one.target) });
  const card = (one: ScriptCard): ScriptCard => (one.kind === "wait" ? one : one.kind === "replace" ? { ...one, from: other(one.from), to: other(one.to) } : { ...one, target: other(one.target) });
  return {
    ...script,
    start: script.start === null ? null : event(script.start),
    steps: script.steps.map((step) => ({ ...step, then: once(step.then.map(action)) })),
    rules: script.rules.map((rule) => ({ ...rule, events: once(rule.events.map(event)), then: once(rule.then.map(action)) })),
    ...(script.lanes === undefined ? {} : { lanes: { ...script.lanes, events: once(script.lanes.events.map(event)), rows: script.lanes.rows.map((row) => once(row.map(card))) } }),
  };
}

/**
 * The Script blocks among `placements` that do `kind` to the copy `target` (in the form shown, its start chosen or not):
 * the ones that make an NPC say its next line, for its Dialogue tab.
 */
export function scriptsActingOn<Placement extends { readonly assetKey: string; readonly script?: Script }>(
  placements: readonly Placement[],
  target: string,
  kind: ScriptActionKind,
): Placement[] {
  // Its actions as written, its start chosen or not (one just added by "Add a Script" counts, so as not to be made twice).
  return placements.filter((placement) => isScriptBlock(placement) && writtenActions(scriptOf(placement)).some((action) => action.kind === kind && action.target === target));
}

/** A new script that makes `target` do `kind` (its start still to choose): the Dialogue tab's "Add a Script". */
export function scriptDoing(kind: ScriptActionKind, target: string): Script {
  return { ...DEFAULT_SCRIPT, steps: [{ wait: 0, then: [{ kind, target }] }] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readChoice<Choice extends string>(value: unknown, choices: readonly Choice[], where: string): Choice {
  if (typeof value !== "string" || !(choices as readonly string[]).includes(value)) {
    throw new Error(`${where} must be one of ${choices.join(", ")}.`);
  }
  return value as Choice;
}

function readTarget(value: unknown, where: string): string {
  if (typeof value !== "string" || value.length > 64) {
    throw new Error(`${where} must be an id (at most 64 characters).`);
  }
  return value;
}

function readWait(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > SCRIPT_WAIT_MAX) {
    throw new Error(`${where} must be a number of seconds from 0 to ${SCRIPT_WAIT_MAX}.`);
  }
  return value;
}

function readList<Item>(value: unknown, where: string, read: (item: unknown, at: string) => Item): Item[] {
  if (!Array.isArray(value) || value.length > SCRIPT_LIST_MAX) {
    throw new Error(`${where} must be a list of at most ${SCRIPT_LIST_MAX}.`);
  }
  return value.map((item, index) => read(item, `${where}.${index}`));
}

function readEvent(value: unknown, where: string): ScriptEvent {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const kind = readChoice(value["kind"], SCRIPT_EVENT_KINDS, `${where}.kind`);
  if (kind === "bananas") {
    return { kind, target: "", ...(value["count"] === undefined ? {} : { count: readBananaCount(value["count"], `${where}.count`) }) };
  }
  return { kind, target: readTarget(value["target"], `${where}.target`) };
}

/** How many bananas an event waits for: a whole number from 1 to `most` (a session file's, or the AI's). */
export function readBananaCount(value: unknown, where: string, most = SCRIPT_BANANAS_MAX): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > most) {
    throw new Error(`${where} must be a whole number from 1 to ${most} (or left out: all the bananas).`);
  }
  return value;
}

function readCard(value: unknown, where: string): ScriptCard {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const kind = readChoice(value["kind"], SCRIPT_CARD_KINDS, `${where}.kind`);
  if (kind === "wait") {
    return { kind, seconds: readWait(value["seconds"], `${where}.seconds`) };
  }
  if (kind === "replace") {
    if (typeof value["place"] !== "boolean") {
      throw new Error(`${where}.place must be true or false.`);
    }
    return { kind, from: readTarget(value["from"], `${where}.from`), to: readTarget(value["to"], `${where}.to`), place: value["place"] };
  }
  return { kind, target: readTarget(value["target"], `${where}.target`) };
}

function readLanes(value: unknown, where: string): ScriptLanes {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const rows = readList(value["rows"], `${where}.rows`, (item, at) => readList(item, at, readCard));
  if (rows.length === 0) {
    throw new Error(`${where}.rows must hold one lane at least.`);
  }
  return { when: readChoice(value["when"], ["all", "any"] as const, `${where}.when`), events: readList(value["events"], `${where}.events`, readEvent), rows };
}

function readAction(value: unknown, where: string): ScriptAction {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  return { kind: readChoice(value["kind"], SCRIPT_ACTION_KINDS, `${where}.kind`), target: readTarget(value["target"], `${where}.target`) };
}

/** A script from parsed JSON (a session file); throws with the faulty field's path. */
export function readScript(value: unknown, where: string): Script {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  if (typeof value["remembered"] !== "boolean") {
    throw new Error(`${where}.remembered must be true or false.`);
  }
  return {
    form: readChoice(value["form"], ["steps", "rules", "lanes"] as const, `${where}.form`),
    remembered: value["remembered"],
    color: readChoice(value["color"], Object.keys(SCRIPT_COLORS) as ScriptColor[], `${where}.color`),
    start: value["start"] === null ? null : readEvent(value["start"], `${where}.start`),
    steps: readList(value["steps"], `${where}.steps`, (item, at) => {
      if (!isRecord(item)) {
        throw new Error(`${at} must be an object.`);
      }
      return { wait: readWait(item["wait"], `${at}.wait`), then: readList(item["then"], `${at}.then`, readAction) };
    }),
    rules: readList(value["rules"], `${where}.rules`, (item, at) => {
      if (!isRecord(item)) {
        throw new Error(`${at} must be an object.`);
      }
      return {
        id: readTarget(item["id"], `${at}.id`),
        when: readChoice(item["when"], ["all", "any"] as const, `${at}.when`),
        events: readList(item["events"], `${at}.events`, readEvent),
        wait: readWait(item["wait"], `${at}.wait`),
        then: readList(item["then"], `${at}.then`, readAction),
      };
    }),
    ...(value["lanes"] === undefined ? {} : { lanes: readLanes(value["lanes"], `${where}.lanes`) }),
    ...(value["camera"] === undefined ? {} : { camera: readSceneShot(value["camera"], `${where}.camera`) }),
  };
}
