/**
 * The band under the cards of a script. It says how long the camera is on screen.
 *
 * Its second part, "Not seen", is under the cards that play after the view went back to DK.
 */

import { shownNumber } from "../../../core/formats/numbers.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { shownSecondsOfScript } from "../../viewer/scripts/sceneOfScript.ts";
import { scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { cardsOf, shownLanes } from "../../viewer/scripts/scriptLanes.ts";
import { cardTimes, ruleTimes } from "../../viewer/scripts/scriptTimes.ts";
import type { ScriptCard, ScriptRule } from "../../viewer/scripts/scriptTypes.ts";
import { placementOf, rowRules, type ScriptPlane, words } from "./scriptPlane.ts";

/** The space between the two parts of the band, in pixels. */
const PART_GAP = 4;
const ICON_SIZE = 12;

/** When the view goes back to DK, in seconds after the start of the script. Null when the script shows no camera. */
function backAt(page: ScriptPlane, block: string): number | null {
  const document = page.parts.document();
  return document === null ? null : shownSecondsOfScript(document, block);
}

/** For each card, whether it plays after the view went back to DK. `rule` is given for the cards of a rule. */
export function lateCards(page: ScriptPlane, block: string, cards: readonly ScriptCard[], rule?: ScriptRule): boolean[] {
  const back = backAt(page, block);
  const placement = placementOf(page, block);
  if (back === null || placement === undefined) {
    return cards.map(() => false);
  }
  const ruleTime = rule === undefined ? 0 : (ruleTimes(scriptOf(placement)).get(rule.id) ?? 0);
  const times = rule === undefined ? cardTimes(cards) : cards.map(() => ruleTime);
  return cards.map(({ kind }, index) => kind !== "wait" && (times[index] ?? 0) >= back);
}

/** How many cards of a script play after the view went back to DK. */
export function lateCount(page: ScriptPlane, block: string): number {
  const placement = placementOf(page, block);
  if (placement === undefined) {
    return 0;
  }
  const lanes = shownLanes(scriptOf(placement));
  const late =
    lanes === null
      ? (rowRules(page, block) ?? []).flatMap((rule) => lateCards(page, block, cardsOf(rule), rule))
      : lanes.rows.flatMap((cards) => lateCards(page, block, cards));
  return late.filter(Boolean).length;
}

/** The band of a script. Empty when the script shows no camera. `placeBands` places it once the page shows it. */
export function bandOf(page: ScriptPlane, block: string): HTMLElement[] {
  const back = backAt(page, block);
  if (back === null) {
    return [];
  }
  const onScreen = makeElement("span", "", "on-screen");
  onScreen.append(icon("camera", ICON_SIZE), makeElement("span", words.onScreen(shownNumber(back))));
  const band = makeElement("div", "", "script-band");
  band.append(onScreen, makeElement("span", words.notSeen, "not-seen"));
  return [band];
}

/** Puts the parts of each band under their cards. */
export function placeBands(page: ScriptPlane): void {
  for (const band of page.parts.plane.querySelectorAll<HTMLElement>(".script-band")) {
    placeBand(band);
  }
}

/** Where a card is, in pixels from the left of its band. */
interface CardPlace {
  readonly isLate: boolean;
  readonly from: number;
  readonly to: number;
}

function placeBand(band: HTMLElement): void {
  const onScreen = band.querySelector<HTMLElement>(".on-screen");
  const notSeen = band.querySelector<HTMLElement>(".not-seen");
  if (onScreen === null || notSeen === null) {
    return;
  }
  const places = placesFromCamera(band);
  const seen = places.filter(({ isLate }) => !isLate);
  const start = seen[0]?.from ?? 0;
  const end = Math.max(start, ...seen.map(({ to }) => to));
  placePart(onScreen, start, end);
  // With two lanes, a late card can be above a card that is seen. "Not seen" starts after the last card that is seen.
  const late = places.filter(({ isLate, to }) => isLate && to > end);
  notSeen.hidden = late.length === 0;
  if (late.length > 0) {
    placePart(notSeen, Math.max(end + PART_GAP, Math.min(...late.map(({ from }) => from))), Math.max(...late.map(({ to }) => to)));
  }
}

/** The places of the cards above the band, from the card of the camera to the last one. */
function placesFromCamera(band: HTMLElement): CardPlace[] {
  const { left } = band.getBoundingClientRect();
  const cards = [...(band.previousElementSibling?.querySelectorAll<HTMLElement>(".script-card") ?? [])];
  const camera = cards.findIndex((card) => card.classList.contains("family-camera"));
  return cards.slice(Math.max(0, camera)).map((card) => {
    const place = card.getBoundingClientRect();
    return { isLate: card.classList.contains("late"), from: place.left - left, to: place.right - left };
  });
}

function placePart(part: HTMLElement, from: number, to: number): void {
  part.style.left = `${from}px`;
  part.style.width = `${to - from}px`;
}
