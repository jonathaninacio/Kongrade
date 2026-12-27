/**
 * The labels of the elements: how they look from the camera, and where they are.
 * They never cover each other, so each one can be clicked. They stay on the same side of their element when the view
 * zooms.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { labelAppearance, placeLabels, type WantedLabel } from "../../editor/viewer/screen/labelLayout.ts";
import type { ScreenPoint } from "../../editor/viewer/screen/screenTypes.ts";

const SIZE = { width: 24, height: 18 };
const AREA = { width: 800, height: 600 };
const CENTER = { x: 400, y: 300 };

function overlaps(a: ScreenPoint, b: ScreenPoint): boolean {
  return Math.abs(a.x - b.x) < SIZE.width && Math.abs(a.y - b.y) < SIZE.height;
}

test("a label alone keeps its wanted place (centred on it)", () => {
  assert.deepEqual(placeLabels([{ x: 100, y: 100, ...SIZE }], AREA), [{ x: 88, y: 91 }]);
});

test("labels wanting the same place never overlap, and line up outward from the middle of the view", () => {
  const wanted = Array.from({ length: 8 }, () => ({ x: 500, y: 300, ...SIZE }));
  const places = placeLabels(wanted, AREA).filter((place): place is ScreenPoint => place !== null);
  assert.equal(places.length, 8);
  for (const [index, place] of places.entries()) {
    for (const other of places.slice(index + 1)) {
      assert.ok(!overlaps(place, other), `${JSON.stringify(place)} and ${JSON.stringify(other)} overlap`);
    }
    assert.equal(place.y, 291, "they stay on their line (to the right of the middle)");
    if (index > 0) {
      assert.ok(place.x > (places[index - 1]?.x ?? 0), "each next one is farther out");
    }
  }
});

test("zooming (the picture stretches from the middle) keeps every label on the same side of its neighbours", () => {
  const offsets: [number, number][] = [[60, -20], [70, -15], [64, -30], [-80, 40], [-75, 50], [10, 90], [15, 95]];
  const at = (zoom: number): WantedLabel[] =>
    offsets.map(([dx, dy]) => ({ x: CENTER.x + dx * zoom, y: CENTER.y + dy * zoom, ...SIZE }));
  const before = placeLabels(at(1), AREA);
  const after = placeLabels(at(1.4), AREA);
  for (let first = 0; first < offsets.length; first++) {
    for (let second = first + 1; second < offsets.length; second++) {
      const [a, b, c, d] = [before[first], before[second], after[first], after[second]];
      assert.ok(a && b && c && d, "all shown");
      if (Math.abs(a.x - b.x) >= SIZE.width) {
        assert.equal(Math.sign(a.x - b.x), Math.sign(c.x - d.x), `labels ${first} and ${second} swapped sides`);
      }
      if (Math.abs(a.y - b.y) >= SIZE.height) {
        assert.equal(Math.sign(a.y - b.y), Math.sign(c.y - d.y), `labels ${first} and ${second} swapped top and bottom`);
      }
    }
  }
});

test("labels of different sizes do not overlap either", () => {
  const [big, dot] = placeLabels([{ x: 500, y: 300, width: 28, height: 18 }, { x: 500, y: 300, width: 8, height: 8 }], AREA);
  assert.ok(big !== null && big !== undefined && dot !== null && dot !== undefined);
  const apart = dot.x + 8 <= big.x || big.x + 28 <= dot.x || dot.y + 8 <= big.y || big.y + 18 <= dot.y;
  assert.ok(apart, `${JSON.stringify(big)} and ${JSON.stringify(dot)} overlap`);
});

test("labels go around the floating windows, so they can always be clicked", () => {
  const menu = { left: 300, top: 0, right: 500, bottom: 60 };
  // A label in the lower half that is under a window goes down until it is out of the window.
  const [place] = placeLabels([{ x: 400, y: 30, ...SIZE }], { ...AREA, blocked: [menu], center: { x: 400, y: 0 } });
  assert.ok(place !== null && place !== undefined && place.y >= 60, JSON.stringify(place));
});

test("labels shrink with their real distance to the camera, and become dots far away (never hidden)", () => {
  assert.deepEqual(labelAppearance(50), { kind: "label", scale: 1 });
  const smaller = labelAppearance(250);
  assert.ok(smaller.kind === "label" && smaller.scale < 1 && smaller.scale > 0.5, JSON.stringify(smaller));
  assert.deepEqual(labelAppearance(600), { kind: "dot" });
  assert.deepEqual(labelAppearance(50000), { kind: "dot" }, "however far");
});

test("labels stay inside the area, or are not shown", () => {
  const places = placeLabels([{ x: 12, y: 9, ...SIZE }, { x: 5000, y: 5000, ...SIZE }], AREA);
  const first = places[0];
  assert.ok(first !== null && first !== undefined && first.x >= 0 && first.y >= 0);
  assert.equal(places[1], null);
});
