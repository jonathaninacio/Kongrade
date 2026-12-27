/**
 * The panel of the chosen card: the settings of an event, of an action, or of the camera.
 */

import { withItemAt, withoutItemAt } from "../../../core/lists.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { withPlaceOf } from "../../viewer/bake/bakedGroups.ts";
import type { SceneShot } from "../../viewer/blocks/cameras/sceneShot.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { SCRIPT_WANTED } from "../../viewer/export/scripts/scriptTarget.ts";
import { cameraOfShot } from "../../viewer/scripts/sceneOfScript.ts";
import { cardsOf, isEmptyRule, withoutRule, withRuleCards } from "../../viewer/scripts/scriptLanes.ts";
import {
  type ElementEventKind,
  SCRIPT_WAIT_MAX,
  type ScriptActionKind,
  type ScriptCard,
  type ScriptEvent,
  type ScriptRule,
} from "../../viewer/scripts/scriptTypes.ts";
import { cameraMenu, comesBackForm } from "../properties/sceneShotForm.ts";
import { lateCount } from "./cameraBand.ts";
import { bananaFields, caption, choiceMenu, panelHead, removeCardButton, showInCreateButton, targetMenu } from "./panelFields.ts";
import type { CardKind } from "./scriptCardLook.ts";
import { changeLanes, changeRule, changeRules, changeShot } from "./scriptChanges.ts";
import { appearingWithout, isNpc, labelOf, rowRules, type ScriptPlane, type Spot, talkerOf, words } from "./scriptPlane.ts";

/** The words above the menu that chooses an element. The other cards say "what". */
const CAPTIONS: Readonly<Partial<Record<CardKind, "area" | "enemy" | "character">>> = {
  entered: "area",
  beaten: "enemy",
  talked: "character",
  nextLine: "character",
};

/** Gives the element `to` the place, the turn and the size of `from`. */
function placeOn(to: string, from: string) {
  return (document: ModDocument): ModDocument => withPlaceOf(document, to, from);
}

/** The settings of the camera: which one, and when the view goes back to DK. */
export function cameraPanel(page: ScriptPlane, block: string, shot: SceneShot): HTMLElement[] {
  const document = page.parts.document();
  const talker = talkerOf(page, block);
  const change = (next: SceneShot): void => changeShot(page, block, next);
  const shown: HTMLElement[] = [
    panelHead("camera", words.kinds.camera.menu),
    makeElement("p", talker === undefined ? words.help.camera : words.cameraTalkHelp(talker.label), "muted script-help"),
    caption(words.which),
    cameraMenu(document, shot, "script-select", (camera) => change({ ...shot, camera })),
    caption(words.comesBack),
    comesBackForm(shot, null, change),
  ];
  const late = lateCount(page, block);
  if (late > 0) {
    shown.push(makeElement("p", words.lateCards(late), "script-late"));
  }
  shown.push(
    showInCreateButton(page, document === null ? "" : (cameraOfShot(document, shot)?.id ?? "")),
    caption(words.card),
    removeCardButton(() => {
      page.selected = null;
      changeShot(page, block, null);
      page.parts.status(talker === undefined ? words.cameraRemoved : words.cameraRemovedTalk(talker.label));
    }),
  );
  return shown;
}

/** What the panel shows for one card. */
interface CardFields {
  readonly fields: readonly HTMLElement[];
  readonly help: string;
  /** Whether a menu shows elements that cannot be chosen. A note then says why. */
  readonly greyed?: boolean;
  /**
   * The element that "Show in Create" selects. It is "" while none is chosen, and undefined for a card without element.
   */
  readonly target?: string;
}

/**
 * The panel of an event or of an action. The help of an event is above its fields, and the help of an action is under
 * them.
 */
export function cardPanel(page: ScriptPlane, spot: Spot, card: ScriptEvent | ScriptCard): HTMLElement[] {
  const title = card.kind === "appear" && isNpc(page, card.target) ? words.appearsPermanently : words.kinds[card.kind].menu;
  const { fields, help, greyed = false, target } = cardFields(page, spot, card);
  const helpLine = makeElement("p", help, "muted script-help");
  return [
    panelHead(card.kind, title),
    ...(spot.where === "event" ? [helpLine, ...fields] : [...fields, helpLine]),
    ...(greyed ? [greyedNote()] : []),
    ...(target === undefined ? [] : [showInCreateButton(page, target)]),
    caption(words.card),
    removeCardButton(() => removeCard(page, spot)),
  ];
}

