/** Where Donkey Kong stands on a model when the mouse points at it. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { standingPlace, turnToward } from "../../editor/viewer/gameModels/standingPlace.ts";

const NOTHING_UNDER = (): null => null;

test("he stands on a flat surface and on a slope that DK can walk on", () => {
  assert.deepEqual(standingPlace({ point: [1, 5, 2], normal: [0, 1, 0] }, NOTHING_UNDER), [1, 5, 2]);
  assert.deepEqual(standingPlace({ point: [1, 5, 2], normal: [0.6, 0.8, 0] }, NOTHING_UNDER), [1, 5, 2]);
});

test("in front of a wall, he stands at its foot, on what is there", () => {
  const asked: Vector3[] = [];
  const place = standingPlace({ point: [4, 6, 0], normal: [1, 0, 0] }, (from) => {
    asked.push(from);
    return 2;
  });
  assert.deepEqual(asked, [place.with(1, 6)]);
  assert.equal(place[1], 2);
  // His arms are 3.4 m wide: he is far enough from the wall.
  assert.ok(place[0] - 4 >= 1.7);
  assert.equal(standingPlace({ point: [4, 6, 0], normal: [1, 0, 0] }, NOTHING_UNDER)[1], 0);
});

test("under a ceiling, he stands right under the point", () => {
  assert.deepEqual(standingPlace({ point: [3, 8, 1], normal: [0, -1, 0] }, () => 1), [3, 1, 1]);
});

test("he faces the camera", () => {
  assert.equal(turnToward([0, 0, 0], [0, 10, 5]), 0);
  assert.equal(turnToward([0, 0, 0], [5, 10, 0]), Math.PI / 2);
});
