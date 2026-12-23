/**
 * The catalogue's Camera (editor/viewer/cameraBlock.ts, cameraViews.ts): it stands somewhere and looks at a point, each
 * placed on its own; it is never turned nor stretched by itself; pasted, its point comes with it; saved and read back;
 * the AI sets it as its Properties do; nothing of it goes into the patch by itself.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { CAMERA_KEY, cameraAimOf, cameraAngles, cameraPlace, isCamera, newCamera, turnedAim, withCameraName } from "../../editor/viewer/cameraBlock.ts";
import { aimReach, cameraViewsOf, withCameraPartMoved } from "../../editor/viewer/cameraViews.ts";
import {
  newGameLayer,
  introCamerasOf,
  isIntroCamera,
  isReturnCamera,
  newSublayer,
  readModDocument,
  withModInfo,
  withPastedPlacements,
  withPlacement,
  withPlacementTransformed,
  type ModDocument,
  type ModPlacement,
  type Vec3,
} from "../../editor/viewer/modDocument.ts";
import { BUILT_IN_CARDS, placedCard } from "../../editor/viewer/assetPlacing.ts";
import { allowedChanges, documentView, withElementChanged } from "../../editor/viewer/aiCommands.ts";
import { withCameraChanged } from "../../editor/viewer/aiCameras.ts";
import { modPatch } from "../../editor/viewer/modExport.ts";

const near = (a: readonly number[], b: readonly number[], what: string): void => assert.ok(a.every((value, at) => Math.abs(value - b[at]!) < 1e-6), `${what}: ${a.join(", ")} ≠ ${b.join(", ")}`);
const placed = (document: ModDocument, id: string): ModPlacement => document.placements.find((placement) => placement.id === id)!;

/** A game layer holding one Camera that looks at `lookAt`. */
function withOneCamera(lookAt: Vec3 = [10, 0, 0]): { document: ModDocument; id: string } {
  const base = newGameLayer("RaceLevelStage", 1, null);
  const document = withPlacement(base, newCamera(base, lookAt));
  return { document, id: document.placements.at(-1)!.id };
}

test("the catalogue's Camera is placed 25 m from the point clicked, looking down at it; the next ones have their own name", () => {
  const card = BUILT_IN_CARDS.find((candidate) => candidate.key === CAMERA_KEY);
  assert.ok(card !== undefined);
  const document = placedCard(newSublayer(), card, card.name, [10, -50, 3]) as ModDocument;
  const camera = document.placements.at(-1)!;
  assert.ok(isCamera(camera));
  assert.deepEqual(cameraAimOf(camera).lookAt, [10, -50, 3]);
  const reach = aimReach(cameraAimOf(camera));
  near([reach.distance, reach.down], [25, 15], "25 m away, 15 degrees down");
  const second = placedCard(document, card, card.name, [0, 0, 0]) as ModDocument;
  assert.deepEqual([camera.label, second.placements.at(-1)!.label], ["Camera", "Camera 2"]);
  // Emptied, a name goes back to the automatic one; anything else stays as typed.
  assert.equal(placed(withCameraName(second, camera.id, "  Statue camera "), camera.id).label, "Statue camera");
});

test("the camera and its point move each on its own; the tools never turn nor stretch it", () => {
  const { document, id } = withOneCamera();
  const moved = withCameraPartMoved(document, id, "shot", "camera", [0, 30, 40]);
  assert.deepEqual([placed(moved, id).position, placed(moved, id).lookAt], [[0, 30, 40], [10, 0, 0]]);
  const aimed = withCameraPartMoved(moved, id, "shot", "lookAt", [5, 5, 5]);
  assert.deepEqual([placed(aimed, id).position, placed(aimed, id).lookAt], [[0, 30, 40], [5, 5, 5]]);
  const stretched = placed(withPlacementTransformed(aimed, id, { rotation: [10, 20, 30], scale: [2, 2, 2] }), id);
  assert.deepEqual([stretched.rotation, stretched.scale, stretched.lookAt], [[0, 0, 0], [1, 1, 1], [5, 5, 5]]);
  // Turned by the turn tool: it stays, what it looks at goes around it, as far.
  assert.deepEqual(turnedAim({ camera: [0, 0, 0], lookAt: [0, 0, -10] }, [2, 0, 0]), { camera: [0, 0, 0], lookAt: [10, 0, 0] });
});

test("pasted, it still looks at the same place beside it; saved and read back", () => {
  const { document, id } = withOneCamera();
  const pasted = withPastedPlacements(document, [placed(document, id)], [100, 0, 0]);
  const copy = placed(pasted.document, pasted.ids[0]!);
  near(copy.lookAt!, [110, 0, 0], "its point came with it");
  assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(pasted.document)), "document"), pasted.document);
  const broken = { ...document, placements: [{ ...placed(document, id), lookAt: [1, 2] }] };
  assert.throws(() => readModDocument(JSON.parse(JSON.stringify(broken)), "document"), /lookAt must be \[x, y, z\]/);
});

