/**
 * The Camera of the catalogue. It stands somewhere and looks at a point, and each of them is placed on its own. The
 * patch says nothing of a camera that nothing shows.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { allowedChanges } from "../../editor/viewer/aiActions/allowedChanges.ts";
import { withCameraChanged } from "../../editor/viewer/aiActions/changeCamera.ts";
import type { CameraView } from "../../editor/viewer/aiActions/describe/cameraView.ts";
import { modView } from "../../editor/viewer/aiActions/describe/modView.ts";
import { withElementMoved } from "../../editor/viewer/aiActions/moveElement.ts";
import { aimReach, cameraAngles, cameraPlace } from "../../editor/viewer/blocks/cameras/cameraAngles.ts";
import { CAMERA_KEY, cameraAimOf, isCamera, newCamera, turnedAim, withCameraName } from "../../editor/viewer/blocks/cameras/cameraBlock.ts";
import { cameraViewsOf, withCameraPartMoved } from "../../editor/viewer/blocks/cameras/cameraViews.ts";
import { introCamerasOf, isIntroCamera, isReturnCamera } from "../../editor/viewer/blocks/cameras/movingCameras.ts";
import { BUILT_IN_CARDS } from "../../editor/viewer/catalogue/blockCards.ts";
import { placedCard } from "../../editor/viewer/catalogue/placeCard.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { withPlacementTransformed } from "../../editor/viewer/document/movePlacements.ts";
import { newGameLayer, newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPastedPlacements } from "../../editor/viewer/document/pastePlacements.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { asSaved } from "../support/asSaved.ts";
import { operationsOf } from "../support/jsonQuery.ts";
import { accepted, elementWithId, lastElement } from "../support/modElements.ts";
import { present } from "../support/present.ts";

const near = (a: readonly number[], b: readonly number[], what: string): void => assert.ok(
  a.every((value, at) => Math.abs(value - present(b[at])) < 1e-6),
  `${what}: ${a.join(", ")} ≠ ${b.join(", ")}`,
);
/** A level of the game with one Camera that looks at `lookAt`. */
function withOneCamera(lookAt: Vector3 = [10, 0, 0]): { document: ModDocument; id: string } {
  const base = newGameLayer("RaceLevelStage", 1, null);
  const document = withPlacement(base, newCamera(base, lookAt));
  return { document, id: lastElement(document).id };
}

test("the catalogue's Camera is placed 25 m from the point clicked, looking down at it; the next ones have their own name", () => {
  const card = BUILT_IN_CARDS.find((candidate) => candidate.key === CAMERA_KEY);
  assert.ok(card !== undefined);
  const document = accepted(placedCard(newSublayer(), card, card.name, [10, -50, 3]));
  const camera = lastElement(document);
  assert.ok(isCamera(camera));
  assert.deepEqual(cameraAimOf(camera).lookAt, [10, -50, 3]);
  const reach = aimReach(cameraAimOf(camera));
  near([reach.distance, reach.down], [25, 15], "25 m away, 15 degrees down");
  const second = accepted(placedCard(document, card, card.name, [0, 0, 0]));
  assert.deepEqual([camera.label, lastElement(second).label], ["Camera", "Camera 2"]);
  // An empty name gives the automatic one back. Another name stays as it is typed.
  assert.equal(elementWithId(withCameraName(second, camera.id, "  Statue camera "), camera.id).label, "Statue camera");
});

test("the camera and its point move each on its own; the tools never turn nor stretch it", () => {
  const { document, id } = withOneCamera();
  const moved = withCameraPartMoved(document, id, "shot", "camera", [0, 30, 40]);
  assert.deepEqual([elementWithId(moved, id).position, elementWithId(moved, id).lookAt], [[0, 30, 40], [10, 0, 0]]);
  const aimed = withCameraPartMoved(moved, id, "shot", "lookAt", [5, 5, 5]);
  assert.deepEqual([elementWithId(aimed, id).position, elementWithId(aimed, id).lookAt], [[0, 30, 40], [5, 5, 5]]);
  const stretched = elementWithId(withPlacementTransformed(aimed, id, { rotation: [10, 20, 30], scale: [2, 2, 2] }), id);
  assert.deepEqual([stretched.rotation, stretched.scale, stretched.lookAt], [[0, 0, 0], [1, 1, 1], [5, 5, 5]]);
  // The tool that turns leaves the camera at its place. The point that it looks at goes around it, at the same
  // distance.
  assert.deepEqual(turnedAim({ camera: [0, 0, 0], lookAt: [0, 0, -10] }, [2, 0, 0]), { camera: [0, 0, 0], lookAt: [10, 0, 0] });
});

test("pasted, it still looks at the same place beside it; saved and read back", () => {
  const { document, id } = withOneCamera();
  const pasted = withPastedPlacements(document, [elementWithId(document, id)], [100, 0, 0]);
  const copy = elementWithId(pasted.document, present(pasted.ids[0]));
  near(present(copy.lookAt), [110, 0, 0], "its point came with it");
  assert.deepEqual(readModDocument(asSaved(pasted.document), "document"), pasted.document);
  const broken = { ...document, placements: [{ ...elementWithId(document, id), lookAt: [1, 2] }] };
  assert.throws(() => readModDocument(asSaved(broken), "document"), /lookAt must be three numbers/);
});

