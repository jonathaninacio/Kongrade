// The intro camera's two free cameras (the rail camera, which turns): moved and turned by the
// tools as in any 3D software.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_INTRO_CAMERAS, introCameraAt, introCamerasOf, INTRO_CAMERA_KEY, newSublayer, withPlacement } from "../../editor/viewer/modDocument.ts";
import { cameraViewAim, cameraViewsOf, withCameraPartMoved, withCameraViewAim } from "../../editor/viewer/cameraViews.ts";
import { turnedAim } from "../../editor/viewer/cameraBlock.ts";

const near = (a: readonly number[], b: readonly number[], what: string): void =>
  assert.ok(a.every((value, index) => Math.abs(value - b[index]!) < 1e-6), `${what}: ${a.join(", ")} ≠ ${b.join(", ")}`);

test("the game's framing: both cameras above the point, 25 m then 32 m away, looking at it", () => {
  const cameras = introCamerasOf({});
  near(cameras.start.camera, introCameraAt([0, 0, 0], { angleH: 0, angleV: 20 }, 25), "start");
  near(cameras.end.camera, introCameraAt([0, 0, 0], { angleH: 0, angleV: 20 }, 32), "end");
  near(cameras.start.target, [0, 0, 0], "it looks at the point");
  assert.equal(cameras.duration, 472);
  // Where a camera stands, as seen in game: 0 from +Z, 90 from +X, positive above.
  near(introCameraAt([0, 0, 0], { angleH: 90, angleV: 0 }, 10), [10, 0, 0], "90: from +X");
  near(introCameraAt([1, 2, 3], { angleH: 0, angleV: 90 }, 10), [1, 12, 3], "90 up: above");
});

// Its two cameras are seen and set as any Camera of the mod: in the mod's own places.
const withIntro = () => {
  const base = newSublayer();
  const document = { ...base, placements: base.placements.filter((placement) => placement.assetKey !== INTRO_CAMERA_KEY) };
  const placed = withPlacement(document, { assetKey: INTRO_CAMERA_KEY, label: "Intro", position: [10, 20, 30], rotation: [0, 0, 0], scale: [1, 1, 1] });
  return { document: placed, id: placed.placements.at(-1)!.id };
};
const intro = (document: ReturnType<typeof withIntro>["document"], id: string) => document.placements.find((placement) => placement.id === id)!;

test("one part of a camera moved: the other, and the other camera, stay where they are", () => {
  const { document, id } = withIntro();
  assert.deepEqual(cameraViewsOf(intro(document, id)), ["start", "end"]);
  const before = cameraViewAim(intro(document, id), "end")!;
  near(before.lookAt, [10, 20, 30], "it looks at the point, in the mod's places");
  const moved = withCameraPartMoved(document, id, "end", "camera", [40, 5, -3]);
  near(cameraViewAim(intro(moved, id), "end")!.camera, [40, 5, -3], "where it was put");
  near(cameraViewAim(intro(moved, id), "end")!.lookAt, before.lookAt, "what it looks at stays");
  assert.deepEqual(introCamerasOf(intro(moved, id)).start, DEFAULT_INTRO_CAMERAS.start);
  const aimed = withCameraPartMoved(moved, id, "end", "lookAt", [0, 0, 0]);
  near(cameraViewAim(intro(aimed, id), "end")!.camera, [40, 5, -3], "the camera stays");
  near(introCamerasOf(intro(aimed, id)).end.target, [-10, -20, -30], "kept as an offset from the point");
});

test("a camera turned stays where it is and looks the new way, as far", () => {
  const { document, id } = withIntro();
  const set = withCameraViewAim(document, id, "start", { camera: [0, 0, 20], lookAt: [0, 0, 0] });
  const turned = withCameraViewAim(set, id, "start", turnedAim(cameraViewAim(intro(set, id), "start")!, [-1, 0, 0]));
  near(cameraViewAim(intro(turned, id), "start")!.camera, [0, 0, 20], "it did not move");
  near(cameraViewAim(intro(turned, id), "start")!.lookAt, [-20, 0, 20], "20 m the new way");
  assert.deepEqual(introCamerasOf(intro(turned, id)).end, introCamerasOf(intro(set, id)).end);
});
