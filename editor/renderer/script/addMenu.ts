/**
 * The "+" buttons of the Script page, and the menu that each one opens: what can come at that place.
 */

import { withItemAt } from "../../../core/lists.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { newSceneShot } from "../../viewer/scripts/sceneOfScript.ts";
import { scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { cardsOf, withRuleCards } from "../../viewer/scripts/scriptLanes.ts";
import { startRowOf } from "../../viewer/scripts/scriptRules.ts";
import { SCRIPT_EVENT_KINDS, SCRIPT_LIST_MAX, type ScriptCard, type ScriptEvent, type ScriptEventKind } from "../../viewer/scripts/scriptTypes.ts";
import { type CardKind, FAMILY, PICTURE } from "./scriptCardLook.ts";
import { changeLanes, changeRule, changeShot } from "./scriptChanges.ts";
import {
  type AddAt,
  type AddCardAt,
  type AddEventAt,
  blocks,
  lanesOf,
  placementOf,
  rowRules,
  sameAdd,
  type ScriptPlane,
  shotOf,
  type Spot,
  talkerOf,
  words,
} from "./scriptPlane.ts";

/** A script plays this many lanes at the same time, at most. */
const SCRIPT_LANES_MAX = 3;

function addCamera(page: ScriptPlane, block: string): void {
  const document = page.parts.document();
  if (document === null) {
    return;
  }
  const talker = talkerOf(page, block);
  page.selected = { block, where: "camera", index: 0 };
  page.menu = null;
  page.tab = "properties";
  changeShot(page, block, newSceneShot(document));
  page.parts.status(talker === undefined ? words.cameraAdded : words.cameraAddedTalk(talker.label));
}

export function plusButton(page: ScriptPlane, at: AddAt, big: boolean): HTMLButtonElement {
  const button = makeElement("button", "", big ? "script-plus big" : "script-plus");
  button.append(icon("add", 14));
  if (big) {
    button.append(makeElement("span", words.when));
    button.title = words.whenHelp;
  } else {
    button.title = words.add;
  }
  button.classList.toggle("open", sameAdd(page.menu, at));
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    page.menu = sameAdd(page.menu, at) ? null : at;
    page.draw();
  });
  return button;
}

export function menuFor(page: ScriptPlane, at: AddAt): HTMLDivElement {
  const box = makeElement("div", "", "popover script-menu");
  box.addEventListener("click", (event) => event.stopPropagation());
  if (at.where === "event") {
    box.append(...eventMenu(page, at));
  } else if (rowRules(page, at.block) !== null) {
    box.append(...ruleCardMenu(page, at));
  } else {
    box.append(...laneCardMenu(page, at));
  }
  return box;
}

function menuHeading(name: string): HTMLDivElement {
  return makeElement("div", name, "script-menu-heading");
}

function menuItem(kind: CardKind, add: () => void): HTMLButtonElement {
  const line = makeElement("button", "", `menu-item family-${FAMILY[kind]}`);
  line.append(icon(PICTURE[kind], 14), makeElement("span", words.kinds[kind].menu));
  line.addEventListener("click", add);
  return line;
}

/** Chooses the card that was just added: the panel shows its settings, and the menu closes. */
function chooseNewCard(page: ScriptPlane, spot: Spot): void {
  page.selected = spot;
  page.menu = null;
  page.tab = "properties";
}

/** What can start a script: an event, the end of another script, or another rule of the same script. */
function eventMenu(page: ScriptPlane, at: AddEventAt): HTMLElement[] {
  const kinds: ScriptEventKind[] = SCRIPT_EVENT_KINDS.filter((kind) => kind !== "script" && kind !== "rule");
  if (blocks(page).length > 1) {
    kinds.push("script");
  }
  if ((rowRules(page, at.block)?.length ?? 0) > 1) {
    kinds.push("rule");
  }
  return [menuHeading(words.menuWhen), ...kinds.map((kind) => menuItem(kind, () => addEvent(page, at, kind)))];
}

function addEvent(page: ScriptPlane, at: AddEventAt, kind: ScriptEventKind): void {
  const added: ScriptEvent = { kind, target: "" };
  const rules = rowRules(page, at.block);
  const rule = at.rule ?? 0;
  const events = rules === null ? lanesOf(page, at.block)?.events : rules[rule]?.events;
  if (events === undefined || events.length >= SCRIPT_LIST_MAX) {
    return;
  }
  if (rules === null) {
    chooseNewCard(page, { block: at.block, where: "event", index: events.length });
    changeLanes(page, at.block, (old) => ({ ...old, events: [...old.events, added] }));
  } else {
    chooseNewCard(page, { block: at.block, where: "event", rule, index: events.length });
    changeRule(page, at.block, rule, (old) => ({ ...old, events: [...old.events, added] }));
  }
  page.parts.status(words.added(words.kinds[kind].card));
}

