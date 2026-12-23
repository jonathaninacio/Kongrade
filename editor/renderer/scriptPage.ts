/**
 * The Script environment's window: the mod's Script blocks as lanes of cards
 * on a plane, and a panel at the right.
 *
 * Each Script block is one lane: its name, its colour and its memory ("Effect stays after sublayer reload" / "Effect
 * resets on sublayer reload", the two words in two colours), then its events (all or one of them), an arrow, and its
 * cards played left to right; "Do something else at the same time" adds a lane of cards that starts with the first.
 * Cards come in families, each its colour: an event (blue), a wait (grey), an object (orange), a character (violet),
 * "After" another script (dashed, in the environment's amber). A "+" opens the menu of what can come there.
 *
 * A script may show a Camera of the mod while it plays (red, one card right after what starts it): the band under the
 * cards says how long it is on screen, and which cards play once the view is back on DK ("Not seen"). When an NPC's talk
 * starts the script, that NPC's Dialogue tab shows the same settings (editor/viewer/scriptCamera.ts).
 *
 * The scripts are the mod's own (modDocument.ts): a "steps" script, or a "rules" script of one rule, shows as lanes and
 * becomes a "lanes" script once changed here; a "rules" script of several rules shows one row per rule (its name, its
 * events, its cards; "After" another rule of the script is an event) and stays "rules". Every change is one step of
 * Create's history.
 *
 * NPCs follow the game's pair: an NPC that appears stays permanently, so its card reads
 * "Appears permanently", and an NPC a script makes appear is greyed where something disappears.
 */

import { shownNumber } from "../../core/formats/numbers.ts";
import { SCRIPT_NAME_MAX } from "../viewer/aiScripts.ts";
import { askConfirm } from "../../ui/confirmDialog.ts";
import { icon, type IconName } from "../../ui/icons.ts";
import type { ModDocument, ModPlacement } from "../viewer/modDocument.ts";
import { withoutPlacements, withScript } from "../viewer/modDocument.ts";
import { bakedGroupOf, withPlaceOf } from "../viewer/bakedGroups.ts";
import { SCRIPT_WANTED, type ScriptTarget, type ScriptTargetKind } from "../viewer/scriptExport.ts";
import {
  appearingTargets,
  cardTimes,
  isEmptyRule,
  isScriptBlock,
  newRuleId,
  ruleCards,
  ruleTimes,
  isEventSet,
  SCRIPT_COLORS,
  SCRIPT_EVENT_KINDS,
  SCRIPT_LIST_MAX,
  SCRIPT_WAIT_MAX,
  scriptOf,
  shownLanes,
  startRowOf,
  type Script,
  type ScriptCard,
  type ScriptCardKind,
  type ScriptColor,
  type ScriptEvent,
  type ScriptEventKind,
  type ScriptLanes,
  type ScriptRule,
  withoutRule,
  withRuleCards,
} from "../viewer/scriptBlock.ts";
import { cameraOfShot, newSceneShot, shotOfScript, shownSecondsOfScript, talkStarting, withScriptKeepingCamera, withShotOfScript } from "../viewer/scriptCamera.ts";
import type { SceneShot } from "../viewer/sceneShot.ts";
import { cameraMenu, comesBackForm } from "./sceneShotForm.ts";
import { text } from "./strings.ts";

export interface ScriptPageParts {
  readonly plane: HTMLElement;
  readonly side: HTMLElement;
  readonly newScriptButton: HTMLButtonElement;
  /** The session's mod (null: none yet). */
  readonly document: () => ModDocument | null;
  /** Puts the changed mod in place (one step of Create's history). */
  readonly changeDocument: (next: ModDocument) => void;
  /** What a placement is to the scripts (null: nothing a script can use). */
  readonly targetOf: (id: string) => ScriptTarget | null;
  /** The copies of some kinds, and the other scripts than `block`: ids and names, in the order shown (aiScripts.ts). */
  readonly copiesOf: (kinds: readonly ScriptTargetKind[]) => [string, string][];
  readonly otherScripts: (block: string) => [string, string][];
  /** How many bananas the mod has, for the event that counts them. */
  readonly bananas: () => number;
  /** Adds a Script block to the mod; its id (null: no mod). */
  readonly newScript: () => string | null;
  /** Opens Create with this copy selected. */
  readonly showInCreate: (id: string) => void;
  readonly status: (message: string) => void;
}

export interface ScriptPage {
  /** Shows the mod's scripts again (on the way into Script, after any change of the mod). */
  refresh(): void;
  /** Shows a script's lane with its Camera card chosen (or the script itself when it shows none). */
  showCamera(block: string): void;
}

/** The most lanes of cards a script has (the first and two more at the same time). */
export const SCRIPT_LANES_MAX = 3;

type Family = "event" | "wait" | "object" | "character" | "camera" | "after";
/** What a card can be: an event, a card of a lane, or the script's camera. */
type CardKind = ScriptEventKind | ScriptCardKind | "camera";

const FAMILY: Readonly<Record<CardKind, Family>> = {
  camera: "camera",
  taken: "event",
  bananas: "event",
  entered: "event",
  beaten: "event",
  broken: "event",
  objectBroken: "event",
  talked: "event",
  rule: "after",
  script: "after",
  wait: "wait",
  appear: "object",
  disappear: "object",
  break: "object",
  replace: "object",
  nextLine: "character",
};

const PICTURE: Readonly<Record<CardKind, IconName>> = {
  camera: "camera",
  taken: "banana",
  bananas: "banana",
  entered: "area",
  beaten: "target",
  broken: "cubeBroken",
  objectBroken: "cubeBroken",
  talked: "message",
  rule: "after",
  script: "after",
  wait: "clock",
  appear: "cubePlus",
  disappear: "eyeOff",
  break: "bomb",
  replace: "replace",
  nextLine: "message",
};

/** What the menu over an event's or a card's copies is called ("WHAT" for the others). */
const CAPTIONS: Readonly<Partial<Record<CardKind, "area" | "enemy" | "character">>> = { entered: "area", beaten: "enemy", talked: "character", nextLine: "character" };

/**
 * Where a card is: an event of a script, or a card of one of its lanes. A script shown one row per rule: `rule` is the
 * event's rule, `lane` the card's. "camera": the script's one Camera card, right after what starts it.
 */
type Spot =
  | { readonly block: string; readonly where: "camera"; readonly index: 0 }
  | { readonly block: string; readonly where: "event"; readonly index: number; readonly rule?: number }
  | { readonly block: string; readonly where: "card"; readonly lane: number; readonly index: number };