test("the game's angles: 0 from +Z, 90 from +X, positive above; held to what a fixed camera takes", () => {
  for (const [angleH, angleV, distance] of [[0, 15, 25], [90, 0, 10], [200, -30, 80], [359, 60, 3]] as const) {
    const lookAt: Vec3 = [3, -7, 12];
    const back = cameraAngles({ camera: cameraPlace(lookAt, { angleH, angleV }, distance), lookAt });
    near([back.angleH, back.angleV, back.distance], [angleH, angleV, distance], "there and back");
  }
  near([cameraAngles({ camera: [10, 0, 0], lookAt: [0, 0, 0] }).angleH], [90], "from +X");
  const above = cameraAngles({ camera: [0, 5000, 0], lookAt: [0, 0, 0] });
  assert.deepEqual([above.angleH, above.angleV, above.distance], [0, 89, 1000]);
});

test("the AI reads and sets a camera as its Properties do, with the same refusals", () => {
  const { document, id } = withOneCamera();
  assert.deepEqual(allowedChanges(placed(document, id)), { move: true, rotate: "no", scale: false, delete: true });
  const set = withCameraChanged(document, id, { position: [0, 10, 0], looksAt: [0, 0, 10], name: "Cave" });
  const element = (documentView(set) as { elements: { id: string; name: string; camera: unknown }[] }).elements.find((view) => view.id === id)!;
  assert.deepEqual([element.name, element.camera], ["Cave", { position: [0, 10, 0], looksAt: [0, 0, 10], distance: 14.14, looksDown: 45, usedBy: [] }]);
  assert.throws(() => withCameraChanged(document, id, { position: [10, 0, 0], looksAt: [10, 0, 0] }), /1 to 1000 metres from what it looks at/);
  // Moved with transform_element: the same refusal, and what it looks at stays.
  assert.throws(() => withElementChanged(document, id, { position: [10, 0, 0] }), /1 to 1000 metres from what it looks at/);
  assert.deepEqual(placed(withElementChanged(document, id, { position: [10, 40, 0] }), id).lookAt, [10, 0, 0]);
  assert.throws(() => withCameraChanged(document, id, { view: "start" }), /has only one view/);
  assert.throws(() => withCameraChanged(document, id, { looksAt: "there" }), /looksAt must be \[x, y, z\]/);
  assert.throws(() => withCameraChanged(document, "nobody", {}), /no element nobody/);
  // The intro camera is seen and set the same way, one of its two views at a time.
  const sublayer = newSublayer();
  const intro = sublayer.placements.find((placement) => cameraViewsOf(placement).length === 2);
  if (intro !== undefined) {
    assert.throws(() => withCameraChanged(sublayer, intro.id, { looksAt: [0, 0, 0] }), /view must be start or end/);
    assert.throws(() => withCameraChanged(sublayer, intro.id, { view: "end", name: "Mine" }), /keeps its name/);
  }
});

test("the AI gives the return camera its own view, then the intro's again, and sets how long each goes", () => {
  const mod = newSublayer();
  const intro = mod.placements.find(isIntroCamera)!;
  const back = mod.placements.find(isReturnCamera)!;
  const viewOf = (document: ModDocument): Record<string, unknown> =>
    (documentView(document, () => undefined) as { elements: { id: string; camera?: Record<string, unknown> }[] }).elements.find((element) => element.id === back.id)!.camera!;
  // At first the intro's view: nothing of its own to set.
  assert.deepEqual(viewOf(mod), { sameAsIntro: true });
  assert.throws(() => withCameraChanged(mod, back.id, { view: "start", position: [0, 5, 0] }), /give sameAsIntro false/);
  assert.throws(() => withCameraChanged(mod, back.id, { duration: 90 }), /give sameAsIntro false/);
  // Its own: a copy of the intro's, changed in one call; the intro's stays.
  const own = withCameraChanged(mod, back.id, { sameAsIntro: false, view: "end", position: [0, 50, 100], looksAt: [0, 0, 0], duration: 90 });
  const shown = viewOf(own);
  assert.deepEqual([shown["sameAsIntro"], shown["duration"], (shown["end"] as { position: number[] }).position], [false, 90, [0, 50, 100]]);
  assert.deepEqual(introCamerasOf(placed(own, intro.id)), introCamerasOf(intro));
  assert.deepEqual(viewOf(withCameraChanged(own, back.id, { sameAsIntro: true })), { sameAsIntro: true });
  assert.equal(introCamerasOf(placed(withCameraChanged(mod, intro.id, { duration: 200 }), intro.id)).duration, 200);
  // Refused: how long out of limits, or of a camera that does not move; the intro's view for the intro camera.
  assert.throws(() => withCameraChanged(own, back.id, { duration: 5 }), /whole number of steps/);
  assert.throws(() => withCameraChanged(mod, intro.id, { sameAsIntro: true }), /is the return camera's/);
  const { document, id } = withOneCamera();
  assert.throws(() => withCameraChanged(document, id, { duration: 90 }), /does not move/);
});

test("a Camera nothing shows leaves nothing in the patch, and nothing said missing", () => {
  const info = { name: "Shots", layerCount: 1, sublayerNames: [], author: "Me", version: "1.0", description: "Cameras.", contact: "", website: null, releaseNotes: null };
  const made = modPatch(withModInfo(withOneCamera().document, info), () => undefined, { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" });
  assert.deepEqual([(JSON.parse(made.text) as { operations: unknown[] }).operations, made.pending, made.blocker], [[], [], null]);
});
