/**
 * The bumps, the round edges and the sides of the blocks of an author.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { buildSolidPiece } from "../../core/voxel/solids/buildSolidPiece.ts";
import { readSolidRelief } from "../../core/voxel/solids/readSolidRelief.ts";
import { distanceToSolid, reliefWeight, solidBounds } from "../../core/voxel/solids/solidDistance.ts";
import { RELIEF_NOISES, reliefNoise } from "../../core/voxel/solids/solidNoise.ts";
import type { Solid } from "../../core/voxel/solids/solidTypes.ts";

const base: Solid = { form: "cube", effect: "write", center: [0, 0, 0], size: [10, 10, 10], rotation: [0, 0, 0], material: "Rock_Type_00" };

test("each noise (Value, Perlin, Worley) is the same each time, 0 to 1, smooth, and a seed changes its pattern", () => {
  for (const noise of RELIEF_NOISES) {
    const at: Vector3 = [3.3, -1.2, 7.9];
    assert.equal(reliefNoise(noise, at, 5, 7), reliefNoise(noise, at, 5, 7));
    assert.notEqual(reliefNoise(noise, at, 5, 7), reliefNoise(noise, at, 5, 8), noise);
    let low = Infinity;
    let high = -Infinity;
    for (let index = 0; index < 2000; index++) {
      const value = reliefNoise(noise, [index * 0.37, index * 0.11, -index * 0.23], 4, 3);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    assert.ok(low >= 0 && high <= 1 && high - low > 0.3, `${noise}: ${low} … ${high}`);
    assert.ok(Math.abs(reliefNoise(noise, [1, 1, 1], 4, 3) - reliefNoise(noise, [1.01, 1, 1], 4, 3)) < 0.05, `${noise}: no jumps`);
  }
});

test("Worley: pits at its cells' feature points, well under its average (cells)", () => {
  let low = Infinity;
  let total = 0;
  let count = 0;
  for (let x = 0; x < 1; x += 0.02) {
    for (let y = 0; y < 1; y += 0.02) {
      for (let z = 0; z < 1; z += 0.1) {
        const value = reliefNoise("worley", [x, y, z], 1, 5);
        low = Math.min(low, value);
        total += value;
        count++;
      }
    }
  }
  assert.ok(low < 0.6 * (total / count), `${low} against ${total / count}`);
});

test("a relief is centred on the surface: in and out by up to its strength (not thicker); the box grows by as much", () => {
  for (const noise of RELIEF_NOISES) {
    const rough: Solid = { ...base, relief: { noise, strength: 2, size: 3, seed: 1 } };
    const differences: number[] = [];
    for (let index = 0; index < 200; index++) {
      const point: Vector3 = [5, -4.5 + index * 0.045, -4 + index * 0.04];
      differences.push(distanceToSolid(point, base) - distanceToSolid(point, rough));
    }
    assert.ok(differences.every((value) => Math.abs(value) <= 2 + 1e-9), noise);
    assert.ok(differences.some((value) => value > 0.2) && differences.some((value) => value < -0.2), `${noise}: both in and out`);
    assert.deepEqual(solidBounds(rough).high, [7, 7, 7]);
    // The same piece made twice is the same. So Bake in the editor and the patcher agree.
    assert.deepEqual(buildSolidPiece([rough], 1).cellsByMaterial.get("Rock_Type_00"), buildSolidPiece([rough], 1).cellsByMaterial.get("Rock_Type_00"));
  }
});

test("a relief is read with its noise (absent: Perlin), an old \"layers\" ignored, and refused out of its limits", () => {
  assert.deepEqual(readSolidRelief({ strength: 1, size: 4, seed: 2 }, "r"), { noise: "perlin", strength: 1, size: 4, seed: 2 });
  assert.deepEqual(readSolidRelief({ noise: "worley", strength: 1, size: 4, seed: 2, layers: 3 }, "r"), { noise: "worley", strength: 1, size: 4, seed: 2 });
  assert.throws(() => readSolidRelief({ noise: "white", strength: 1, size: 4, seed: 2 }, "r"), /noise/);
});

test("round edges: the corner is cut round, the middle of a face stays", () => {
  const round: Solid = { ...base, rounding: 2 };
  assert.ok(Math.abs(distanceToSolid([5, 0, 0], round)) < 1e-9, "a face's middle stays");
  assert.ok(distanceToSolid([5, 5, 5], base) < 1e-9 && distanceToSolid([5, 5, 5], round) > 1, "the corner is gone");
});

test("a cylinder of n sides: a vertex towards +Z on its round edge, its sides' middles inside it (cos π/n)", () => {
  const hexagon: Solid = { ...base, form: "cylinder", sides: 6 };
  const round: Solid = { ...base, form: "cylinder" };
  assert.ok(Math.abs(distanceToSolid([0, 0, 5], hexagon)) < 1e-9, "a vertex at +Z, on the circle");
  const apothem = 5 * Math.cos(Math.PI / 6);
  const middle: Vector3 = [apothem * Math.sin(Math.PI / 6), 0, apothem * Math.cos(Math.PI / 6)];
  assert.ok(Math.abs(distanceToSolid(middle, hexagon)) < 1e-9, "a side's middle on the hexagon");
  assert.ok(distanceToSolid(middle, round) < -0.5, "inside the round one");
  const pentagon: Solid = { ...base, form: "cylinder", sides: 5 };
  assert.ok(Math.abs(distanceToSolid([5 * Math.sin((2 * Math.PI) / 5), 0, 5 * Math.cos((2 * Math.PI) / 5)], pentagon)) < 1e-9, "its next vertex");
});

test("lower half only: no relief from the middle up, all of it at the bottom, growing smoothly between", () => {
  const all: Solid = { ...base, relief: { noise: "perlin", strength: 3, size: 3, seed: 4 } };
  const lower: Solid = { ...base, relief: { noise: "perlin", strength: 3, size: 3, seed: 4, lowerHalf: true } };
  for (const y of [4.5, 2, 0]) {
    assert.equal(distanceToSolid([5, y, 1.3], lower), distanceToSolid([5, y, 1.3], base), `smooth at ${y}`);
  }
  assert.equal(distanceToSolid([5, -5, 1.3], lower), distanceToSolid([5, -5, 1.3], all), "all at the bottom");
  assert.equal(reliefWeight({ lowerHalf: true }, -2.5, 5), 0.5);
  assert.equal(reliefWeight({}, 4, 5), 1);
  assert.equal(readSolidRelief({ strength: 1, size: 4, seed: 2, lowerHalf: true }, "r").lowerHalf, true);
  assert.throws(() => readSolidRelief({ strength: 1, size: 4, seed: 2, lowerHalf: "yes" }, "r"), /lowerHalf/);
});