/** Where a "+" adds. */
type AddAt = { readonly block: string; readonly where: "event"; readonly rule?: number } | { readonly block: string; readonly where: "card"; readonly lane: number };

function element<K extends keyof HTMLElementTagNameMap>(tag: K, content = "", className = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className !== "") {
    node.className = className;
  }
  return node;
}

/** A sentence with one of its words in a class (the memory: "stays" and "resets" in two colours). */
export function markedWord(sentence: string, word: string, className: string): HTMLSpanElement {
  const span = element("span");
  const at = sentence.indexOf(word);
  if (at < 0) {
    span.textContent = sentence;
    return span;
  }
  span.append(sentence.slice(0, at), element("span", word, className), sentence.slice(at + word.length));
  return span;
}

/** The memory of a script in words, its key word coloured. */
export function memoryWords(remembered: boolean): HTMLSpanElement {
  const words = text.script;
  return remembered ? markedWord(words.remembered, words.rememberedWord, "memory-stays") : markedWord(words.everyVisit, words.everyVisitWord, "memory-resets");
}

const sameSpot = (a: Spot | null, b: Spot): boolean =>
  a !== null &&
  a.block === b.block &&
  a.index === b.index &&
  (a.where === "card" && b.where === "card" ? a.lane === b.lane : a.where === "event" && b.where === "event" ? a.rule === b.rule : a.where === "camera" && b.where === "camera");
const sameAdd = (a: AddAt | null, b: AddAt): boolean =>
  a !== null && a.block === b.block && (a.where === "card" && b.where === "card" ? a.lane === b.lane : a.where === "event" && b.where === "event" && a.rule === b.rule);

