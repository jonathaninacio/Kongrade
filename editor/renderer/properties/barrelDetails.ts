/**
 * The properties of a barrel: where it stands, what it shoots at, and how.
 */

import { shownNumber } from "../../../core/formats/numbers.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type BarrelPart, withBarrel, withBarrelPartMoved } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { barrelReach, flightOf } from "../../viewer/blocks/barrel/barrelFlight.ts";
import { BARREL_ARC_LIMITS, barrelOf, type BarrelShot, withAlone, withItself } from "../../viewer/blocks/barrel/barrelShot.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { setFoldShut } from "../propertyFolds.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { targetSection } from "./barrelTarget.ts";
import { choiceButtons, factList, mutedText, readNumber, tickBox } from "./controls.ts";
import { vectorFields } from "./fields.ts";
import { partButtons } from "./partButtons.ts";

/** Below this height, in metres, the barrel and its landing are said to be at the same level. */
const SAME_LEVEL = 0.005;

/** Runs once, when the window opens. "Class, links" is shut at first. */
export function setUpBarrelDetails(): void {
  setFoldShut(text.barrel.classTitle, true);
}

export function showBarrelDetails(placement: ModPlacement): void {
  const words = text.barrel;
  const parts = [
    { value: "barrel", name: words.barrel },
    { value: "landing", name: words.landing },
  ] as const;
  const choosePart = (part: BarrelPart): void => {
    modState.editedBarrelPart = part;
  };
  createDetails.append(
    mutedText(words.help),
    partButtons(parts, modState.editedBarrelPart, choosePart, words.parts),
    barrelFacts(placement),
    ...targetSection(placement),
    ...insideSection(placement),
    ...typeSection(placement),
    ...flightSection(placement),
    ...aboutSection(isAlone(placement)),
  );
}

function isAlone(placement: ModPlacement): boolean {
  return barrelOf(placement).alone === true;
}

function changeShot(placement: ModPlacement, change: (shot: BarrelShot) => BarrelShot): void {
  changeMod((mod) => withBarrel(mod, placement.id, change(barrelOf(placement))));
}

/** Where the barrel and its landing are, how far the shot goes, and which way the barrel faces. */
function barrelFacts(placement: ModPlacement): HTMLElement {
  const words = text.barrel;
  const { landing } = flightOf(placement);
  const movePart = (part: BarrelPart, position: Vector3): void => changeMod((mod) => withBarrelPartMoved(mod, placement.id, part, position));
  return factList([
    [words.position, vectorFields(placement.position, (position) => movePart("barrel", position))],
    [words.landing, vectorFields(landing, (position) => movePart("landing", position))],
    [words.distance, distanceFact(placement)],
    [words.direction, directionFact(placement)],
  ]);
}

function distanceFact(placement: ModPlacement): HTMLElement {
  const words = text.barrel;
  const { distance, rise } = barrelReach(placement);
  const cell = makeElement("dd", words.distanceValue(shownNumber(distance)));
  cell.title = words.distanceHelp;
  if (Math.abs(rise) >= SAME_LEVEL) {
    cell.append(makeElement("span", words.rise(shownNumber(Math.abs(rise)), rise > 0), "muted"));
  }
  return cell;
}

function directionFact(placement: ModPlacement): HTMLElement {
  const words = text.barrel;
  const aim = isAlone(placement) ? words.facesLanding : words.leansAtLanding(shownNumber(flightOf(placement).lean));
  const cell = makeElement("dd", words.directionValue(shownNumber(placement.rotation[1])));
  cell.append(makeElement("span", aim, "muted"));
  return cell;
}

/** What the barrel does once DK is inside. A barrel with a base always waits for the player, so it has no choice. */
function insideSection(placement: ModPlacement): HTMLElement[] {
  if (!isAlone(placement)) {
    return [];
  }
  const words = text.barrel;
  const choices = [
    { value: false, name: words.waits },
    { value: true, name: words.itself },
  ];
  const shootsByItself = barrelOf(placement).itself === true;
  return [
    makeElement("h3", words.inside),
    choiceButtons(choices, shootsByItself, (itself) => changeShot(placement, (shot) => withItself(shot, itself)), words.inside),
  ];
}

function typeSection(placement: ModPlacement): HTMLElement[] {
  const words = text.barrel;
  const types = [
    { value: false, name: words.withBase },
    { value: true, name: words.alone },
  ];
  return [
    makeElement("h3", words.type),
    choiceButtons(types, isAlone(placement), (alone) => changeShot(placement, (shot) => withAlone(shot, alone)), words.type),
    mutedText(isAlone(placement) ? words.aloneHelp : words.withBaseHelp),
  ];
}

/** How DK flies. A barrel with a base only shoots straight, so it has fewer settings. */
function flightSection(placement: ModPlacement): HTMLElement[] {
  const words = text.barrel;
  const { fast, straight, slow = false } = barrelOf(placement);
  const box = (name: string, help: string, isTicked: boolean, change: (isTicked: boolean) => Partial<BarrelShot>): HTMLElement =>
    tickBox({ name, help, isTicked, className: "barrel-check" }, (ticked) => changeShot(placement, (shot) => ({ ...shot, ...change(ticked) })));
  const fastBox = box(words.fast, words.fastHelp, fast, (isFast) => ({ fast: isFast }));
  const slowBox = box(words.slow, words.slowHelp, slow, (isSlow) => ({ slow: isSlow }));
  if (!isAlone(placement)) {
    return [makeElement("h3", words.flight), fastBox, slowBox];
  }
  const straightBox = box(words.straight, words.straightHelp, straight, (isStraight) => ({ straight: isStraight }));
  return [makeElement("h3", words.flight), factList([[words.arcHeight, arcHeightField(placement)]]), fastBox, straightBox, slowBox];
}

/** The height of the arc, in metres. A height out of the limits is brought back to the nearest one. */
function arcHeightField(placement: ModPlacement): HTMLElement {
  const [low, high] = BARREL_ARC_LIMITS;
  const field = makeElement("input", "", "arc-height");
  field.type = "number";
  field.min = String(low);
  field.max = String(high);
  field.step = "any";
  field.value = String(barrelOf(placement).arcHeight);
  field.title = text.barrel.arcHeightHelp;
  field.addEventListener("change", () => {
    const read = readNumber(field);
    if (read === null) {
      field.value = String(barrelOf(placement).arcHeight);
    } else {
      changeShot(placement, (shot) => ({ ...shot, arcHeight: Math.min(high, Math.max(low, read)) }));
    }
  });
  const cell = makeElement("dd");
  cell.append(field, makeElement("span", " m", "muted"));
  return cell;
}

/** What the barrel is in the game's files. */
function aboutSection(alone: boolean): HTMLElement[] {
  const words = text.barrel;
  return [
    makeElement("h3", words.classTitle),
    mutedText(alone ? words.aloneClassHelp : words.classHelp),
    factList([
      [words.className, alone ? words.aloneClassValue : words.classValue],
      [words.link, words.linkValue],
    ]),
  ];
}
