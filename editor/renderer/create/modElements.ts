/**
 * What the elements of the open mod are: their card, their drawing's shape, their tunnel, their colour.
 */

import { materialChangeOf } from "../../../core/voxel/materials/materialChange.ts";
import { isCamera } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { cameraViewAim } from "../../viewer/blocks/cameras/cameraViews.ts";
import { isMovingCamera } from "../../viewer/blocks/cameras/movingCameras.ts";
import { DEATH_ZONE_COLOR, isDeathZone, isSurviveZone, SURVIVE_ZONE_COLOR, WORLD_WALL_COLOR } from "../../viewer/blocks/dangerZone.ts";
import { isRegion, REGION_COLORS, regionOf } from "../../viewer/blocks/region/regionBlock.ts";
import { floorBoxOf } from "../../viewer/blocks/sublayer/floorBoxes.ts";
import { isReturnCannon } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { tunnelOfPlacement } from "../../viewer/blocks/sublayer/tunnels.ts";
import { isTriggerArea, TRIGGER_AREA_COLOR } from "../../viewer/blocks/triggerArea.ts";
import type { CapturedElement, CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import { groupOfSelection } from "../../viewer/document/groups.ts";
import { modAssetOf } from "../../viewer/document/modAssets.ts";
import type { ModPlacement, Tunnel, TunnelName } from "../../viewer/document/modDocument.ts";
import { placementAsset } from "../../viewer/document/placementAsset.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { ElementShape } from "../../viewer/gameModels/modelTypes.ts";
import { mapState } from "../map/mapState.ts";
import { pieceMaterialNames } from "../scene/drawnElements.ts";
import { type CameraEdited, modState } from "./modState.ts";

/**
 * The colour of the boxes that are see-through and have a name: a region, a Trigger area, a zone, or the limit of the
 * world. Null for the other copies.
 */
export function boxColorOf(placement: ModPlacement): string | null {
  if (isRegion(placement)) {
    return REGION_COLORS[regionOf(placement).color];
  }
  const floorBox = floorBoxOf(placement);
  return isTriggerArea(placement)
    ? TRIGGER_AREA_COLOR
    : isDeathZone(placement) || floorBox === "deathZone"
      ? DEATH_ZONE_COLOR
      : isSurviveZone(placement)
        ? SURVIVE_ZONE_COLOR
        : floorBox === "worldWall"
          ? WORLD_WALL_COLOR
          : null;
}

/** The group that is selected as a whole. Null when the selection is not a group. */
export function selectedGroup(): string | null {
  return modState.modDocument === null || modState.copySelection.length < 2 ? null : groupOfSelection(modState.modDocument, modState.copySelection);
}

export function placementById(id: string | null): ModPlacement | undefined {
  return modState.modDocument?.placements.find((placement) => placement.id === id);
}

export function selectedPlacements(): readonly ModPlacement[] {
  return modState.modDocument?.placements.filter(({ id }) => modState.copySelection.includes(id)) ?? [];
}

/** The element that the tools and the Properties work on. Undefined when a tunnel or nothing is selected. */
export function selectedPlacement(): ModPlacement | undefined {
  return placementById(modState.selectedCopy);
}

/** Whether an element of the list is one of the two tunnels. The copies have other ids: "p1", "p2"… */
export function isTunnel(item: string | null): item is TunnelName {
  return item === "arrival" || item === "exit";
}

/** Whether a copy stays flat and is never stretched, as a tunnel or a return cannon. */
export function staysFlat(placement: ModPlacement): boolean {
  return tunnelOfPlacement(placement) !== null || isReturnCannon(placement);
}

/**
 * The asset that a copy places. A copy taken out of a group has one element of its asset
 * (editor/viewer/document/placementAsset.ts).
 */
export function assetOfPlacement(placement: ModPlacement): CatalogueAsset | undefined {
  // The mod has a copy of each asset that it uses, so a change in the catalogue changes nothing in the mod.
  const asset = modState.modDocument === null ? undefined : modAssetOf(modState.modDocument, placement.assetKey);
  return asset === undefined ? undefined : placementAsset(asset, placement);
}
/** The look of each element of an asset, for the info window. The element itself comes first, then its parts. */
export const assetShapesOf = new Map<string, readonly ElementShape[]>();

/** A captured element, as an element of the map with its look. The drawing of View needs it in this form. */
export function capturedAsObject(element: CapturedElement, shape: ElementShape): SceneObject {
  return {
    ...element,
    pieceGeometry: shape.pieceGeometry,
    piecePrimitive: shape.piecePrimitive,
    modelName: shape.modelName,
    ...(shape.voxelNpc === true ? { voxelNpc: true } : {}),
    addedByPatch: false,
    changedByPatch: false,
    isEraser: false,
    ignoredByGame: false,
    carvedBy: [],
    // Read from its fields, as the main process reads View's (core/voxel/materials/materialChange.ts).
    materialChange: materialChangeOf(element.className, element.fields),
    rail: null,
  };
}

/**
 * A camera of a copy: the one of a Camera block, or the start or the end of an intro or of a return camera. Null when
 * the copy has no such camera.
 */
export function editedCamera(placement: ModPlacement | undefined): CameraEdited | null {
  const view = placement === undefined
    ? undefined
    : isCamera(placement)
      ? "shot"
      : isMovingCamera(placement) && modState.editedIntroPart !== "point" ? modState.editedIntroPart : undefined;
  const aim = placement === undefined || view === undefined ? undefined : cameraViewAim(placement, view);
  return view === undefined || aim === undefined ? null : { view, part: modState.editedAimPart, aim };
}

/**
 * The element of a copy, as an element of the map. Null when the asset of the copy is not in the catalogue any more.
 */
export function copyObjectOf(placement: ModPlacement): SceneObject | null {
  const asset = assetOfPlacement(placement);
  if (asset === undefined) {
    return null;
  }
  return capturedAsObject(asset.element, assetShapesOf.get(asset.key)?.[0] ?? { pieceGeometry: null, piecePrimitive: null, modelName: null });
}

/** A tunnel of the open mod. Only a sublayer has some. */
export function tunnelOf(name: TunnelName): Tunnel | undefined {
  return modState.modDocument?.kind === "sublayer" ? modState.modDocument[name] : undefined;
}

/**
 * True when the open mod changes a sublayer of the game ("Risk it") and View has this same sublayer loaded.
 *
 * Create then shows the drawing of View under the elements of the mod.
 */
export function gameLayerShown(): boolean {
  return (
    modState.modDocument?.kind === "gameLayer" &&
    mapState.current !== null &&
    mapState.current.stage === modState.modDocument.stage &&
    mapState.current.scenario === modState.modDocument.scenario &&
    mapState.chosenSublayer === modState.modDocument.sublayer
  );
}

/** The material slots of a copied voxel piece. Null when the element has no voxel piece. */
export function pieceSlotsOf(placement: ModPlacement): readonly string[] | null {
  const piece = copyObjectOf(placement)?.pieceGeometry ?? null;
  return piece === null ? null : (pieceMaterialNames.get(piece) ?? []);
}