export function setUpScriptPage(parts: ScriptPageParts): ScriptPage {
  const words = text.scriptPage;
  let selected: Spot | null = null;
  /** The script whose settings the Scripts tab shows. */
  let chosenBlock: string | null = null;
  let menu: AddAt | null = null;
  let tab: "properties" | "scripts" = "properties";

  const blocks = (): ModPlacement[] => (parts.document()?.placements ?? []).filter(isScriptBlock);
  const placementOf = (id: string): ModPlacement | undefined => parts.document()?.placements.find((placement) => placement.id === id);
  /** An element's name; Write blocks baked together are one object, under their group's name. */
  const labelOf = (id: string): string => bakedGroupOf(parts.document()?.placements ?? [], id)?.name ?? placementOf(id)?.label ?? id;
  const isNpc = (id: string): boolean => id !== "" && ["npc", "giver"].includes(parts.targetOf(id)?.kind ?? "");

  /** Changes a script's lanes (a "steps" script becomes "lanes"); `extra` changes the rest of the mod in the same step. */
  const changeLanes = (block: string, change: (lanes: ScriptLanes) => ScriptLanes, extra: (document: ModDocument) => ModDocument = (document) => document): void => {
    const document = parts.document();
    const placement = placementOf(block);
    if (document === null || placement === undefined) {
      return;
    }
    const script = scriptOf(placement);
    const lanes = shownLanes(script);
    if (lanes === null) {
      return;
    }
    parts.changeDocument(extra(withScriptKeepingCamera(document, block, { ...script, form: "lanes", lanes: change(lanes) })));
  };
  const changeScript = (block: string, next: Partial<Script>): void => {
    const document = parts.document();
    const placement = placementOf(block);
    if (document !== null && placement !== undefined) {
      parts.changeDocument(withScript(document, block, { ...scriptOf(placement), ...next }));
    }
  };
  /** A script's rules when it shows one row per rule (null: it shows as lanes). */
  const rowRules = (block: string): readonly ScriptRule[] | null => {
    const placement = placementOf(block);
    if (placement === undefined) {
      return null;
    }
    const script = scriptOf(placement);
    return shownLanes(script) === null ? script.rules : null;
  };
  /** Changes the rules of a script shown one row per rule (it stays "rules"). */
  const changeRules = (block: string, change: (rules: readonly ScriptRule[]) => readonly ScriptRule[]): void => {
    const document = parts.document();
    const placement = placementOf(block);
    if (document !== null && placement !== undefined) {
      const script = scriptOf(placement);
      parts.changeDocument(withScriptKeepingCamera(document, block, { ...script, rules: change(script.rules) }));
    }
  };

  // ---------- the script's camera (held by its NPC's conversation, or by the script: scriptCamera.ts) ----------

  const shotOf = (block: string): SceneShot | null => {
    const document = parts.document();
    return document === null ? null : shotOfScript(document, block);
  };
  /** The NPC whose conversation shows the script's camera (undefined: the script shows it). */
  const talkerOf = (block: string): ModPlacement | undefined => {
    const document = parts.document();
    const placement = placementOf(block);
    return document === null || placement === undefined ? undefined : talkStarting(document, scriptOf(placement));
  };
  const changeShot = (block: string, shot: SceneShot | null): void => {
    const document = parts.document();
    if (document !== null) {
      parts.changeDocument(withShotOfScript(document, block, shot));
    }
  };
  const addCamera = (block: string): void => {
    const document = parts.document();
    if (document === null) {
      return;
    }
    const talker = talkerOf(block);
    selected = { block, where: "camera", index: 0 };
    menu = null;
    tab = "properties";
    changeShot(block, newSceneShot(document));
    parts.status(talker === undefined ? words.cameraAdded : words.cameraAddedTalk(talker.label));
  };
  /** When the view is back on DK, in seconds after the script's start (null: the script shows no camera). */
  const backAt = (block: string): number | null => {
    const document = parts.document();
    return document === null ? null : shownSecondsOfScript(document, block);
  };
  /** The cards of a lane (or of a rule's row) that play once the view is back on DK, by place. */
  const lateCards = (block: string, cards: readonly ScriptCard[], rule?: ScriptRule): boolean[] => {
    const back = backAt(block);
    const placement = placementOf(block);
    if (back === null || placement === undefined) {
      return cards.map(() => false);
    }
    const ruleTime = rule === undefined ? undefined : ruleTimes(scriptOf(placement)).get(rule.id);
    const times = rule === undefined ? cardTimes(cards) : cards.map(() => ruleTime ?? 0);
    return cards.map((card, at) => card.kind !== "wait" && (times[at] ?? 0) >= back);
  };
  const lateCount = (block: string): number => {
    const placement = placementOf(block);
    if (placement === undefined) {
      return 0;
    }
    const lanes = shownLanes(scriptOf(placement));
    const late = lanes === null ? (rowRules(block) ?? []).flatMap((rule) => lateCards(block, ruleCards(rule), rule)) : lanes.rows.flatMap((cards) => lateCards(block, cards));
    return late.filter(Boolean).length;
  };
  const changeRule = (block: string, index: number, change: (rule: ScriptRule) => ScriptRule): void =>
    changeRules(block, (old) => old.map((rule, at) => (at === index ? change(rule) : rule)));
  /** A rule's name on screen: "Rule 2" (its place in the script). */
  const ruleName = (block: string, id: string): string => {
    const index = rowRules(block)?.findIndex((rule) => rule.id === id) ?? -1;
    return index < 0 ? words.choose : words.ruleName(index + 1);
  };
  const replaced = <Item>(list: readonly Item[], index: number, item: Item): Item[] => list.map((old, at) => (at === index ? item : old));
  const without = <Item>(list: readonly Item[], index: number): Item[] => list.filter((_, at) => at !== index);

  const cardOf = (spot: Spot): ScriptEvent | ScriptCard | undefined => {
    if (spot.where === "camera") {
      return undefined;
    }
    const rules = rowRules(spot.block);
    if (rules !== null) {
      const rule = rules[spot.where === "event" ? (spot.rule ?? 0) : spot.lane];
      return rule === undefined ? undefined : spot.where === "event" ? rule.events[spot.index] : ruleCards(rule)[spot.index];
    }
    const placement = placementOf(spot.block);
    const lanes = placement === undefined ? null : shownLanes(scriptOf(placement));
    if (lanes === null) {
      return undefined;
    }
    return spot.where === "event" ? lanes.events[spot.index] : lanes.rows[spot.lane]?.[spot.index];
  };

  /** The NPCs a script makes appear, the card at `spot` left out (its own choice is never greyed). */
  const appearingWithout = (spot: Spot): Set<string> => {
    const placements = blocks().map((placement) => {
      if (placement.id !== spot.block || spot.where !== "card") {
        return placement;
      }
      const script = scriptOf(placement);
      const lanes = shownLanes(script);
      if (lanes === null) {
        const rules = script.rules.map((rule, at) => (at === spot.lane ? withRuleCards(rule, without(ruleCards(rule), spot.index)) : rule));
        return { ...placement, script: { ...script, rules } };
      }
      const rows = lanes.rows.map((cards, lane) => (lane === spot.lane ? without(cards, spot.index) : cards));
      return { ...placement, script: { ...scriptOf(placement), form: "lanes" as const, lanes: { ...lanes, rows } } };
    });
    return new Set([...appearingTargets(placements)].filter(isNpc));
  };

  const cardTitle = (card: ScriptEvent | ScriptCard): string => {
    if (card.kind === "wait") {
      return `${card.seconds} s`;
    }
    if (card.kind === "appear" && isNpc(card.target)) {
      return words.appearsPermanently;
    }
    return words.kinds[card.kind].card;
  };
  const isUnset = (card: ScriptEvent | ScriptCard): boolean =>
    card.kind === "wait" ? false : card.kind === "bananas" ? !isEventSet(card) || parts.bananas() === 0 : card.kind === "replace" ? card.from === "" || card.to === "" : card.target === "";

  /** A click on a card shows it in the panel. */
  const choosesCard = (button: HTMLButtonElement, spot: Spot): void => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      selected = spot;
      chosenBlock = spot.block;
      menu = null;
      tab = "properties";
      render();
    });
  };
  /** The script's Camera card (none when it shows no camera). */
  const cameraCard = (block: string): HTMLButtonElement[] => {
    const shot = shotOf(block);
    const document = parts.document();
    if (shot === null || document === null) {
      return [];
    }
    const spot: Spot = { block, where: "camera", index: 0 };
    const camera = cameraOfShot(document, shot);
    const button = element("button", "", "script-card family-camera");
    button.classList.toggle("unset", camera === undefined);
    button.classList.toggle("selected", sameSpot(selected, spot));
    button.append(icon(PICTURE.camera, 15), element("b", words.kinds.camera.card), element("span", camera?.label ?? words.choose));
    choosesCard(button, spot);
    return [button];
  };
  /**
   * Under the cards of a row: how long the camera is on screen, from its card to the last one it shows, then "Not seen"
   * under those after it. Placed once the row is on the page (`placeBands`).
   */
  const bandOf = (block: string): HTMLDivElement[] => {
    const back = backAt(block);
    if (back === null) {
      return [];
    }
    const band = element("div", "", "script-band");
    const onScreen = element("span", "", "on-screen");
    onScreen.append(icon("camera", 12), element("span", words.onScreen(shownNumber(back))));
    band.append(onScreen, element("span", words.notSeen, "not-seen"));
    return [band];
  };
  const placeBands = (): void => {
    for (const band of parts.plane.querySelectorAll<HTMLElement>(".script-band")) {
      const [onScreen, notSeen] = band.children as unknown as [HTMLElement, HTMLElement];
      const left = band.getBoundingClientRect().left;
      const cards = [...(band.previousElementSibling?.querySelectorAll<HTMLElement>(".script-card") ?? [])];
      const first = cards.findIndex((card) => card.classList.contains("family-camera"));
      const shown = cards.slice(Math.max(0, first)).map((card) => ({ late: card.classList.contains("late"), from: card.getBoundingClientRect().left - left, to: card.getBoundingClientRect().right - left }));
      const seen = shown.filter((card) => !card.late);
      const start = seen[0]?.from ?? 0;
      const end = Math.max(start, ...seen.map((card) => card.to));
      onScreen.style.left = `${start}px`;
      onScreen.style.width = `${end - start}px`;
      // Two lanes at once may have a late card above one that is seen: "Not seen" then starts after the last one seen.
      const late = shown.filter((card) => card.late && card.to > end);
      notSeen.hidden = late.length === 0;
      if (late.length > 0) {
        const from = Math.max(end + 4, Math.min(...late.map((card) => card.from)));
        notSeen.style.left = `${from}px`;
        notSeen.style.width = `${Math.max(...late.map((card) => card.to)) - from}px`;
      }
    }
  };

  const cardButton = (card: ScriptEvent | ScriptCard, spot: Spot, late = false): HTMLButtonElement => {
    const button = element("button", "", `script-card family-${FAMILY[card.kind]}`);
    button.classList.toggle("unset", isUnset(card));
    button.classList.toggle("late", late);
    button.classList.toggle("selected", sameSpot(selected, spot));
    button.append(icon(PICTURE[card.kind], 15), element("b", cardTitle(card)));
    if (card.kind === "replace") {
      button.append(element("span", `${card.from === "" ? words.choose : labelOf(card.from)} → ${card.to === "" ? words.choose : labelOf(card.to)}`));
    } else if (card.kind === "script" && card.target !== "") {
      const line = element("span");
      const square = element("span", "", "script-square small");
      const other = placementOf(card.target);
      square.style.background = SCRIPT_COLORS[other === undefined ? "white" : scriptOf(other).color];
      line.append(square, labelOf(card.target));
      button.append(line);
    } else if (card.kind === "rule") {
      button.append(element("span", card.target === "" ? words.choose : ruleName(spot.block, card.target)));
    } else if (card.kind === "bananas") {
      button.append(element("span", words.bananaCount(card.count, parts.bananas())));
    } else if (card.kind !== "wait") {
      button.append(element("span", card.target === "" ? words.choose : labelOf(card.target)));
    }
    if (card.kind === "appear" && isNpc(card.target)) {
      button.title = words.permanentHelp;
    }
    choosesCard(button, spot);
    return button;
  };

  const plusButton = (at: AddAt, big: boolean): HTMLButtonElement => {
    const button = element("button", "", big ? "script-plus big" : "script-plus");
    button.append(icon("add", 14));
    if (big) {
      button.append(element("span", words.when));
      button.title = words.whenHelp;
    } else {
      button.title = words.add;
    }
    button.classList.toggle("open", sameAdd(menu, at));
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      menu = sameAdd(menu, at) ? null : at;
      render();
    });
    return button;
  };
  const arrow = (): HTMLSpanElement => {
    const span = element("span", "", "script-arrow");
    span.append(icon("chevronRight", 14));
    return span;
  };

  /** The menu of a "+": what can come there. */
  const menuFor = (at: AddAt): HTMLDivElement => {
    const box = element("div", "", "popover script-menu");
    box.addEventListener("click", (event) => event.stopPropagation());
    const heading = (name: string): void => {
      box.append(element("div", name, "script-menu-heading"));
    };
    const item = (kind: CardKind, add: () => void): void => {
      const line = element("button", "", `menu-item family-${FAMILY[kind]}`);
      line.append(icon(PICTURE[kind], 14), element("span", words.kinds[kind].menu));
      line.addEventListener("click", add);
      box.append(line);
    };
    if (at.where === "event") {
      heading(words.menuWhen);
      const addEvent = (kind: ScriptEventKind): void => {
        const rules = rowRules(at.block);
        if (rules !== null) {
          const index = at.rule ?? 0;
          const rule = rules[index];
          if (rule === undefined || rule.events.length >= SCRIPT_LIST_MAX) {
            return;
          }
          selected = { block: at.block, where: "event", rule: index, index: rule.events.length };
          menu = null;
          tab = "properties";
          changeRule(at.block, index, (old) => ({ ...old, events: [...old.events, { kind, target: "" }] }));
          parts.status(words.added(words.kinds[kind].card));
          return;
        }
        const placement = placementOf(at.block);
        const lanes = placement === undefined ? null : shownLanes(scriptOf(placement));
        if (lanes === null || lanes.events.length >= SCRIPT_LIST_MAX) {
          return;
        }
        selected = { block: at.block, where: "event", index: lanes.events.length };
        menu = null;
        tab = "properties";
        changeLanes(at.block, (old) => ({ ...old, events: [...old.events, { kind, target: "" }] }));
        parts.status(words.added(words.kinds[kind].card));
      };
      for (const kind of SCRIPT_EVENT_KINDS.filter((each) => each !== "script" && each !== "rule")) {
        item(kind, () => addEvent(kind));
      }
      if (blocks().length > 1) {
        item("script", () => addEvent("script"));
      }
      if ((rowRules(at.block)?.length ?? 0) > 1) {
        item("rule", () => addEvent("rule"));
      }
      return box;
    }
    const lane = at.lane;
    const rules = rowRules(at.block);
    if (rules !== null) {
      // A rule's row: a wait (one, before its actions) and actions; no "Replaces" and no second lane.
      const addRuleCard = (card: ScriptCard): void => {
        const rule = rowRules(at.block)?.[lane];
        if (rule === undefined || rule.then.length >= SCRIPT_LIST_MAX) {
          return;
        }
        const next = withRuleCards(rule, [...ruleCards(rule), card]);
        selected = { block: at.block, where: "card", lane, index: card.kind === "wait" ? 0 : ruleCards(next).length - 1 };
        menu = null;
        tab = "properties";
        changeRule(at.block, lane, () => next);
        parts.status(card.kind === "wait" ? words.waitAdded : words.added(words.kinds[card.kind].card));
      };
      // The camera comes at the script's start: in the row of the rule that starts it.
      const placement = placementOf(at.block);
      const withCamera = shotOf(at.block) === null && placement !== undefined && startRowOf(scriptOf(placement)) === rules[lane]?.id;
      if (rules[lane]?.wait === 0 || withCamera) {
        heading(words.menuThen);
      }
      if (rules[lane]?.wait === 0) {
        item("wait", () => addRuleCard({ kind: "wait", seconds: 1 }));
      }
      if (withCamera) {
        item("camera", () => addCamera(at.block));
      }
      heading(words.menuObject);
      for (const kind of ["appear", "disappear", "break"] as const) {
        item(kind, () => addRuleCard({ kind, target: "" }));
      }
      heading(words.menuCharacter);
      item("nextLine", () => addRuleCard({ kind: "nextLine", target: "" }));
      return box;
    }
    const addCard = (card: ScriptCard): void => {
      const placement = placementOf(at.block);
      const lanes = placement === undefined ? null : shownLanes(scriptOf(placement));
      const cards = lanes?.rows[lane];
      if (lanes === null || cards === undefined || cards.length >= SCRIPT_LIST_MAX) {
        return;
      }
      selected = { block: at.block, where: "card", lane, index: cards.length };
      menu = null;
      tab = "properties";
      changeLanes(at.block, (old) => ({ ...old, rows: replaced(old.rows, lane, [...cards, card]) }));
      parts.status(card.kind === "wait" ? words.waitAdded : words.added(words.kinds[card.kind].card));
    };
    heading(words.menuThen);
    item("wait", () => addCard({ kind: "wait", seconds: 1 }));
    if (shotOf(at.block) === null) {
      item("camera", () => addCamera(at.block));
    }
    heading(words.menuObject);
    for (const kind of ["appear", "disappear", "break"] as const) {
      item(kind, () => addCard({ kind, target: "" }));
    }
    item("replace", () => addCard({ kind: "replace", from: "", to: "", place: true }));
    heading(words.menuCharacter);
    item("nextLine", () => addCard({ kind: "nextLine", target: "" }));
    const placement = placementOf(at.block);
    const lanes = placement === undefined ? null : shownLanes(scriptOf(placement));
    if (lanes !== null && lanes.rows.length < SCRIPT_LANES_MAX) {
      heading(words.menuAlso);
      const line = element("button", "", "menu-item");
      line.title = words.alsoHelp;
      line.append(icon("split", 14), element("span", words.alsoItem));
      line.addEventListener("click", () => {
        menu = null;
        selected = null;
        changeLanes(at.block, (old) => ({ ...old, rows: [...old.rows, []] }));
        parts.status(words.alsoAdded);
      });
      box.append(line);
    }
    return box;
  };

  /** The events of a lane or a rule: all or one of them, in a frame, then its "+". */
  const eventsFrame = (block: string, when: "all" | "any", events: readonly ScriptEvent[], toggle: () => void, rule?: number): HTMLDivElement => {
    const group = element("div", "", "script-events");
    const whenButton = element("button", when === "all" ? words.all : words.any, "script-when");
    whenButton.title = when === "all" ? words.allHelp : words.anyHelp;
    whenButton.addEventListener("click", (event) => {
      event.stopPropagation();
      toggle();
    });
    group.append(whenButton);
    events.forEach((event, index) => group.append(cardButton(event, rule === undefined ? { block, where: "event", index } : { block, where: "event", rule, index })));
    group.append(plusButton(rule === undefined ? { block, where: "event" } : { block, where: "event", rule }, false));
    return group;
  };

  /** A script of several rules: one row per rule (its name, its events, its cards), then "Add a rule". */
  const ruleRows = (block: string, rules: readonly ScriptRule[]): HTMLElement[] => {
    const placement = placementOf(block);
    const start = placement === undefined ? undefined : startRowOf(scriptOf(placement));
    const shown: HTMLElement[] = rules.flatMap((rule, index) => {
      const row = element("div", "", "script-row script-rule");
      row.append(element("span", words.ruleName(index + 1), "script-rule-name"));
      if (rule.events.length === 0) {
        row.append(plusButton({ block, where: "event", rule: index }, true));
      } else {
        row.append(eventsFrame(block, rule.when, rule.events, () => changeRule(block, index, (old) => ({ ...old, when: old.when === "all" ? "any" : "all" })), index));
      }
      const cards = ruleCards(rule);
      if (rule.events.length > 0 || cards.length > 0) {
        row.append(arrow());
        for (const camera of rule.id === start ? cameraCard(block) : []) {
          row.append(camera, arrow());
        }
        const late = lateCards(block, cards, rule);
        cards.forEach((card, at) => row.append(cardButton(card, { block, where: "card", lane: index, index: at }, late[at]), arrow()));
        row.append(plusButton({ block, where: "card", lane: index }, false));
        return [row, ...(rule.id === start ? bandOf(block) : [])];
      }
      return [row];
    });
    const add = element("button", "", "script-add-rule");
    add.append(icon("add", 14), element("span", words.addRule));
    add.title = words.addRuleHelp;
    add.disabled = rules.length >= SCRIPT_LIST_MAX;
    add.addEventListener("click", (event) => {
      event.stopPropagation();
      // A rule still empty is the one to fill first.
      const empty = rules.findIndex(isEmptyRule);
      chosenBlock = block;
      selected = null;
      tab = "properties";
      menu = { block, where: "event", rule: empty >= 0 ? empty : rules.length };
      if (empty >= 0) {
        render();
        return;
      }
      const placement = placementOf(block);
      if (placement !== undefined) {
        changeRules(block, (old) => [...old, { id: newRuleId(scriptOf(placement)), when: "all", events: [], wait: 0, then: [] }]);
      }
      parts.status(words.ruleAdded);
    });
    shown.push(add);
    return shown;
  };

  /** A script's lane on the plane. */
  const laneOf = (placement: ModPlacement): HTMLDivElement => {
    const script = scriptOf(placement);
    const lane = element("div", "", "script-lane");
    lane.classList.toggle("current", chosenBlock === placement.id);
    const title = element("button", "", "script-lane-title");
    const square = element("span", "", "script-square");
    square.style.background = SCRIPT_COLORS[script.color];
    const memory = memoryWords(script.remembered);
    memory.classList.add("script-lane-memory");
    title.append(square, element("span", placement.label, "script-lane-name"), element("span", "·", "muted"), memory);
    title.addEventListener("click", (event) => {
      event.stopPropagation();
      chosenBlock = placement.id;
      selected = null;
      menu = null;
      tab = "scripts";
      render();
    });
    lane.append(title);
    const lanes = shownLanes(script);
    if (lanes === null) {
      lane.append(...ruleRows(placement.id, script.rules));
      return lane;
    }
    const row = element("div", "", "script-row");
    lane.append(row);
    if (lanes.events.length === 0) {
      row.append(plusButton({ block: placement.id, where: "event" }, true));
      return lane;
    }
    const group = eventsFrame(placement.id, lanes.when, lanes.events, () => changeLanes(placement.id, (old) => ({ ...old, when: old.when === "all" ? "any" : "all" })));
    row.append(group, arrow());
    for (const camera of cameraCard(placement.id)) {
      row.append(camera, arrow());
    }
    const fork = element("div", "", lanes.rows.length > 1 ? "script-fork" : "script-lanes");
    lanes.rows.forEach((cards, laneIndex) => {
      const line = element("div", "", "script-row");
      const late = lateCards(placement.id, cards);
      cards.forEach((card, index) => {
        line.append(cardButton(card, { block: placement.id, where: "card", lane: laneIndex, index }, late[index]), arrow());
      });
      line.append(plusButton({ block: placement.id, where: "card", lane: laneIndex }, false));
      fork.append(line);
    });
    row.append(fork);
    lane.append(...bandOf(placement.id));
    return lane;
  };

  // ---------- the panel ----------

  const caption = (name: string): HTMLParagraphElement => element("p", name, "script-caption");
  const option = (value: string, name: string, disabled = false): HTMLOptionElement => {
    const made = element("option", name);
    made.value = value;
    made.disabled = disabled;
    return made;
  };
  /** A menu of the copies of some kinds (`greyed`: shown, not to choose, with why). */
  const targetMenu = (kinds: readonly ScriptTargetKind[], chosen: string, greyed: ReadonlySet<string>, choose: (id: string) => void): HTMLSelectElement => {
    const menuElement = element("select", "", "script-select");
    const found = parts.copiesOf(kinds);
    menuElement.append(option("", found.length === 0 ? words.nothing : words.choose));
    for (const [id, name] of found) {
      const no = greyed.has(id) && id !== chosen;
      menuElement.append(option(id, no ? `${name} — ${words.appearsByScript}` : name, no));
    }
    menuElement.value = found.some(([id]) => id === chosen) ? chosen : "";
    menuElement.addEventListener("change", () => choose(menuElement.value));
    return menuElement;
  };
  /** "Several bananas": all of them, or how many (a number no greater than the mod's bananas). */
  const bananaFields = (count: number | undefined, set: (count: number | undefined) => void): HTMLElement[] => {
    const total = parts.bananas();
    const choice = element("nav", "", "choices script-choice");
    choice.setAttribute("aria-label", words.howMany);
    for (const [name, chosen, next] of [
      [words.allBananas, count === undefined, undefined],
      [words.thisMany, count !== undefined, Math.max(1, total)],
    ] as const) {
      const button = element("button", name);
      button.type = "button";
      button.setAttribute("aria-pressed", String(chosen));
      button.addEventListener("click", () => {
        if (!chosen) {
          set(next);
        }
      });
      choice.append(button);
    }
    if (count === undefined) {
      return [choice, element("p", words.everyBanana(total), "muted script-help")];
    }
    const line = element("p", "", "scene-seconds");
    const input = element("input");
    input.type = "number";
    input.min = "1";
    input.max = String(Math.max(1, total));
    input.step = "1";
    input.value = String(Math.min(count, Math.max(1, total)));
    input.setAttribute("aria-label", words.howMany);
    input.addEventListener("change", () => set(Math.min(Math.max(1, total), Math.max(1, Math.round(Number(input.value) || 1)))));
    line.append(input, element("span", words.ofBananas(total)));
    return [choice, line];
  };
  const showInCreateButton = (id: string): HTMLButtonElement => {
    const button = element("button", "", "script-wide-button");
    button.append(icon("modifier", 14), element("span", words.showInCreate));
    button.disabled = id === "";
    button.addEventListener("click", () => parts.showInCreate(id));
    return button;
  };

  /** The place, turn and size of `from` given to `to` (a "Replaces" card at its place). */
  const placeOn = (to: string, from: string) => (document: ModDocument): ModDocument => withPlaceOf(document, to, from);

  const panelHead = (kind: CardKind, name: string): HTMLElement => {
    const head = element("div", "", "script-panel-head");
    const mini = element("span", "", `script-card mini family-${FAMILY[kind]}`);
    mini.append(icon(PICTURE[kind], 12));
    head.append(mini, element("span", name));
    return head;
  };
  const removeCardButton = (remove: () => void): HTMLButtonElement => {
    const button = element("button", "", "script-wide-button");
    button.append(icon("trash", 14), element("span", words.remove));
    button.addEventListener("click", remove);
    return button;
  };

  /** The Camera card's settings: which Camera, and when the view comes back. */
  const cameraPanel = (block: string, shot: SceneShot): HTMLElement[] => {
    const document = parts.document();
    const talker = talkerOf(block);
    const change = (next: SceneShot): void => changeShot(block, next);
    const shown: HTMLElement[] = [
      panelHead("camera", words.kinds.camera.menu),
      element("p", talker === undefined ? words.help.camera : words.cameraTalkHelp(talker.label), "muted script-help"),
      caption(words.which),
      cameraMenu(document, shot, "script-select", (camera) => change({ ...shot, camera })),
      caption(words.comesBack),
      comesBackForm(shot, null, change),
    ];
    const late = lateCount(block);
    if (late > 0) {
      shown.push(element("p", words.lateCards(late), "script-late"));
    }
    shown.push(
      showInCreateButton(document === null ? "" : (cameraOfShot(document, shot)?.id ?? "")),
      caption(words.card),
      removeCardButton(() => {
        selected = null;
        changeShot(block, null);
        parts.status(talker === undefined ? words.cameraRemoved : words.cameraRemovedTalk(talker.label));
      }),
    );
    return shown;
  };

  const cardPanel = (spot: Spot, card: ScriptEvent | ScriptCard): HTMLElement[] => {
    const shown: HTMLElement[] = [panelHead(card.kind, card.kind === "appear" && isNpc(card.target) ? words.appearsPermanently : words.kinds[card.kind].menu)];
    const inRows = rowRules(spot.block) !== null;
    const setEvent = (next: ScriptEvent): void => {
      if (spot.where === "event" && inRows) {
        changeRule(spot.block, spot.rule ?? 0, (old) => ({ ...old, events: replaced(old.events, spot.index, next) }));
      } else if (spot.where === "event") {
        changeLanes(spot.block, (old) => ({ ...old, events: replaced(old.events, spot.index, next) }));
      }
    };
    const setCard = (next: ScriptCard, extra?: (document: ModDocument) => ModDocument): void => {
      if (spot.where === "card" && inRows) {
        changeRule(spot.block, spot.lane, (old) => withRuleCards(old, replaced(ruleCards(old), spot.index, next)));
      } else if (spot.where === "card") {
        changeLanes(spot.block, (old) => ({ ...old, rows: replaced(old.rows, spot.lane, replaced(old.rows[spot.lane] ?? [], spot.index, next)) }), extra);
      }
    };
    let help = words.help[card.kind];
    let greyed = false;
    let target = "";
    // An event says what starts the script, then what to choose; a card's words come after its choices.
    const isEvent = spot.where === "event";
    if (isEvent) {
      shown.push(element("p", help, "muted script-help"));
    }
    if (card.kind === "wait") {
      shown.push(caption(words.seconds));
      const input = element("input", "", "script-select");
      input.type = "number";
      input.min = "0";
      input.max = String(SCRIPT_WAIT_MAX);
      input.step = "0.5";
      input.value = String(card.seconds);
      input.addEventListener("change", () => {
        const read = Number(input.value);
        if (input.value !== "" && Number.isFinite(read) && read >= 0 && read <= SCRIPT_WAIT_MAX) {
          setCard({ kind: "wait", seconds: Math.round(read * 2) / 2 });
        }
      });
      shown.push(input);
    } else if (card.kind === "replace") {
      const appearing = appearingWithout(spot);
      greyed = [...appearing].some((id) => id !== card.from);
      shown.push(caption(words.whatDisappears));
      shown.push(targetMenu(SCRIPT_WANTED.disappear, card.from, appearing, (from) => setCard({ ...card, from }, card.place ? placeOn(card.to, from) : undefined)));
      shown.push(caption(words.whatAppears));
      shown.push(targetMenu(SCRIPT_WANTED.appear, card.to, new Set(), (to) => setCard({ ...card, to }, card.place ? placeOn(to, card.from) : undefined)));
      const label = element("label", "", "script-check");
      label.title = words.atItsPlaceHelp;
      const box = element("input");
      box.type = "checkbox";
      box.checked = card.place;
      box.addEventListener("change", () => setCard({ ...card, place: box.checked }, box.checked ? placeOn(card.to, card.from) : undefined));
      label.append(box, element("span", words.atItsPlace));
      shown.push(label);
      if (isNpc(card.to)) {
        help = `${help} ${words.thenStays(labelOf(card.to))}`;
      }
      target = card.to !== "" ? card.to : card.from;
    } else if (card.kind === "script") {
      shown.push(caption(words.script));
      const menuElement = element("select", "", "script-select");
      const others = parts.otherScripts(spot.block);
      menuElement.append(option("", others.length === 0 ? words.nothing : words.choose), ...others.map(([id, name]) => option(id, name)));
      menuElement.value = others.some(([id]) => id === card.target) ? card.target : "";
      menuElement.addEventListener("change", () => setEvent({ kind: "script", target: menuElement.value }));
      shown.push(menuElement);
    } else if (card.kind === "rule") {
      shown.push(caption(words.ruleCaption));
      const menuElement = element("select", "", "script-select");
      const rules = rowRules(spot.block) ?? [];
      const own = spot.where === "event" ? rules[spot.rule ?? 0]?.id : undefined;
      const others = rules.map((rule, index) => ({ rule, index })).filter(({ rule }) => rule.id !== own);
      menuElement.append(option("", words.choose));
      for (const { rule, index } of others) {
        menuElement.append(option(rule.id, words.ruleName(index + 1)));
      }
      menuElement.value = others.some(({ rule }) => rule.id === card.target) ? card.target : "";
      menuElement.addEventListener("change", () => setEvent({ kind: "rule", target: menuElement.value }));
      shown.push(menuElement);
    } else if (card.kind === "bananas") {
      shown.push(caption(words.howMany), ...bananaFields(card.count, (count) => setEvent({ kind: "bananas", target: "", ...(count === undefined ? {} : { count }) })));
    } else {
      const appearing = card.kind === "disappear" ? appearingWithout(spot) : new Set<string>();
      greyed = [...appearing].some((id) => id !== card.target);
      shown.push(caption(words[CAPTIONS[card.kind] ?? "what"]));
      shown.push(
        targetMenu(SCRIPT_WANTED[card.kind], card.target, appearing, (chosen) => {
          if (card.kind === "appear" || card.kind === "disappear" || card.kind === "break" || card.kind === "nextLine") {
            setCard({ kind: card.kind, target: chosen });
          } else {
            setEvent({ kind: card.kind, target: chosen });
          }
        }),
      );
      if (card.kind === "appear" && isNpc(card.target)) {
        help = words.permanentHelp;
      }
      target = card.target;
    }
    if (!isEvent) {
      shown.push(element("p", help, "muted script-help"));
    }
    if (greyed) {
      const note = element("p", "", "muted script-help");
      note.append(icon("info", 13), element("span", words.greyed));
      shown.push(note);
    }
    if (card.kind !== "wait" && card.kind !== "script" && card.kind !== "rule" && card.kind !== "bananas") {
      shown.push(showInCreateButton(target));
    }
    const remove = (): void => {
      selected = null;
      if (spot.where === "camera") {
        return;
      }
      if (inRows) {
        // A rule left with nothing in it goes (the script keeps one).
        const index = spot.where === "event" ? (spot.rule ?? 0) : spot.lane;
        changeRules(spot.block, (old) => {
          const next = old.map((rule, at) =>
            at !== index ? rule : spot.where === "event" ? { ...rule, events: without(rule.events, spot.index) } : withRuleCards(rule, without(ruleCards(rule), spot.index)),
          );
          const changed = next[index];
          return changed !== undefined && isEmptyRule(changed) && next.length > 1 ? withoutRule(next, index) : next;
        });
      } else if (spot.where === "event") {
        changeLanes(spot.block, (old) => ({ ...old, events: without(old.events, spot.index) }));
      } else {
        changeLanes(spot.block, (old) => {
          const cards = without(old.rows[spot.lane] ?? [], spot.index);
          const rows = cards.length === 0 && old.rows.length > 1 ? without(old.rows, spot.lane) : replaced(old.rows, spot.lane, cards);
          return { ...old, rows };
        });
      }
      parts.status(words.removed);
    };
    shown.push(caption(words.card), removeCardButton(remove));
    return shown;
  };

  const scriptPanel = (placement: ModPlacement): HTMLElement[] => {
    const script = scriptOf(placement);
    const shown: HTMLElement[] = [caption(words.name)];
    const name = element("input", "", "script-select");
    name.value = placement.label;
    name.maxLength = SCRIPT_NAME_MAX;
    name.addEventListener("change", () => {
      const document = parts.document();
      const typed = name.value.trim();
      if (document !== null && typed !== "" && typed !== placement.label) {
        parts.changeDocument({ ...document, placements: document.placements.map((each) => (each.id === placement.id ? { ...each, label: typed } : each)) });
      }
    });
    shown.push(name, caption(words.memory));
    const memory = element("div", "", "script-memory-choices");
    for (const remembered of [true, false]) {
      const button = element("button", "", "script-memory-choice");
      button.append(memoryWords(remembered));
      button.title = remembered ? text.script.rememberedHelp : text.script.everyVisitHelp;
      button.setAttribute("aria-pressed", String(script.remembered === remembered));
      button.addEventListener("click", () => {
        if (script.remembered !== remembered) {
          changeScript(placement.id, { remembered });
        }
      });
      memory.append(button);
    }
    shown.push(memory, caption(words.colour));
    const colours = element("div", "", "script-colours");
    for (const [colourName, colour] of Object.entries(SCRIPT_COLORS) as [ScriptColor, string][]) {
      const swatch = element("button", "", "script-colour");
      swatch.style.background = colour;
      swatch.title = colourName;
      swatch.setAttribute("aria-pressed", String(colourName === script.color));
      swatch.addEventListener("click", () => changeScript(placement.id, { color: colourName }));
      colours.append(swatch);
    }
    shown.push(colours, showInCreateButton(placement.id));
    const remove = element("button", "", "script-wide-button");
    remove.append(icon("trash", 14), element("span", words.removeScript));
    remove.addEventListener("click", () => {
      askConfirm({ title: words.removeScriptTitle, message: words.removeScriptMessage(placement.label), confirm: words.remove, cancel: text.cancel, danger: true }, (yes) => {
        const document = parts.document();
        if (yes && document !== null) {
          chosenBlock = null;
          selected = null;
          parts.changeDocument(withoutPlacements(document, [placement.id]));
        }
      });
    });
    shown.push(remove);
    return shown;
  };

  const legend = (): HTMLElement[] => {
    const shown: HTMLElement[] = [element("p", words.pick, "muted"), caption(words.colours)];
    for (const [family, name] of [
      ["event", words.familyEvent],
      ["wait", words.familyWait],
      ["object", words.familyObject],
      ["character", words.familyCharacter],
      ["camera", words.familyCamera],
    ] as const) {
      const line = element("p", "", "script-legend");
      line.append(element("span", "", `script-square family-${family}`), element("span", name));
      shown.push(line);
    }
    return shown;
  };

  const renderSide = (): void => {
    const tabs = element("nav", "", "segmented script-tabs");
    for (const [value, name] of [
      ["properties", words.properties],
      ["scripts", words.scripts],
    ] as const) {
      const button = element("button", name);
      button.classList.toggle("selected", tab === value);
      button.addEventListener("click", () => {
        tab = value;
        renderSide();
      });
      tabs.append(button);
    }
    const body: HTMLElement[] = [];
    if (tab === "properties") {
      const card = selected === null ? undefined : cardOf(selected);
      const shot = selected?.where === "camera" ? shotOf(selected.block) : null;
      body.push(...(selected !== null && shot !== null ? cameraPanel(selected.block, shot) : selected !== null && card !== undefined ? cardPanel(selected, card) : legend()));
    } else {
      const placement = chosenBlock === null ? undefined : placementOf(chosenBlock);
      if (placement !== undefined) {
        body.push(...scriptPanel(placement));
      } else {
        body.push(element("p", words.scriptList, "muted"));
      }
    }
    parts.side.replaceChildren(tabs, ...body);
  };

  const render = (): void => {
    const document = parts.document();
    parts.newScriptButton.disabled = document === null;
    const shownBlocks = blocks();
    if (selected !== null && (selected.where === "camera" ? shotOf(selected.block) === null : cardOf(selected) === undefined)) {
      selected = null;
    }
    if (chosenBlock !== null && placementOf(chosenBlock) === undefined) {
      chosenBlock = null;
    }
    if (menu !== null && placementOf(menu.block) === undefined) {
      menu = null;
    }
    const content: HTMLElement[] = [];
    if (document === null) {
      content.push(element("p", words.noMod, "muted script-empty"));
    } else if (shownBlocks.length === 0) {
      content.push(element("p", words.empty, "muted script-empty"));
    }
    content.push(...shownBlocks.map(laneOf));
    const scroll = { left: parts.plane.scrollLeft, top: parts.plane.scrollTop };
    parts.plane.replaceChildren(...content);
    placeBands();
    if (menu !== null) {
      const open = parts.plane.querySelector<HTMLElement>(".script-plus.open");
      if (open !== null) {
        const box = menuFor(menu);
        parts.plane.append(box);
        const plane = parts.plane.getBoundingClientRect();
        const anchor = open.getBoundingClientRect();
        const left = Math.min(anchor.left - plane.left + scroll.left, parts.plane.scrollWidth - box.offsetWidth - 8);
        box.style.left = `${Math.max(4, left)}px`;
        box.style.top = `${anchor.bottom - plane.top + scroll.top + 4}px`;
      }
    }
    parts.plane.scrollLeft = scroll.left;
    parts.plane.scrollTop = scroll.top;
    renderSide();
  };

  // A click beside the cards lets the card and the menu go; a drag on the plane scrolls it.
  let dragged = false;
  parts.plane.addEventListener("click", () => {
    // The click that ends a drag is not a click beside the cards.
    if (dragged) {
      dragged = false;
      return;
    }
    if (menu !== null || selected !== null) {
      menu = null;
      selected = null;
      render();
    }
  });
  let drag: { x: number; y: number; left: number; top: number; moved: boolean } | null = null;
  parts.plane.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest("button, select, input, .script-menu") !== null)) {
      return;
    }
    dragged = false;
    drag = { x: event.clientX, y: event.clientY, left: parts.plane.scrollLeft, top: parts.plane.scrollTop, moved: false };
  });
  window.addEventListener("pointermove", (event) => {
    if (drag === null) {
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) {
      return;
    }
    drag.moved = true;
    parts.plane.classList.add("dragging");
    parts.plane.scrollLeft = drag.left - dx;
    parts.plane.scrollTop = drag.top - dy;
  });
  window.addEventListener("pointerup", () => {
    dragged = drag?.moved === true;
    drag = null;
    parts.plane.classList.remove("dragging");
  });

  parts.newScriptButton.replaceChildren(icon("add", 16), element("span", words.newScript));
  parts.newScriptButton.title = words.newScriptHelp;
  parts.newScriptButton.addEventListener("click", () => {
    const id = parts.newScript();
    if (id === null) {
      return;
    }
    chosenBlock = id;
    selected = null;
    menu = { block: id, where: "event" };
    tab = "properties";
    render();
    parts.plane.scrollTop = parts.plane.scrollHeight;
    render();
    parts.status(words.created);
  });

  return {
    refresh: render,
    showCamera: (block) => {
      chosenBlock = block;
      selected = shotOf(block) === null ? null : { block, where: "camera", index: 0 };
      menu = null;
      tab = selected === null ? "scripts" : "properties";
      render();
      parts.plane.querySelector(".script-lane.current")?.scrollIntoView({ block: "nearest" });
    },
  };
}
