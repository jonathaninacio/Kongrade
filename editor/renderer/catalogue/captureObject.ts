/**
 * Keeps an object of the game's map in the catalogue, with everything it needs.
 */

import { withAssets, withoutAsset } from "../../viewer/catalogue/assetCatalogue.ts";
import { withoutBuild } from "../../viewer/catalogue/builds/build.ts";
import { type Capture, captureAssets, captureGroup } from "../../viewer/catalogue/captureAssets.ts";
import type { CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import type { ResourceOwner } from "../../viewer/gameMap/captureResourceTypes.ts";
import type { SceneData, SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { removeModelCard } from "../create/changeMyModels.ts";
import { modState } from "../create/modState.ts";
import { mapState } from "../map/mapState.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { renderer } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { armAsset } from "../window/chosenTool.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { modelCards, showCatalogue } from "./catalogueCards.ts";
import { picturePartsOf } from "./pictureParts.ts";
import { type PicturePart, turnaroundPicture } from "./turnaroundPicture.ts";

/** Captures what the user chose in the menu of the map. */
export async function captureObjects(objects: readonly SceneObject[], withDependencies: boolean): Promise<void> {
  if (mapState.current === null || objects.length === 0) {
    return;
  }
  try {
    await captureNow(mapState.current, objects, { withDependencies, partsOf: picturePartsOf });
  } catch (error: unknown) {
    statusText.textContent = text.captureFailed(errorText(error));
  }
}

interface CaptureChoices {
  readonly withDependencies: boolean;
  /** What the picture of the card shows of an element. */
  readonly partsOf: (object: SceneObject) => PicturePart[] | Promise<PicturePart[]>;
}

/**
 * Captures elements of the map that is open, and gives their new cards. Several elements make one card. It throws when
 * something goes wrong.
 */
export async function captureNow(
  { stage, scenario }: SceneData,
  objects: readonly SceneObject[],
  { withDependencies, partsOf }: CaptureChoices,
): Promise<readonly CatalogueAsset[]> {
  statusText.textContent = text.capturing;
  try {
    const capture: Capture = { stage, scenario, objectsById: mapState.objectsById, capturedAt: new Date().toISOString(), withDependencies };
    const captured = objects.length > 1 ? [captureGroup(objects, capture)] : captureAssets(objects, capture);
    const assets = await Promise.all(captured.map((asset) => completeAsset(asset, partsOf)));
    modState.catalogue = await api.saveCatalogue(withAssets(modState.catalogue, assets));
    showCatalogue();
    statusText.textContent = objects.length > 1 ? text.groupCaptured(objects.length) : text.captured(assets.length);
    return modState.catalogue.assets.slice(-assets.length);
  } finally {
    requestRender();
  }
}

/** The asset with its picture, and with what the files of the game say of its elements. */
async function completeAsset(asset: CatalogueAsset, partsOf: CaptureChoices["partsOf"]): Promise<CatalogueAsset> {
  const { resources, objects } = await api.captureResources(ownersIn(asset));
  const members = [asset.element, ...asset.parts].flatMap(({ id }) => mapState.objectsById.get(id) ?? []);
  const parts = await Promise.all(members.map(partsOf));
  return { ...asset, resources, objects, picture: members.length === 0 ? null : turnaroundPicture(renderer, parts.flat()) };
}

/** Everything in the asset that can need files of the game. */
function ownersIn({ element, parts, dependencies, linkedTargets }: CatalogueAsset): ResourceOwner[] {
  const elements = [element, ...parts, ...dependencies].map(({ id, unitName, modelName }) => {
    const pieceGeometry = mapState.objectsById.get(id)?.pieceGeometry ?? null;
    return { id, unitName, modelName, pieceGeometry };
  });
  return [...elements, ...linkedTargets.map(({ id, unitName }) => ({ id, unitName, modelName: null, pieceGeometry: null }))];
}

/** Removes an asset, a build or a 3D model from the catalogue. The card asked the user first. */
export async function removeAsset(key: string): Promise<void> {
  const isBuild = modState.builds.some((build) => build.key === key);
  const model = modelCards().find((card) => card.key === key);
  if ((isBuild || model !== undefined) && modState.armedAsset?.key === key) {
    armAsset(null);
  }
  if (model !== undefined) {
    removeModelCard(model);
    return;
  }
  try {
    if (isBuild) {
      modState.builds = await api.saveBuilds(withoutBuild(modState.builds, key));
    } else {
      modState.catalogue = await api.saveCatalogue(withoutAsset(modState.catalogue, key));
    }
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
  }
  showCatalogue();
}

/** Runs once, when the window opens. */
export function setUpCaptureObject(): void {
  void api.catalogue().then(
    (stored) => {
      modState.catalogue = stored;
      showCatalogue();
    },
    () => showCatalogue(),
  );
}
