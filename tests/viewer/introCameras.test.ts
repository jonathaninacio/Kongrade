/**
 * The two views of the intro camera, and what moves and turns them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { INTRO_CAMERA_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import { cameraPlace } from "../../editor/viewer/blocks/cameras/cameraAngles.ts";
import { turnedAim } from "../../editor/viewer/blocks/cameras/cameraBlock.ts";
import { cameraViewAim, cameraViewsOf, withCameraPartMoved, withCameraViewAim } from "../../editor/viewer/blocks/cameras/cameraViews.ts";
import { DEFAULT_INTRO_CAMERAS, introCamerasOf } from "../../editor/viewer/blocks/cameras/movingCameras.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { elementWithId, lastElement } from "../support/modElements.ts";
import { present } from "../support/present.ts";

const near = (a: readonly number[], b: readonly number[], what: string): void =>
  assert.ok(a.every((value, index) => Math.abs(value - present(b[index])) < 1e-6), `${what}: ${a.join(", ")} ≠ ${b.join(", ")}`);

test("the game's framing: both cameras above the point, 25 m then 32 m away, looking at it", () => {
  const cameras = introCamerasOf({});
  near(cameras.start.camera, cameraPlace([0, 0, 0], { angleH: 0, angleV: 20 }, 25), "start");
  near(cameras.end.camera, cameraPlace([0, 0, 0], { angleH: 0, angleV: 20 }, 32), "end");
  near(cameras.start.target, [0, 0, 0], "it looks at the point");
  assert.equal(cameras.duration, 472);
  // An angle of 0 is on the side of +Z, and 90 on the side of +X. A positive height is above.
  near(cameraPlace([0, 0, 0], { angleH: 90, angleV: 0 }, 10), [10, 0, 0], "90: from +X");
  near(cameraPlace([1, 2, 3], { angleH: 0, angleV: 90 }, 10), [1, 12, 3], "90 up: above");
});

/** The views are given as places of the mod, as for any Camera. */
const withIntro = () => {
  const base = newSublayer();
  const document = { ...base, placements: base.placements.filter((placement) => placement.assetKey !== INTRO_CAMERA_KEY) };
  const placed = withPlacement(document, { assetKey: INTRO_CAMERA_KEY, label: "Intro", position: [10, 20, 30], rotation: [0, 0, 0], scale: [1, 1, 1] });
  return { document: placed, id: lastElement(placed).id };
};
test("one part of a camera moved: the other, and the other camera, stay where they are", () => {
  const { document, id } = withIntro();
  assert.deepEqual(cameraViewsOf(elementWithId(document, id)), ["start", "end"]);
  const before = present(cameraViewAim(elementWithId(document, id), "end"));
  near(before.lookAt, [10, 20, 30], "it looks at the point, in the mod's places");
  const moved = withCameraPartMoved(document, id, "end", "camera", [40, 5, -3]);
  near(present(cameraViewAim(elementWithId(moved, id), "end")).camera, [40, 5, -3], "where it was put");
  near(present(cameraViewAim(elementWithId(moved, id), "end")).lookAt, before.lookAt, "what it looks at stays");
  assert.deepEqual(introCamerasOf(elementWithId(moved, id)).start, DEFAULT_INTRO_CAMERAS.start);
  const aimed = withCameraPartMoved(moved, id, "end", "lookAt", [0, 0, 0]);
  near(present(cameraViewAim(elementWithId(aimed, id), "end")).camera, [40, 5, -3], "the camera stays");
  near(introCamerasOf(elementWithId(aimed, id)).end.target, [-10, -20, -30], "kept as an offset from the point");
});

test("a camera turned stays where it is and looks the new way, as far", () => {
  const { document, id } = withIntro();
  const set = withCameraViewAim(document, id, "start", { camera: [0, 0, 20], lookAt: [0, 0, 0] });
  const turned = withCameraViewAim(set, id, "start", turnedAim(present(cameraViewAim(elementWithId(set, id), "start")), [-1, 0, 0]));
  near(present(cameraViewAim(elementWithId(turned, id), "start")).camera, [0, 0, 20], "it did not move");
  near(present(cameraViewAim(elementWithId(turned, id), "start")).lookAt, [-20, 0, 20], "20 m the new way");
  assert.deepEqual(introCamerasOf(elementWithId(turned, id)).end, introCamerasOf(elementWithId(set, id)).end);
});
