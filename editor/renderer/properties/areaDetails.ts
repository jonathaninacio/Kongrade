/**
 * The properties of the invisible boxes: the world limit and the Trigger areas.
 */

import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { isDeathZone } from "../../viewer/blocks/dangerZone.ts";
import { floorBoxOf } from "../../viewer/blocks/sublayer/floorBoxes.ts";
import { withWorldLimitChanged, type WorldLimit } from "../../viewer/blocks/sublayer/worldLimit.ts";
import { TRIGGER_AREA_NAME_MAX, triggerAreaNameRefusal } from "../../viewer/blocks/triggerArea.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../viewer/document/movePlacements.ts";
import { withPlacementRenamed } from "../../viewer/document/removePlacements.ts";
import { inShownOrder } from "../../viewer/lists/elementOrder.ts";
import { isScriptBlock, scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { scriptTargets } from "../../viewer/scripts/scriptTargets.ts";
import { changeMod } from "../create/changeMod.ts";
import { assetOfPlacement, boxColorOf } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { selectCopy } from "../create/selectElement.ts";
import { colourSwatch } from "../lists/listMarks.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { mutedText } from "./controls.ts";
import { captioned, fieldForm, nameField, sizeField } from "./fields.ts";

/**
 * The properties of the world limit, when its whole group is selected. It has one size, that of its invisible wall. The
 * other boxes follow the wall. A click on a box of the list selects this box alone.
 */
export function showWorldLimitDetails(limit: WorldLimit): void {
  const metres = mapVector(limit.wall.scale, (side) => side * AREA_METRES);
  const list = makeElement("div", "", "region-inside");
  list.append(...limit.boxes.map(limitBoxRow));
  createDetails.replaceChildren(
    makeElement("h2", limit.group),
    fieldForm(sizeField(metres, (size) => changeMod((mod) => withWorldLimitChanged(mod, { size })))),
    mutedText(text.worldLimit.help),
    list,
  );
}

function limitBoxRow(box: ModPlacement): HTMLElement {
  const row = makeElement("div", "", "list-row");
  const name = makeElement("span", box.label, "row-name");
  const color = boxColorOf(box);
  if (color !== null) {
    name.prepend(colourSwatch(color));
  }
  row.append(name, makeElement("span", limitBoxKind(box), "element-kind"));
  row.addEventListener("click", (event) => selectCopy(box.id, true, undefined, event.shiftKey));
  return row;
}

function limitBoxKind(box: ModPlacement): string {
  const words = text.worldLimit;
  const floorBox = floorBoxOf(box);
  if (floorBox === null) {
    return words.mood;
  }
  return floorBox === "landing" ? "" : words.boxes[floorBox];
}

/** The properties of a Trigger area: its name, its size, and the scripts that start when DK enters it. */
export function showTriggerAreaDetails(placement: ModPlacement): void {
  const words = text.triggerArea;
  const name = nameField({
    id: "trigger-area-name",
    name: placement.label,
    longest: TRIGGER_AREA_NAME_MAX,
    refusalOf: triggerAreaNameRefusal,
    rename: (typed) => changeMod((mod) => withPlacementRenamed(mod, placement.id, typed)),
  });
  const size = sizeField(placement.scale, (scale) => changeMod((mod) => withPlacementTransformed(mod, placement.id, { scale })));
  const scripts = scriptsStartedBy(placement);
  createDetails.append(
    fieldForm(captioned(words.name, name), size),
    mutedText(words.help),
    makeElement("h3", words.starts),
    ...(scripts.length === 0 ? [mutedText(words.startsNothing)] : scripts.map((script) => makeElement("p", script.label))),
  );
}

function scriptsStartedBy(area: ModPlacement): ModPlacement[] {
  const mod = modState.modDocument;
  if (mod === null) {
    return [];
  }
  const scripts = mod.placements.filter((placement) => isScriptBlock(placement) && scriptTargets(scriptOf(placement)).events.includes(area.id));
  return inShownOrder(mod, assetOfPlacement, scripts);
}

/**
 * One of the boxes that a sublayer always has, such as its invisible wall. The game counts its size in units of 10 m.
 */
export function showFloorBoxDetails(placement: ModPlacement): void {
  const floorBox = floorBoxOf(placement);
  if (floorBox === null) {
    return;
  }
  const metres = mapVector(placement.scale, (side) => side * AREA_METRES);
  const resize = (size: Vector3): void => {
    const scale = mapVector(size, (side) => Math.max(1, Math.abs(side)) / AREA_METRES);
    changeMod((mod) => withPlacementTransformed(mod, placement.id, { scale }));
  };
  createDetails.append(fieldForm(sizeField(metres, resize)), mutedText(text.createInfo.floorBoxHelp[floorBox]));
}

/** A box where DK dies, or a box where he does not. */
export function showDangerZoneDetails(placement: ModPlacement): void {
  const resize = (scale: Vector3): void => changeMod((mod) => withPlacementTransformed(mod, placement.id, { scale }));
  createDetails.append(fieldForm(sizeField(placement.scale, resize)), mutedText(
    isDeathZone(placement) ? text.dangerZone.deathHelp : text.dangerZone.surviveHelp,
  ));
}
