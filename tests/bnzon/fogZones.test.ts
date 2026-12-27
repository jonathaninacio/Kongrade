/**
 * The mist of a level with several sublayers: each sublayer keeps its own.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { placeSublayer } from "../../core/bnzon/placeSublayer.ts";
import { type FloorAbove, floorAboveOf } from "../../core/bnzon/sublayer/floorAbove.ts";
import { turnPoint } from "../../core/bnzon/turnAround.ts";
import { float32Of } from "../../core/formats/byml/bymlNumbers.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { mapVector, type Vector3 } from "../../core/geometry/vector3.ts";
import { present } from "../support/present.ts";
import { modatoryText, sublayerText } from "../support/sublayerTexts.ts";

/** The zone of the game that every sublayer copies to be without fog. */
const FOG_ZONE = "51333239-b0e7-4fc2-907f-4f5729b4e971";

/** A box without fog. A size of 1 is 10 m wide. */
interface FogZone {
  readonly middle: Vector3;
  readonly size: Vector3;
  /** In degrees, around the vertical. */
  readonly turn: number;
}

const aboveFirst = (): FloorAbove => present(floorAboveOf(parseBnzon(modatoryText())));

/** A sublayer with one box without fog. */
function sublayerWith([x, y, z]: Vector3, [width, height, depth]: Vector3, changes: JsonObject = {}): BnzonPatch {
  const zone = {
    operation: "copyObject",
    fromMap: "LakeLevelStage",
    fromList: "AreaList",
    objectId: FOG_ZONE,
    idSeed: "p2/default-environment",
    moveTo: { X: x, Y: y, Z: z },
    set: { "Scale.X": { $f32: width }, "Scale.Y": { $f32: height }, "Scale.Z": { $f32: depth } },
  };
  return parseBnzon(sublayerText([zone], changes));
}

function zonesOf({ operations }: BnzonPatch): FogZone[] {
  return operations.flatMap((operation) => {
    if (operation.operation !== "copyObject" || operation.objectId !== FOG_ZONE || operation.moveTo === null) {
      return [];
    }
    const numberSet = (name: string): number => float32Of(operation.set.find(({ field }) => field.join(".") === name)?.value) ?? 0;
    const size: Vector3 = [numberSet("Scale.X"), numberSet("Scale.Y"), numberSet("Scale.Z")];
    return [{ middle: operation.moveTo, size, turn: numberSet("Rotate.Y") + (operation.turnY ?? 0) }];
  });
}

const distance = (a: Vector3, b: Vector3): number => Math.hypot(...mapVector(a, (value, axis) => value - b[axis]));

/**
 * The game looks at the zone whose middle is the nearest. A place has no fog when it is in the ball around that box.
 */
function hasNoFog(zones: readonly FogZone[], place: Vector3): boolean {
  const nearest = zones.reduce((best, zone) => (distance(zone.middle, place) < distance(best.middle, place) ? zone : best));
  const inBox = turnPoint(mapVector(place, (value, axis) => value - nearest.middle[axis]), [0, 0, 0], -nearest.turn);
  // The corners of the box are on the ball itself.
  return Math.hypot(...mapVector(inBox, (value, axis) => value / (nearest.size[axis] * 5))) <= 1.0005;
}

test("two floors whose fog zones are far apart: each gets a twin over the middle of the other, so its own zone is the nearest in all of it", () => {
  // The box of the first is 1500 × 300 × 300 m, with its middle 550 m from the arrival. The floor below is 200 m wide.
  const wide = placeSublayer(sublayerWith([550, 100, 0], [383.76, 36, 76.75]), aboveFirst(), false);
  const small = sublayerWith([0, 0, 0], [51.17, 36, 51.17], { name: "Below", idNamespace: "test/below" });
  const below = placeSublayer(small, wide.floor, true);
  const [own, under] = [zonesOf(wide.patch), zonesOf(below.patch)];
  assert.deepEqual([own.length, under.length, below.floor.fogZones.length], [1, 2, 2], "the small floor needs no twin over the wide one");

  const [wideZone, smallZone] = [present(own[0]), present(under.at(-1))];
  const places = placesOfBox(wideZone);
  assert.deepEqual(places.filter((place) => !hasNoFog([...own, ...under], place)), []);
  assert.ok(places.some((place) => !hasNoFog([wideZone, smallZone], place)), "without the twin, some of them have fog");
});

/** Places in the wide box, from 90 m under its middle. The lowest ones are nearer to the zone of the floor below. */
function placesOfBox({ middle, turn }: FogZone): Vector3[] {
  const places: Vector3[] = [];
  for (let x = -750; x <= 750; x += 125) {
    for (let z = -150; z <= 150; z += 75) {
      const turned = turnPoint([x, 0, z], [0, 0, 0], turn);
      places.push(...[-90, 0, 150].map((y): Vector3 => [middle[0] + turned[0], middle[1] + y, middle[2] + turned[2]]));
    }
  }
  return places;
}

test("sublayers of the usual form, one under the other, need no twin", () => {
  // The arrival is 200 m above the exit and 120 m beside it, and the box is between them.
  const usual = (name: string): BnzonPatch =>
    sublayerWith([-60, -100, 0], [76.75, 36, 76.75], {
      name,
      idNamespace: `test/${name}`,
      arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 270, radius: 15 },
      exit: { position: { X: -120, Y: -200, Z: 0 }, direction: 270, radius: 15 },
    });
  const first = placeSublayer(usual("First"), aboveFirst(), false);
  const second = placeSublayer(usual("Second"), first.floor, true);
  assert.deepEqual([zonesOf(first.patch).length, zonesOf(second.patch).length, second.floor.fogZones.length], [1, 1, 2]);
});