test("the game's angles: 0 from +Z, 90 from +X, positive above; held to what a fixed camera takes", () => {
  for (const [angleH, angleV, distance] of [[0, 15, 25], [90, 0, 10], [200, -30, 80], [359, 60, 3]] as const) {
    const lookAt: Vector3 = [3, -7, 12];
    const back = cameraAngles({ camera: cameraPlace(lookAt, { angleH, angleV }, distance), lookAt });
    near([back.angleH, back.angleV, back.distance], [angleH, angleV, distance], "there and back");
  }
  near([cameraAngles({ camera: [10, 0, 0], lookAt: [0, 0, 0] }).angleH], [90], "from +X");
  const above = cameraAngles({ camera: [0, 5000, 0], lookAt: [0, 0, 0] });
  assert.deepEqual([above.angleH, above.angleV, above.distance], [0, 89, 1000]);
});

test("the AI reads and sets a camera as its Properties do, with the same refusals", () => {
  const { document, id } = withOneCamera();
  assert.deepEqual(allowedChanges(elementWithId(document, id)), { move: true, rotate: "no", scale: false, delete: true });
  const set = withCameraChanged(document, id, { position: [0, 10, 0], looksAt: [0, 0, 10], name: "Cave" });
  const element = present(modView(set).elements.find((view) => view.id === id));
  assert.deepEqual([element.name, element.camera], ["Cave", { position: [0, 10, 0], looksAt: [0, 0, 10], distance: 14.14, looksDown: 45, usedBy: [] }]);
  assert.throws(() => withCameraChanged(document, id, { position: [10, 0, 0], looksAt: [10, 0, 0] }), /1 to 1000 metres from what it looks at/);
  // transform_element refuses it for the same reason, and the point does not move.
  assert.throws(() => withElementMoved(document, id, { position: [10, 0, 0] }), /1 to 1000 metres from what it looks at/);
  assert.deepEqual(elementWithId(withElementMoved(document, id, { position: [10, 40, 0] }), id).lookAt, [10, 0, 0]);
  assert.throws(() => withCameraChanged(document, id, { view: "start" }), /has only one view/);
  assert.throws(() => withCameraChanged(document, id, { looksAt: "there" }), /looksAt must be three numbers/);
  assert.throws(() => withCameraChanged(document, "nobody", {}), /no element nobody/);
  // The camera of the intro works in the same way, one view at a time.
  const sublayer = newSublayer();
  const intro = sublayer.placements.find((placement) => cameraViewsOf(placement).length === 2);
  if (intro !== undefined) {
    assert.throws(() => withCameraChanged(sublayer, intro.id, { looksAt: [0, 0, 0] }), /view must be start or end/);
    assert.throws(() => withCameraChanged(sublayer, intro.id, { view: "end", name: "Mine" }), /keeps its name/);
  }
});

test("the AI gives the return camera its own view, then the intro's again, and sets how long each goes", () => {
  const mod = newSublayer();
  const intro = present(mod.placements.find(isIntroCamera));
  const back = present(mod.placements.find(isReturnCamera));
  const viewOf = (document: ModDocument): CameraView => present(present(modView(document).elements.find((element) => element.id === back.id)).camera);
  // At first it shows the view of the intro, so it has no settings of its own.
  assert.deepEqual(viewOf(mod), { sameAsIntro: true });
  assert.throws(() => withCameraChanged(mod, back.id, { view: "start", position: [0, 5, 0] }), /give sameAsIntro: false/);
  assert.throws(() => withCameraChanged(mod, back.id, { duration: 90 }), /give sameAsIntro: false/);
  // The camera of the return starts as a copy of the intro's. A change of it does not change the intro.
  const own = withCameraChanged(mod, back.id, { sameAsIntro: false, view: "end", position: [0, 50, 100], looksAt: [0, 0, 0], duration: 90 });
  const shown = viewOf(own);
  assert.deepEqual([shown.sameAsIntro, shown.duration, shown.end?.position], [false, 90, [0, 50, 100]]);
  assert.deepEqual(introCamerasOf(elementWithId(own, intro.id)), introCamerasOf(intro));
  assert.deepEqual(viewOf(withCameraChanged(own, back.id, { sameAsIntro: true })), { sameAsIntro: true });
  assert.equal(introCamerasOf(elementWithId(withCameraChanged(mod, intro.id, { duration: 200 }), intro.id)).duration, 200);
  // These are refused: a time that is too long, a time for a camera that does not move, and "the same as the intro"
  // for the intro itself.
  assert.throws(() => withCameraChanged(own, back.id, { duration: 5 }), /duration must be a whole number from 30 to 3600/);
  assert.throws(() => withCameraChanged(mod, intro.id, { sameAsIntro: true }), /only for the return camera/);
  const { document, id } = withOneCamera();
  assert.throws(() => withCameraChanged(document, id, { duration: 90 }), /does not move/);
});

test("a Camera nothing shows leaves nothing in the patch, and nothing said missing", () => {
  const info = {
    name: "Shots",
    layerCount: 1,
    sublayerNames: [],
    author: "Me",
    version: "1.0",
    description: "Cameras.",
    contact: "",
    website: null,
    releaseNotes: null,
  };
  const made = modPatch(withModInfo(withOneCamera().document, info), () => undefined, { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" });
  assert.deepEqual([operationsOf(made.text), made.pending, made.blocker], [[], [], null]);
});
