/** Mods and assets for the tests of the export: a rock, and a door whose link reads a switch. */

import type { Vector3 } from "../../core/geometry/vector3.ts";
import { withIntroCamera, withReturnCamera } from "../../editor/viewer/blocks/cameras/movingCameras.ts";
import { withFloorBoxes } from "../../editor/viewer/blocks/sublayer/floorBoxes.ts";
import { withWorldLimit } from "../../editor/viewer/blocks/sublayer/worldLimit.ts";
import type { CapturedElement, CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import type { ModInfo } from "../../editor/viewer/document/modInfo.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { NO_RESOURCES } from "../../editor/viewer/gameMap/captureResourceTypes.ts";
import { sceneLink } from "./sceneLink.ts";

/** A new sublayer without its return cannon. The only copies are then the ones that the test adds. */
export const bareSublayer = (): ReturnType<typeof newSublayer> => ({ ...newSublayer(), placements: [] });

export const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };

export const INFO: ModInfo = {
  name: "Cave",
  layerCount: 2,
  sublayerNames: [],
  author: "Me",
  version: "1.0",
  description: "Dark.",
  contact: "",
  website: null,
  releaseNotes: null,
};

export function elementAt(id: string, position: Vector3, links: CapturedElement["links"] = []): CapturedElement {
  return {
    id,
    list: "ObjectList",
    className: "FixMapParts",
    unitName: `Unit_${id}`,
    label: id,
    position,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName: null,
    links,
    fields: {},
  };
}

export function asset(
  key: string,
  first: CapturedElement,
  parts: CapturedElement[] = [],
  dependencies: CapturedElement[] = [],
  preload: string[] = [],
): CatalogueAsset {
  return {
    key,
    stage: "RaceLevelStage",
    scenario: 3,
    element: first,
    parts,
    withDependencies: dependencies.length > 0,
    dependencies,
    linkedTargets: [],
    switches: [],
    missingTargets: [],
    picture: null,
    resources: preload.length === 0 ? null : { ...NO_RESOURCES, preloadPaths: preload },
    objects: null,
    capturedAt: "2026-12-05T00:00:00.000Z",
    category: null,
  };
}

export const LINK = sceneLink({ name: "SwitchOn", targetId: "switch", linkType: "Read" });

export const ASSETS = new Map<string, CatalogueAsset>([
  ["rock", asset("rock", elementAt("rock", [100, 50, 0]), [], [], ["Pack/Actor/Rock.pack"])],
  [
    "door",
    asset(
      "door",
      elementAt("door", [10, 0, 0], [LINK]),
      [elementAt("frame", [12, 0, 0])],
      [elementAt("switch", [10, 0, 5])],
      ["Pack/Actor/Door.pack", "Pack/Actor/Rock.pack"],
    ),
  ],
]);

export const assetOf = (placement: ModPlacement): CatalogueAsset | undefined => ASSETS.get(placement.assetKey);

/** A mod as it is read back from a file: a sublayer always has the boxes of its floor. */
export const withItsFloorBoxes = (document: ModDocument): ModDocument =>
  (document.kind === "sublayer" ? withWorldLimit(withReturnCamera(withIntroCamera(withFloorBoxes(document))), true) : document);