function cardFields(page: ScriptPlane, spot: Spot, card: ScriptEvent | ScriptCard): CardFields {
  switch (card.kind) {
    case "wait":
      return waitFields(page, spot, card.seconds);
    case "replace":
      return replaceFields(page, spot, card);
    case "script":
      return otherScriptFields(page, spot, card.target);
    case "rule":
      return otherRuleFields(page, spot, card.target);
    case "bananas":
      return bananasFields(page, spot, card.count);
    case "appear":
    case "disappear":
    case "break":
    case "nextLine":
      return actionFields(page, spot, card.kind, card.target);
    default:
      return eventFields(page, spot, card.kind, card.target);
  }
}

function greyedNote(): HTMLParagraphElement {
  const note = makeElement("p", "", "muted script-help");
  note.append(icon("info", 13), makeElement("span", words.greyed));
  return note;
}

function setEvent(page: ScriptPlane, spot: Spot, next: ScriptEvent): void {
  if (spot.where !== "event") {
    return;
  }
  if (rowRules(page, spot.block) !== null) {
    changeRule(page, spot.block, spot.rule ?? 0, (old) => ({ ...old, events: withItemAt(old.events, spot.index, next) }));
  } else {
    changeLanes(page, spot.block, (old) => ({ ...old, events: withItemAt(old.events, spot.index, next) }));
  }
}

/** Changes a card. `extra` changes something else of the mod in the same step of the history. */
function setCard(page: ScriptPlane, spot: Spot, next: ScriptCard, extra?: (document: ModDocument) => ModDocument): void {
  if (spot.where !== "card") {
    return;
  }
  if (rowRules(page, spot.block) !== null) {
    changeRule(page, spot.block, spot.lane, (old) => withRuleCards(old, withItemAt(cardsOf(old), spot.index, next)));
  } else {
    changeLanes(page, spot.block, (old) => ({ ...old, rows: withItemAt(old.rows, spot.lane, withItemAt(old.rows[spot.lane] ?? [], spot.index, next)) }), extra);
  }
}

function waitFields(page: ScriptPlane, spot: Spot, seconds: number): CardFields {
  const input = makeElement("input", "", "script-select");
  input.type = "number";
  input.min = "0";
  input.max = String(SCRIPT_WAIT_MAX);
  input.step = "0.5";
  input.value = String(seconds);
  input.addEventListener("change", () => {
    const read = Number(input.value);
    if (input.value !== "" && Number.isFinite(read) && read >= 0 && read <= SCRIPT_WAIT_MAX) {
      setCard(page, spot, { kind: "wait", seconds: Math.round(read * 2) / 2 });
    }
  });
  return { fields: [caption(words.seconds), input], help: words.help.wait };
}

/** "Replaces": what disappears, what appears, and whether the second one takes the place of the first. */
function replaceFields(page: ScriptPlane, spot: Spot, card: Extract<ScriptCard, { kind: "replace" }>): CardFields {
  const appearing = appearingWithout(page, spot);
  const label = makeElement("label", "", "script-check");
  label.title = words.atItsPlaceHelp;
  const box = makeElement("input");
  box.type = "checkbox";
  box.checked = card.place;
  box.addEventListener("change", () => setCard(page, spot, { ...card, place: box.checked }, box.checked ? placeOn(card.to, card.from) : undefined));
  label.append(box, makeElement("span", words.atItsPlace));
  return {
    fields: [
      caption(words.whatDisappears),
      targetMenu(page, SCRIPT_WANTED.disappear, card.from, appearing, (from) => setCard(
        page,
        spot,
        { ...card, from },
        card.place ? placeOn(card.to, from) : undefined,
      )),
      caption(words.whatAppears),
      targetMenu(page, SCRIPT_WANTED.appear, card.to, new Set(), (to) => setCard(page, spot, { ...card, to }, card.place ? placeOn(to, card.from) : undefined)),
      label,
    ],
    help: isNpc(page, card.to) ? `${words.help.replace} ${words.thenStays(labelOf(page, card.to))}` : words.help.replace,
    greyed: [...appearing].some((id) => id !== card.from),
    target: card.to !== "" ? card.to : card.from,
  };
}