/** The kinds of cards that change an element, in the order of the menu. */
const ELEMENT_CARDS = ["appear", "disappear", "break"] as const;

/**
 * What a rule can do: one wait before its actions, the camera, then actions. A rule has no "Replaces" and no second
 * lane.
 */
function ruleCardMenu(page: ScriptPlane, at: AddCardAt): HTMLElement[] {
  const rule = rowRules(page, at.block)?.[at.lane];
  const placement = placementOf(page, at.block);
  const canWait = rule?.wait === 0;
  // The camera comes when the script starts: only the row of the rule that starts it offers one.
  const canShowCamera = shotOf(page, at.block) === null && placement !== undefined && startRowOf(scriptOf(placement)) === rule?.id;
  return [
    ...(canWait || canShowCamera ? [menuHeading(words.menuThen)] : []),
    ...(canWait ? [menuItem("wait", () => addRuleCard(page, at, { kind: "wait", seconds: 1 }))] : []),
    ...(canShowCamera ? [menuItem("camera", () => addCamera(page, at.block))] : []),
    menuHeading(words.menuObject),
    ...ELEMENT_CARDS.map((kind) => menuItem(kind, () => addRuleCard(page, at, { kind, target: "" }))),
    menuHeading(words.menuCharacter),
    menuItem("nextLine", () => addRuleCard(page, at, { kind: "nextLine", target: "" })),
  ];
}

function addRuleCard(page: ScriptPlane, at: AddCardAt, card: ScriptCard): void {
  const rule = rowRules(page, at.block)?.[at.lane];
  if (rule === undefined || rule.then.length >= SCRIPT_LIST_MAX) {
    return;
  }
  const next = withRuleCards(rule, [...cardsOf(rule), card]);
  // A rule's wait is always its first card.
  chooseNewCard(page, { block: at.block, where: "card", lane: at.lane, index: card.kind === "wait" ? 0 : cardsOf(next).length - 1 });
  changeRule(page, at.block, at.lane, () => next);
  sayAdded(page, card);
}

/** What a lane can do next, and "Do something else at the same time", which adds a lane. */
function laneCardMenu(page: ScriptPlane, at: AddCardAt): HTMLElement[] {
  const lanes = lanesOf(page, at.block);
  return [
    menuHeading(words.menuThen),
    menuItem("wait", () => addLaneCard(page, at, { kind: "wait", seconds: 1 })),
    ...(shotOf(page, at.block) === null ? [menuItem("camera", () => addCamera(page, at.block))] : []),
    menuHeading(words.menuObject),
    ...ELEMENT_CARDS.map((kind) => menuItem(kind, () => addLaneCard(page, at, { kind, target: "" }))),
    menuItem("replace", () => addLaneCard(page, at, { kind: "replace", from: "", to: "", place: true })),
    menuHeading(words.menuCharacter),
    menuItem("nextLine", () => addLaneCard(page, at, { kind: "nextLine", target: "" })),
    ...(lanes !== null && lanes.rows.length < SCRIPT_LANES_MAX ? [menuHeading(words.menuAlso), newLaneItem(page, at.block)] : []),
  ];
}

function addLaneCard(page: ScriptPlane, at: AddCardAt, card: ScriptCard): void {
  const cards = lanesOf(page, at.block)?.rows[at.lane];
  if (cards === undefined || cards.length >= SCRIPT_LIST_MAX) {
    return;
  }
  chooseNewCard(page, { block: at.block, where: "card", lane: at.lane, index: cards.length });
  changeLanes(page, at.block, (old) => ({ ...old, rows: withItemAt(old.rows, at.lane, [...cards, card]) }));
  sayAdded(page, card);
}

function sayAdded(page: ScriptPlane, card: ScriptCard): void {
  page.parts.status(card.kind === "wait" ? words.waitAdded : words.added(words.kinds[card.kind].card));
}

/** "Do something else at the same time": a new empty lane, played together with the first one. */
function newLaneItem(page: ScriptPlane, block: string): HTMLButtonElement {
  const line = makeElement("button", "", "menu-item");
  line.title = words.alsoHelp;
  line.append(icon("split", 14), makeElement("span", words.alsoItem));
  line.addEventListener("click", () => {
    page.menu = null;
    page.selected = null;
    changeLanes(page, block, (old) => ({ ...old, rows: [...old.rows, []] }));
    page.parts.status(words.alsoAdded);
  });
  return line;
}
