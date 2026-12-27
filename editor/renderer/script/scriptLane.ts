/**
 * Draws one script on the plane: its title, its events, then its cards from left to right.
 *
 * A script of several rules shows one row for each rule.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { newRuleId, scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { cardsOf, isEmptyRule, shownLanes } from "../../viewer/scripts/scriptLanes.ts";
import { startRowOf } from "../../viewer/scripts/scriptRules.ts";
import {
  type Script,
  SCRIPT_COLORS,
  SCRIPT_LIST_MAX,
  type ScriptCard,
  type ScriptEvent,
  type ScriptLanes,
  type ScriptRule,
} from "../../viewer/scripts/scriptTypes.ts";
import { plusButton } from "./addMenu.ts";
import { bandOf, lateCards } from "./cameraBand.ts";
import { arrowSign, cameraCard, cardButton } from "./scriptCards.ts";
import { changeLanes, changeRule, changeRules } from "./scriptChanges.ts";
import { memoryWords } from "./scriptMemory.ts";
import { placementOf, type ScriptPlane, words } from "./scriptPlane.ts";

const ICON_SIZE = 14;

/** Whether a script waits for all its events, or for one of them. */
type When = ScriptLanes["when"];

const OTHER_WHEN: Readonly<Record<When, When>> = { all: "any", any: "all" };

export function laneOf(page: ScriptPlane, placement: ModPlacement): HTMLElement {
  const script = scriptOf(placement);
  const lanes = shownLanes(script);
  const lane = makeElement("div", "", "script-lane");
  lane.classList.toggle("current", page.chosenBlock === placement.id);
  lane.append(laneTitle(page, placement, script), ...(lanes === null ? ruleRows(page, placement.id, script) : laneRows(page, placement.id, lanes)));
  return lane;
}

/** The colour, the name and the memory of a script. A click shows its settings. */
function laneTitle(page: ScriptPlane, { id, label }: ModPlacement, { color, remembered }: Script): HTMLElement {
  const square = makeElement("span", "", "script-square");
  square.style.background = SCRIPT_COLORS[color];
  const memory = memoryWords(remembered);
  memory.classList.add("script-lane-memory");
  const title = makeElement("button", "", "script-lane-title");
  title.append(square, makeElement("span", label, "script-lane-name"), makeElement("span", "·", "muted"), memory);
  title.addEventListener("click", (event) => {
    event.stopPropagation();
    page.chosenBlock = id;
    page.selected = null;
    page.menu = null;
    page.tab = "scripts";
    page.draw();
  });
  return title;
}

// ---------- A script of one rule ----------

function laneRows(page: ScriptPlane, block: string, { when, events, rows }: ScriptLanes): HTMLElement[] {
  const row = makeElement("div", "", "script-row");
  if (events.length === 0) {
    row.append(plusButton(page, { block, where: "event" }, true));
    return [row];
  }
  const toggle = (): void => changeLanes(page, block, (old) => ({ ...old, when: OTHER_WHEN[old.when] }));
  const fork = makeElement("div", "", rows.length > 1 ? "script-fork" : "script-lanes");
  for (const [lane, cards] of rows.entries()) {
    const line = makeElement("div", "", "script-row");
    line.append(...cardButtons(page, { block, lane }, cards, lateCards(page, block, cards)));
    fork.append(line);
  }
  row.append(eventsFrame(page, { block }, { when, events, toggle }), arrowSign(), ...cameraButtons(page, block), fork);
  return [row, ...bandOf(page, block)];
}

// ---------- A script of several rules ----------

function ruleRows(page: ScriptPlane, block: string, script: Script): HTMLElement[] {
  const start = startRowOf(script);
  return [...script.rules.flatMap((rule, index) => ruleRow(page, { block, rule: index }, rule, rule.id === start)), addRuleButton(page, block, script)];
}