/** The event "after another script". */
function otherScriptFields(page: ScriptPlane, spot: Spot, chosen: string): CardFields {
  const others = page.parts.otherScripts(spot.block);
  const menu = choiceMenu(others.length === 0 ? words.nothing : words.choose, others, chosen, (target) => setEvent(page, spot, { kind: "script", target }));
  return { fields: [caption(words.script), menu], help: words.help.script };
}

/** The event "after another rule" of the same script. */
function otherRuleFields(page: ScriptPlane, spot: Spot, chosen: string): CardFields {
  const own = spot.where === "event" ? (spot.rule ?? 0) : -1;
  const names = (rowRules(page, spot.block) ?? []).map((rule, index) => [rule.id, words.ruleName(index + 1)] as const);
  const menu = choiceMenu(
    words.choose,
    names.filter((_, index) => index !== own),
    chosen,
    (target) => setEvent(page, spot, { kind: "rule", target }),
  );
  return { fields: [caption(words.ruleCaption), menu], help: words.help.rule };
}

/** The event "several bananas". */
function bananasFields(page: ScriptPlane, spot: Spot, count: number | undefined): CardFields {
  const fields = bananaFields(page, count, (next) => setEvent(page, spot, { kind: "bananas", target: "", ...(next === undefined ? {} : { count: next }) }));
  return { fields: [caption(words.howMany), ...fields], help: words.help.bananas };
}

/** An action on one element: it appears, disappears, breaks, or an NPC goes to its next line. */
function actionFields(page: ScriptPlane, spot: Spot, kind: ScriptActionKind, chosen: string): CardFields {
  const appearing = kind === "disappear" ? appearingWithout(page, spot) : new Set<string>();
  return {
    fields: [
      caption(words[CAPTIONS[kind] ?? "what"]),
      targetMenu(page, SCRIPT_WANTED[kind], chosen, appearing, (target) => setCard(page, spot, { kind, target })),
    ],
    help: kind === "appear" && isNpc(page, chosen) ? words.permanentHelp : words.help[kind],
    greyed: [...appearing].some((id) => id !== chosen),
    target: chosen,
  };
}

/** An event about one element: taken, entered, beaten, broken, talked to. */
function eventFields(page: ScriptPlane, spot: Spot, kind: ElementEventKind, chosen: string): CardFields {
  const menu = targetMenu(page, SCRIPT_WANTED[kind], chosen, new Set(), (target) => setEvent(page, spot, { kind, target }));
  return { fields: [caption(words[CAPTIONS[kind] ?? "what"]), menu], help: words.help[kind], target: chosen };
}

function removeCard(page: ScriptPlane, spot: Spot): void {
  page.selected = null;
  if (spot.where === "camera") {
    return;
  }
  if (rowRules(page, spot.block) !== null) {
    removeRuleCard(page, spot);
  } else if (spot.where === "event") {
    changeLanes(page, spot.block, (old) => ({ ...old, events: withoutItemAt(old.events, spot.index) }));
  } else {
    changeLanes(page, spot.block, (old) => {
      const cards = withoutItemAt(old.rows[spot.lane] ?? [], spot.index);
      const rows = cards.length === 0 && old.rows.length > 1 ? withoutItemAt(old.rows, spot.lane) : withItemAt(old.rows, spot.lane, cards);
      return { ...old, rows };
    });
  }
  page.parts.status(words.removed);
}

/** Removes an event or a card of a rule. A rule left with nothing in it goes too, but a script always keeps one. */
function removeRuleCard(page: ScriptPlane, spot: Exclude<Spot, { where: "camera" }>): void {
  const index = spot.where === "event" ? (spot.rule ?? 0) : spot.lane;
  const withoutCard = (rule: ScriptRule): ScriptRule =>
    spot.where === "event" ? { ...rule, events: withoutItemAt(rule.events, spot.index) } : withRuleCards(rule, withoutItemAt(cardsOf(rule), spot.index));
  changeRules(page, spot.block, (old) => {
    const next = old.map((rule, at) => (at === index ? withoutCard(rule) : rule));
    const changed = next[index];
    return changed !== undefined && isEmptyRule(changed) && next.length > 1 ? withoutRule(next, index) : next;
  });
}
