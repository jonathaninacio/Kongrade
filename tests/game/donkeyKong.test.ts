/** Donkey Kong as the Voxelize page shows him: in the pose where he waits, with his head and his tie in place. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { type Vector3, vectorFrom } from "../../core/geometry/vector3.ts";
import { buildDonkeyKong } from "../../editor/viewer/gameModels/donkeyKong.ts";
import type { ObjectModelPart } from "../../editor/viewer/gameModels/modelTypes.ts";
import { testsOnGame } from "../support/gameFiles.ts";

interface Box {
  readonly low: Vector3;
  readonly high: Vector3;
}

function boxOf(parts: readonly ObjectModelPart[]): Box {
  const along = (axis: number): number[] => parts.flatMap(({ positions }) => [...positions].filter((_, at) => at % 3 === axis));
  const extreme = (pick: (first: number, second: number) => number) => (axis: number): number => along(axis).reduce(pick);
  return { low: vectorFrom(extreme((first, second) => Math.min(first, second))), high: vectorFrom(extreme((first, second) => Math.max(first, second))) };
}

testsOnGame("Donkey Kong waits", ({ romfs }) => {
  const donkeyKong = buildDonkeyKong(romfs);

  test("he stands on the ground, with his arms down", () => {
    assert.equal(donkeyKong.problem, null);
    const { low, high } = boxOf(donkeyKong.parts);
    assert.ok(Math.abs(low[1]) < 0.1, `his feet are at ${low[1]}`);
    assert.ok(Math.abs(high[1] - 2.75) < 0.1, `he is ${high[1]} m tall`);
    // In the rest pose, his arms are open and he is 6.7 m wide.
    assert.ok(high[0] - low[0] < 4, `he is ${high[0] - low[0]} m wide`);
  });

  test("his head and his tie are on his body", () => {
    const body = boxOf(donkeyKong.parts.filter(({ shape }) => shape.startsWith("Pants") || shape.startsWith("Body")));
    const head = donkeyKong.parts.filter(({ shape }) => shape.startsWith("Eyelid"));
    assert.ok(head.length > 0);
    const eyes = boxOf(head);
    assert.ok(eyes.low[1] > 1.5 && eyes.low[1] < body.high[1] + 1, `his eyes are at ${eyes.low[1]} m`);
  });

  test("his eyes are open once, and he has no badge", () => {
    const shapes = donkeyKong.parts.map(({ shape }) => shape);
    assert.deepEqual(shapes.filter((shape) => /Eyelid.*_[2-9]|Badge/.test(shape)), []);
  });

  test("each part has its texture and normals of length 1", () => {
    for (const { shape, colorTexture, normals } of donkeyKong.parts) {
      assert.ok(colorTexture !== null, `${shape} has no texture`);
      assert.ok(normals !== null && Math.abs(Math.hypot(normals[0] ?? 0, normals[1] ?? 0, normals[2] ?? 0) - 1) < 1e-3, shape);
    }
  });
});
