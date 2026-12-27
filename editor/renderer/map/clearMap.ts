/**
 * Takes the drawings of a map out of View, before another map opens.
 */

import { clearLabels } from "../labels/labelLayer.ts";
import { clearGroup, markerObjects, modeOfObject, pickTargets, pieceMaterialNames, pieceProblems } from "../scene/drawnElements.ts";
import { hiddenByIsolation, updateIsolateButton } from "../scene/isolatedElements.ts";
import { forgetMaterialsOfMap } from "../scene/looks.ts";
import { markerMaterialsBySide } from "../scene/modColors.ts";
import { forgetModels } from "../scene/modelLooks.ts";
import { elementHandles } from "../scene/moveHandles.ts";
import { pieceMeshes } from "../scene/pieceLooks.ts";
import { linkGroup, modeGroups, selectionGroup } from "../scene/scene3d.ts";
import { forgetVolumes } from "../scene/unitShapes.ts";
import { recyclePairs } from "./linkedPairs.ts";
import { placedDrawings } from "./mapDrawings.ts";
import { mapState } from "./mapState.ts";
import { forgetInstances } from "./modelInstances.ts";
import { forgetShapeGrounds } from "./shapeGround.ts";

export function clearMap(): void {
  mapState.selected = null;
  mapState.selection = [];
  mapState.isolated = null;
  hiddenByIsolation.length = 0;
  linkGroup.visible = true;
  updateIsolateButton();
  elementHandles.detach();
  clearDrawings();
  modeOfObject.clear();
  pieceProblems.clear();
  pieceMaterialNames.clear();
}

function clearDrawings(): void {
  for (const group of [...Object.values(modeGroups), linkGroup, selectionGroup]) {
    clearGroup(group);
  }
  clearLabels("view");
  pieceMeshes.length = 0;
  pickTargets.clear();
  placedDrawings.clear();
  markerObjects.clear();
  forgetModels();
  forgetInstances();
  forgetShapeGrounds();
  forgetVolumes();
  clearLinkedDrawings();
  forgetMaterialsOfMap();
  markerMaterialsBySide.mod.clear();
  markerMaterialsBySide.original.clear();
}

/** The Recycle voxels and the shots of the barrels. Their look is made again for each map. */
function clearLinkedDrawings(): void {
  // The materials of this look are freed with all the ones of the map.
  mapState.recycleLook?.dispose();
  mapState.recycleLook = null;
  mapState.recyclePairCount = 0;
  mapState.gameShotLook = null;
  recyclePairs.length = 0;
}
