/**
 * The invisible walls and the death zones of a level with several sublayers.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { placeSublayer } from "../../core/bnzon/placeSublayer.ts";
import { floorAboveOf } from "../../core/bnzon/sublayer/floorAbove.ts";
import { float32Of } from "../../core/formats/byml/bymlNumbers.ts";
import { present } from "../support/present.ts";
import { COPY, modatoryText, sublayerText } from "../support/sublayerTexts.ts";

test("the level's world border, an invisible wall, is widened beyond every sublayer, and never narrowed by the next one", () => {
  const above = present(floorAboveOf(parseBnzon(modatoryText())));
  const borders = (patch: Pick<BnzonPatch, "operations">) =>
    patch.operations.flatMap((change) =>
      (change.operation === "setField" ? [{ field: change.field.join("."), before: float32Of(change.expected), after: float32Of(change.value) }] : []));
  const first = placeSublayer(parseBnzon(sublayerText([])), above, false);
  // The radius is 1250 m, as the one of the death zones. The game has 650 m.
  assert.deepEqual(borders(first.patch), [{ field: "Scale.X", before: 130, after: 250 }, { field: "Scale.Z", before: 130, after: 250 }]);
  // A wide floor needs more. The border goes 300 m farther than the farthest corner of its floor area, measured from
  // the axis of the border (−100, 100).
  const box = (scale: number[]) => ({ position: { X: 1000, Y: -100, Z: 0 }, scale: { X: scale[0], Y: scale[1], Z: scale[2] } });
  const wide = placeSublayer(
    parseBnzon(sublayerText([], { floorArea: box([60, 40, 80]), mapBorder: box([60, 40, 80]), landing: box([6, 2, 6]) })),
    first.floor,
    false,
  );
  const [border] = borders(wide.patch);
  assert.equal(border?.before, 250);
  const area = wide.patch.operations.find((operation) =>
    operation.operation === "copyObject" && operation.set.some(({ field }) => field.join(".") === "FloorIdx"));
  assert.ok(area?.operation === "copyObject" && area.moveTo !== null);
  assert.equal(border.after, Math.ceil((Math.hypot(area.moveTo[0] + 100, area.moveTo[2] - 100) + 500 + 300) / 5));
  // An element that is far out of the floor area counts too.
  const stray = placeSublayer(parseBnzon(sublayerText([{ ...COPY, moveTo: { X: 0, Y: 0, Z: 3000 } }])), above, true);
  const copy = stray.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "p1/a");
  assert.ok(copy?.operation === "copyObject" && copy.moveTo !== null);
  assert.equal(stray.floor.worldBorder, Math.ceil((Math.hypot(copy.moveTo[0] + 100, copy.moveTo[2] - 100) + 300) / 5));
  // Ten floors, each one farther in the same direction. Each exit is inside the border that its floor writes.
  let last = above;
  for (let floor = 0; floor < 10; floor++) {
    last = placeSublayer(parseBnzon(sublayerText([], { exit: { position: { X: 0, Y: -60, Z: 400 }, direction: 0, radius: 15 } })), last, false).floor;
    assert.ok(Math.hypot(last.exit.position[0] + 100, last.exit.position[2] - 100) + 300 <= last.worldBorder * 5, `floor ${floor}`);
  }
  assert.ok(last.worldBorder * 5 > 4000, "it followed them");
  // The next floor is already inside, so nothing changes.
  const next = placeSublayer(parseBnzon(sublayerText([])), { ...wide.floor, worldBorder: 2000 }, true);
  assert.deepEqual([borders(next.patch), next.floor.worldBorder], [[], 2000]);
});

test("a sublayer's own invisible wall and death zone: placed with it, joined to the floor above by a passage, the level's border left alone", () => {
  const above = present(floorAboveOf(parseBnzon(modatoryText())));
  const box = (position: number[], scale: number[]) => ({
    position: { X: position[0], Y: position[1], Z: position[2] },
    scale: { X: scale[0], Y: scale[1], Z: scale[2] },
  });
  const floor = { floorArea: box([0, -30, 0], [20, 20, 20]), mapBorder: box([0, -30, 0], [20, 20, 20]), landing: box([0, -60, 0], [6, 2, 6]) };
  // A ramp of 2000 m. The wall and the death zone are far on one side, and the death zone is 200 m under the exit,
  // which is at −60.
  const made = placeSublayer(
    parseBnzon(sublayerText([], { ...floor, worldWall: box([1000, 0, 0], [250, 60, 80]), deathZone: box([1000, -260, 0], [300, 5, 120]) })),
    above,
    false,
  );
  const area = (seed: string) => {
    const copy = made.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === `sublayer/${seed}`);
    assert.ok(copy?.operation === "copyObject" && copy.moveTo !== null, seed);
    const scale = ["X", "Y", "Z"].map((axis) => Number(float32Of(copy.set.find(({ field }) => field.join(".") === `Scale.${axis}`)?.value)?.toFixed(2)));
    return { fromMap: copy.fromMap, middle: copy.moveTo.map((value) => Number(value.toFixed(2))), scale };
  };
  // The wall goes down to the middle of the death zone. The author had stopped it at −300.
  assert.deepEqual(area("world-wall"), { fromMap: "LakeLevelStage", middle: [1265.8, -600, 174], scale: [250, 60, 80] });
  assert.deepEqual(area("death-zone"), { fromMap: "RaceLevelStage", middle: [1265.8, -860, 174], scale: [300, 5, 120] });
  // The passage is around the tunnel. It goes from above the ring of the exit above to under the arrival.
  assert.deepEqual(area("world-wall-passage"), { fromMap: "LakeLevelStage", middle: [265.8, -313.6, 174], scale: [8, 63.28, 8] });
  // The death zone (3000 × 1200 m) is under all of the wall (2500 × 800 m), so the wall needs no net.
  assert.ok(!made.patch.operations.some((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/world-wall-net"));
  // The border of the level does not change. The tube of the exit goes under the death zone, which is lower.
  assert.ok(!made.patch.operations.some((operation) => operation.operation === "setField"));
  assert.equal(made.floor.worldBorder, above.worldBorder);
  assert.equal(made.floor.bottom, -600 - 285 - 10);
  // A wall that left a tunnel outside is made wider to hold both of them. It also goes down to the middle of the
  // death zone.
  const small = placeSublayer(parseBnzon(sublayerText([], { ...floor, worldWall: box([0, 0, 0], [2, 2, 2]) })), above, true);
  const wall = small.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/world-wall");
  assert.ok(wall?.operation === "copyObject" && wall.moveTo !== null);
  assert.deepEqual(wall.moveTo.map((value) => Number(value.toFixed(2))), [285.8, -600 + (10 - 135) / 2, 179]);
  // A wall that is wider and deeper than its death zone has a net on all of its bottom. The tube of the exit goes
  // under this net.
  const beside = placeSublayer(
    parseBnzon(sublayerText([], { ...floor, worldWall: box([0, -200, 0], [100, 60, 100]), deathZone: box([20, -135, 0], [100, 5, 100]) })),
    above,
    false,
  );
  const net = beside.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/world-wall-net");
  assert.ok(net?.operation === "copyObject" && net.moveTo !== null);
  assert.deepEqual(net.moveTo.map((value) => Number(value.toFixed(2))), [265.8, -600 - 500, 174]);
  assert.equal(beside.floor.bottom, -600 - 500 - 10 - 10);
  // It is refused when the patch does not give the boxes of the floor.
  assert.throws(() => parseBnzon(sublayerText([], { deathZone: box([0, 0, 0], [1, 1, 1]) })), /floor boxes together/);
});
