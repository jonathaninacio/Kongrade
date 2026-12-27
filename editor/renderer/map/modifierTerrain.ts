/**
 * Draws the ground that a map makes with simple shapes. A click on it selects all of it at once.
 */

import * as THREE from "three";
import { makeElement } from "../../../ui/makeElement.ts";
import { digsGround } from "../../viewer/gameMap/terrainTools.ts";
import { surfaceGeometry } from "../scene/geometries.ts";
import { ORIGINAL_COLOR, veilOf } from "../scene/modColors.ts";
import { dressPieceOfMap, pieceMeshes } from "../scene/pieceLooks.ts";
import { modeGroups, outlinePass } from "../scene/scene3d.ts";
import { stencilCopiesOf } from "../slice/slicePlane.ts";
import { text } from "../strings.ts";
import { setInfoTab } from "../window/infoWindow.ts";
import { details } from "../window/pageElements.ts";
import { api } from "../window/viewerApi.ts";
import { mapState } from "./mapState.ts";
import { select } from "./selectElement.ts";
import { addShapeGround, placeShapeGround, shapeGrounds } from "./shapeGround.ts";

/** `loadNumber` is the number of the map that is opening. When another map opens, this one stops. */
export async function loadModifierTerrain(loadNumber: number): Promise<void> {
  const parts = await api.modifierTerrain();
  if (loadNumber !== mapState.loadNumber) {
    return;
  }
  for (const part of parts) {
    const object = mapState.objectsById.get(part.objectId);
    if (object !== undefined) {
      const geometry = surfaceGeometry(part);
      const mesh = new THREE.Mesh(geometry);
      dressPieceOfMap(mesh, object, part.slot);
      pieceMeshes.push(mesh);
      modeGroups.scene.add(new THREE.Group().add(mesh, ...stencilCopiesOf(geometry), veilOf(geometry, "scene", object)));
      addShapeGround(object, mesh);
      placeShapeGround(object);
    }
  }
}

export function selectModifierTerrain(): void {
  select(null);
  outlinePass.selectedObjects = [...shapeGrounds()];
  outlinePass.visibleEdgeColor.setHex(ORIGINAL_COLOR);
  outlinePass.hiddenEdgeColor.setHex(ORIGINAL_COLOR);
  setInfoTab("properties");
  showProperties();
}

/** What this ground is, and how many shapes add to it or dig it. */
function showProperties(): void {
  const digging = [...mapState.objectsById.values()].filter(digsGround);
  const facts = makeElement("dl");
  facts.append(
    makeElement("dt", text.modifierTerrainAdding),
    makeElement("dd", String(shapeGrounds().length)),
    makeElement("dt", text.modifierTerrainDigging),
    makeElement("dd", String(digging.length)),
  );
  details.replaceChildren(makeElement("h2", text.modifierTerrain), makeElement("p", text.modifierTerrainHelp, "muted"), facts);
}