/** `isStart` says whether this rule starts the script: the camera comes after it. */
function ruleRow(page: ScriptPlane, at: EventsAt & { readonly rule: number }, rule: ScriptRule, isStart: boolean): HTMLElement[] {
  const { block, rule: index } = at;
  const { when, events } = rule;
  const cards = cardsOf(rule);
  const toggle = (): void => changeRule(page, block, index, (old) => ({ ...old, when: OTHER_WHEN[old.when] }));
  const row = makeElement("div", "", "script-row script-rule");
  row.append(
    makeElement("span", words.ruleName(index + 1), "script-rule-name"),
    events.length === 0 ? plusButton(page, { block, where: "event", rule: index }, true) : eventsFrame(page, at, { when, events, toggle }),
  );
  if (isEmptyRule(rule)) {
    return [row];
  }
  row.append(
    arrowSign(),
    ...(isStart ? cameraButtons(page, block) : []),
    ...cardButtons(page, { block, lane: index }, cards, lateCards(page, block, cards, rule)),
  );
  return isStart ? [row, ...bandOf(page, block)] : [row];
}

function addRuleButton(page: ScriptPlane, block: string, { rules }: Script): HTMLElement {
  const add = makeElement("button", "", "script-add-rule");
  add.append(icon("add", ICON_SIZE), makeElement("span", words.addRule));
  add.title = words.addRuleHelp;
  add.disabled = rules.length >= SCRIPT_LIST_MAX;
  add.addEventListener("click", (event) => {
    event.stopPropagation();
    addRule(page, block, rules);
  });
  return add;
}

/** Adds a rule and opens the menu of its events. When a rule is still empty, it is used instead of a new one. */
function addRule(page: ScriptPlane, block: string, rules: readonly ScriptRule[]): void {
  const empty = rules.findIndex(isEmptyRule);
  page.chosenBlock = block;
  page.selected = null;
  page.tab = "properties";
  page.menu = { block, where: "event", rule: empty >= 0 ? empty : rules.length };
  if (empty >= 0) {
    page.draw();
    return;
  }
  const placement = placementOf(page, block);
  if (placement !== undefined) {
    changeRules(page, block, (old) => [...old, { id: newRuleId(old), when: "all", events: [], wait: 0, then: [] }]);
  }
  page.parts.status(words.ruleAdded);
}

// ---------- What both kinds of script show ----------

/** The events of a script, or of one of its rules. */
interface EventsAt {
  readonly block: string;
  readonly rule?: number;
}

interface ShownEvents {
  readonly when: When;
  readonly events: readonly ScriptEvent[];
  /** Goes from "all" to "one of them", and back. */
  readonly toggle: () => void;
}

/** The events in their frame, then a "+". */
function eventsFrame(page: ScriptPlane, at: EventsAt, { when, events, toggle }: ShownEvents): HTMLElement {
  const whenButton = makeElement("button", when === "all" ? words.all : words.any, "script-when");
  whenButton.title = when === "all" ? words.allHelp : words.anyHelp;
  whenButton.addEventListener("click", (event) => {
    event.stopPropagation();
    toggle();
  });
  const frame = makeElement("div", "", "script-events");
  frame.append(
    whenButton,
    ...events.map((event, index) => cardButton(page, event, { ...at, where: "event", index })),
    plusButton(page, { ...at, where: "event" }, false),
  );
  return frame;
}

function cameraButtons(page: ScriptPlane, block: string): HTMLElement[] {
  return cameraCard(page, block).flatMap((camera) => [camera, arrowSign()]);
}

/** The cards of a lane, each followed by an arrow, then a "+". `late` says which ones play after the camera. */
function cardButtons(
  page: ScriptPlane,
  at: { readonly block: string; readonly lane: number },
  cards: readonly ScriptCard[],
  late: readonly boolean[],
): HTMLElement[] {
  return [
    ...cards.flatMap((card, index) => [cardButton(page, card, { ...at, where: "card", index }, late[index]), arrowSign()]),
    plusButton(page, { ...at, where: "card" }, false),
  ];
}
