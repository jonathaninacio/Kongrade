/**
 * What a barrel shoots at: a place, another barrel, or an element of the mod.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { withBarrel, withBarrelToElement } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { nextBarrels } from "../../viewer/blocks/barrel/barrelChains.ts";
import { barrelOf, withTarget, withVisible } from "../../viewer/blocks/barrel/barrelShot.ts";
import { canLandOn } from "../../viewer/blocks/barrel/barrelTargets.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { topOf } from "../creator/drawingBounds.ts";
import { inListOrder } from "../lists/modList.ts";
import { text } from "../strings.ts";
import { showCopyDetails } from "../window/actions.ts";
import { choiceButtons, menu, tickBox } from "./controls.ts";

type AimKind = "place" | "barrel" | "element";

export function targetSection(placement: ModPlacement): HTMLElement[] {
  const words = text.barrel;
  const aim = shownAim(placement);
  const kinds = (["place", "barrel", "element"] as const).map((value) => ({ value, name: words.targets[value] }));
  return [
    makeElement("h3", words.target),
    choiceButtons(kinds, aim, (kind) => chooseAim(placement, kind), words.target),
    ...(aim === "place" ? [] : [targetRow(placement, aim)]),
    makeElement("p", words.targetHelp[aim], "choice-help"),
    ...(aim === "barrel" ? [nextVisibleBox(placement)] : []),
  ];
}

/**
 * The kind of target that the Properties show. "A barrel" and "An element" can be chosen before the target itself: the
 * barrel keeps shooting at its old place until a target is chosen in the list.
 */
function shownAim(placement: ModPlacement): AimKind {
  const { barrelAimShown } = modState;
  return barrelAimShown?.id === placement.id ? barrelAimShown.kind : (barrelOf(placement).to?.kind ?? "place");
}

function chooseAim(placement: ModPlacement, kind: AimKind): void {
  if (kind === "place") {
    modState.barrelAimShown = null;
    shootAtPlace(placement);
  } else {
    modState.barrelAimShown = { id: placement.id, kind };
    showCopyDetails();
  }
}

function shootAtPlace(placement: ModPlacement): void {
  changeMod((mod) => withBarrel(mod, placement.id, withTarget(barrelOf(placement), null)));
}

function targetRow(placement: ModPlacement, aim: "barrel" | "element"): HTMLElement {
  const words = text.barrel;
  const { to, alone } = barrelOf(placement);
  const offered = offeredTargets(placement, aim);
  const noBarrel = alone === true ? words.noBarrel : words.noBarrelAbove;
  const empty = aim === "barrel" ? noBarrel : words.noElement;
  const choices = [["", offered.length === 0 ? empty : words.choose] as const, ...offered.map(({ id, label }) => [id, label] as const)];
  const list = menu(choices, to?.kind === aim ? to.id : "", (id) => {
    const target = offered.find((element) => element.id === id);
    if (target === undefined) {
      modState.barrelAimShown = { id: placement.id, kind: aim };
      shootAtPlace(placement);
    } else {
      modState.barrelAimShown = null;
      shootAt(placement, aim, target);
    }
  });
  list.disabled = offered.length === 0;
  const row = makeElement("label", "", "barrel-target");
  row.append(makeElement("span", aim === "barrel" ? words.nextBarrel : words.nextElement), list);
  return row;
}

/** The elements that the barrel can shoot at, in the order of the list of Create. */
function offeredTargets(placement: ModPlacement, aim: "barrel" | "element"): ModPlacement[] {
  const mod = modState.modDocument;
  if (mod === null) {
    return [];
  }
  return inListOrder(mod, aim === "barrel" ? nextBarrels(mod, placement.id) : mod.placements.filter(canLandOn));
}

function shootAt(placement: ModPlacement, aim: "barrel" | "element", target: ModPlacement): void {
  if (aim === "barrel") {
    changeMod((mod) => withBarrel(mod, placement.id, withTarget(barrelOf(placement), { kind: "barrel", id: target.id })));
  } else {
    changeMod((mod) => withBarrelToElement(mod, placement.id, target, topOf(target)));
  }
}

/**
 * "Visible without taking the first barrel". It changes the next barrel, not this one, so it is greyed until a next
 * barrel is chosen.
 */
function nextVisibleBox(placement: ModPlacement): HTMLElement {
  const words = text.barrel;
  const { to } = barrelOf(placement);
  const next = to?.kind === "barrel" ? modState.modDocument?.placements.find((element) => element.id === to.id) : undefined;
  const box = {
    name: words.nextVisible,
    help: words.nextVisibleHelp,
    isTicked: next !== undefined && barrelOf(next).visible === true,
    className: "barrel-check",
  };
  return tickBox(box, next === undefined ? null : (isTicked) => changeMod((mod) => withBarrel(mod, next.id, withVisible(barrelOf(next), isTicked))));
}
