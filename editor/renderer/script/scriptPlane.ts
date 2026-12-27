/**
 * What the Script page shows now: the scripts of the mod, the card that is chosen, the menu that is open.
 *
 * Every file of this folder takes this object. Reading the mod goes through the functions below.
 */

import { withoutItemAt } from "../../../core/lists.ts";
import { bakedGroupOf } from "../../viewer/bake/bakedGroups.ts";
import type { SceneShot } from "../../viewer/blocks/cameras/sceneShot.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import type { ScriptTarget, ScriptTargetKind } from "../../viewer/export/scripts/scriptTarget.ts";
import { shotOfScript, talkStarting } from "../../viewer/scripts/sceneOfScript.ts";
import { isScriptBlock, scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import type { ScriptChoice } from "../../viewer/scripts/scriptChoices.ts";
import { cardsOf, shownLanes, withRuleCards } from "../../viewer/scripts/scriptLanes.ts";
import { appearingTargets } from "../../viewer/scripts/scriptTargets.ts";
import type { ScriptCard, ScriptEvent, ScriptLanes, ScriptRule } from "../../viewer/scripts/scriptTypes.ts";
import { text } from "../strings.ts";

export interface ScriptPageParts {
  readonly plane: HTMLElement;
  readonly side: HTMLElement;
  readonly newScriptButton: HTMLButtonElement;
  /** The mod of the session. Null when there is none. */
  readonly document: () => ModDocument | null;
  /** Replaces the mod. It is one step of the history. */
  readonly changeDocument: (next: ModDocument) => void;
  /** What a script can do with an element. Null when it can do nothing. */
  readonly targetOf: (id: string) => ScriptTarget | null;
  /** The elements of these kinds, as pairs of an id and a name, in the order of the menus. */
  readonly copiesOf: (kinds: readonly ScriptTargetKind[]) => readonly ScriptChoice[];
  /** The scripts of the mod except this one, in the same form. */
  readonly otherScripts: (block: string) => readonly ScriptChoice[];
  /** How many bananas the mod has. */
  readonly bananas: () => number;
  /** Adds a script to the mod and gives its id. Null when there is no mod. */
  readonly newScript: () => string | null;
  /** Goes to Create and selects this element. */
  readonly showInCreate: (id: string) => void;
  readonly status: (message: string) => void;
}

/**
 * Where a card is in a script.
 *
 * A script of several rules shows one row for each rule. The row of a rule is then the `rule` of its events, and the
 * `lane` of its cards.
 */
export type Spot =
  | { readonly block: string; readonly where: "camera"; readonly index: 0 }
  | { readonly block: string; readonly where: "event"; readonly index: number; readonly rule?: number }
  | { readonly block: string; readonly where: "card"; readonly lane: number; readonly index: number };

/** Where a "+" adds an event. */
export type AddEventAt = { readonly block: string; readonly where: "event"; readonly rule?: number };
/** Where a "+" adds a card. */
export type AddCardAt = { readonly block: string; readonly where: "card"; readonly lane: number };
export type AddAt = AddEventAt | AddCardAt;

export function sameSpot(a: Spot | null, b: Spot): boolean {
  if (a?.index !== b.index) {
    return false;
  }
  return a.where === "camera" || b.where === "camera" ? a.where === b.where && a.block === b.block : sameAdd(a, b);
}

export function sameAdd(a: AddAt | null, b: AddAt): boolean {
  if (a?.block !== b.block) {
    return false;
  }
  return a.where === "card" ? b.where === "card" && a.lane === b.lane : b.where === "event" && a.rule === b.rule;
}

export const words = text.scriptPage;

export interface ScriptPlane {
  readonly parts: ScriptPageParts;
  selected: Spot | null;
  /** The script that the tab "Scripts" shows. */
  chosenBlock: string | null;
  menu: AddAt | null;
  tab: "properties" | "scripts";
  /** Draws the page again. */
  readonly draw: () => void;
}

export function blocks(page: ScriptPlane): ModPlacement[] {
  return (page.parts.document()?.placements ?? []).filter(isScriptBlock);
}

export function placementOf(page: ScriptPlane, id: string): ModPlacement | undefined {
  return page.parts.document()?.placements.find((placement) => placement.id === id);
}

/** The name of an element. Blocks baked together are one object, which has the name of their group. */
export function labelOf(page: ScriptPlane, id: string): string {
  return bakedGroupOf(page.parts.document()?.placements ?? [], id)?.name ?? placementOf(page, id)?.label ?? id;
}

export function isNpc(page: ScriptPlane, id: string): boolean {
  return id !== "" && ["npc", "giver"].includes(page.parts.targetOf(id)?.kind ?? "");
}

/** The lanes of a script. Null when it shows one row for each rule. */
export function lanesOf(page: ScriptPlane, block: string): ScriptLanes | null {
  const placement = placementOf(page, block);
  return placement === undefined ? null : shownLanes(scriptOf(placement));
}

/** The rules of a script that shows one row for each. Null when it shows lanes. */
export function rowRules(page: ScriptPlane, block: string): readonly ScriptRule[] | null {
  const placement = placementOf(page, block);
  if (placement === undefined) {
    return null;
  }
  const script = scriptOf(placement);
  return shownLanes(script) === null ? script.rules : null;
}

export function shotOf(page: ScriptPlane, block: string): SceneShot | null {
  const document = page.parts.document();
  return document === null ? null : shotOfScript(document, block);
}

/** The character whose conversation starts the script, and shows its camera. Undefined when none does. */
export function talkerOf(page: ScriptPlane, block: string): ModPlacement | undefined {
  const document = page.parts.document();
  const placement = placementOf(page, block);
  return document === null || placement === undefined ? undefined : talkStarting(document, scriptOf(placement));
}

/** The name of a rule: "Rule 2" is the second rule of the script. */
export function ruleName(page: ScriptPlane, block: string, id: string): string {
  const index = rowRules(page, block)?.findIndex((rule) => rule.id === id) ?? -1;
  return index < 0 ? words.choose : words.ruleName(index + 1);
}

export function cardOf(page: ScriptPlane, spot: Spot): ScriptEvent | ScriptCard | undefined {
  if (spot.where === "camera") {
    return undefined;
  }
  const rules = rowRules(page, spot.block);
  if (rules !== null) {
    const rule = rules[spot.where === "event" ? (spot.rule ?? 0) : spot.lane];
    return rule === undefined ? undefined : spot.where === "event" ? rule.events[spot.index] : cardsOf(rule)[spot.index];
  }
  const placement = placementOf(page, spot.block);
  const lanes = placement === undefined ? null : shownLanes(scriptOf(placement));
  if (lanes === null) {
    return undefined;
  }
  return spot.where === "event" ? lanes.events[spot.index] : lanes.rows[spot.lane]?.[spot.index];
}

/** The characters that the scripts make appear. The card at `spot` is not counted, so its own choice stays possible. */
export function appearingWithout(page: ScriptPlane, spot: Spot): Set<string> {
  const placements = blocks(page).map((placement) => {
    if (placement.id !== spot.block || spot.where !== "card") {
      return placement;
    }
    const script = scriptOf(placement);
    const lanes = shownLanes(script);
    if (lanes === null) {
      const rules = script.rules.map((rule, at) => (at === spot.lane ? withRuleCards(rule, withoutItemAt(cardsOf(rule), spot.index)) : rule));
      return { ...placement, script: { ...script, rules } };
    }
    const rows = lanes.rows.map((cards, lane) => (lane === spot.lane ? withoutItemAt(cards, spot.index) : cards));
    return { ...placement, script: { ...scriptOf(placement), form: "lanes" as const, lanes: { ...lanes, rows } } };
  });
  return new Set([...appearingTargets(placements)].filter((id) => isNpc(page, id)));
}
