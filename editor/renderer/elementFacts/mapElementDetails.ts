/**
 * The Properties of an element of the map shown in View.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { terrainToolRole } from "../../viewer/gameMap/terrainTools.ts";
import { areaNumbers } from "../labels/labelLayer.ts";
import { toolGroups } from "../map/mapDrawings.ts";
import { mapState } from "../map/mapState.ts";
import { mapMaterials } from "../materials/terrainMaterials.ts";
import { poseSection } from "../poses/npcPose.ts";
import { type Fact, factList, mutedText, placeFacts } from "../properties/controls.ts";
import { pieceProblems } from "../scene/drawnElements.ts";
import { showChangeOutput } from "../scene/pieceLooks.ts";
import { text } from "../strings.ts";
import { details } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { elementSections } from "./elementSections.ts";
import { mapLinks, rawFields } from "./linkFacts.ts";
import { mapPainters } from "./painters.ts";

/** Without an element, the page shows the materials of the map in the mode Scene. */
export function fillDetails(object: SceneObject | null): void {
  if (object === null) {
    details.replaceChildren(mutedText(text.nothingSelected), ...(windowState.currentMode === "scene" ? mapMaterials() : []));
    return;
  }
  const source = {
    presets: mapState.materialPresets,
    stage: mapState.current?.stage ?? "",
    scenario: mapState.current?.scenario ?? 1,
    painters: mapPainters(object),
    hasPieceMaterials: true,
  };
  details.replaceChildren(
    elementTitle(object),
    ...elementNotes(object),
    factList(elementFacts(object)),
    ...elementSections(object, source, (index) => showChangeOutput(object, index)),
    ...(object.className.startsWith("Npc") ? [poseSection(object.unitName, object.fields)] : []),
    ...mapLinks(object),
    ...rawFields(object.fields),
  );
}

/** An element that shows as a numbered box in the view has the same number here. */
function elementTitle(object: SceneObject): HTMLElement {
  const number = areaNumbers.get(object);
  return makeElement("h2", number === undefined ? object.label : `#${number} · ${object.label}`);
}

function elementNotes({ addedByPatch, isEraser, carvedBy }: SceneObject): HTMLElement[] {
  return [
    ...(addedByPatch ? [makeElement("div", text.addedByMod, "added")] : []),
    ...(isEraser ? [mutedText(text.eraser)] : []),
    ...(carvedBy.length > 0 ? [mutedText(text.carvedBy(carvedBy.length))] : []),
  ];
}

function elementFacts(object: SceneObject): Fact[] {
  const { pieceGeometry } = object;
  const problem = pieceGeometry === null ? null : (pieceProblems.get(pieceGeometry) ?? null);
  return [
    ...(toolGroups.has(object) ? [[text.role, text.toolRoles[terrainToolRole(object)]] as const] : []),
    [text.className, object.className],
    [text.unit, object.unitName],
    [text.list, object.list],
    ["Id", object.id],
    ...placeFacts(object),
    ...(pieceGeometry === null ? [] : [[text.piece, pieceGeometry] as const]),
    ...(problem === null ? [] : [[text.pieceProblem, problem] as const]),
  ];
}
