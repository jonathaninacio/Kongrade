/**
 * A waterfall of the game, copied into the real map of the Rhinodrome. It holds a rail that the water follows. The rail
 * is copied with it, moves and turns with it, and can have another shape.
 */

import assert from "node:assert/strict";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { axesAt, linkedObjects, objectAt, objectsAt } from "../support/jsonQuery.ts";
import { installedOnRace, madeRaceMap, objectsOfFirstScenario } from "../support/madeFiles.ts";

/**
 * A small waterfall of the Rhinodrome. Its rail goes down from (0.8, 32, 250.4) to (0.8, −4.2, 250.4), and its flow is
 * at −2.5.
 */
const FALL = "d20ea6b8-9fea-47ed-a152-9598b6454a23";

type Fall = { readonly nodes: readonly JsonObject[]; readonly edge: JsonObject; readonly railId: JsonValue | undefined };

/** The operation that copies the fall. */
const copyOfFall = (given: JsonObject): JsonObject => ({
  operation: "copyObject",
  fromMap: "RaceLevelStage",
  fromScenario: 1,
  fromList: "ObjectList",
  objectId: FALL,
  toMap: "RaceLevelStage",
  scenarios: [1],
  idSeed: "fall",
  ...given,
});

const fallsIn = (made: PatchResult): readonly JsonObject[] =>
  objectsOfFirstScenario(madeRaceMap(made)).filter((object) => object["UnitConfigName"] === "WaterVoxelFlow");

/** The rail of a fall: its points from the top to the bottom, and the edge that joins them. */
function railOf(fall: JsonObject | undefined): Fall {
  const [rail] = linkedObjects(fall, "WaterFlowGraphRail");
  return { nodes: objectsAt(rail, "Nodes"), edge: objectAt(rail, "Edges", 0), railId: rail?.["Id"] };
}

function near(actual: Vector3, expected: Vector3, what: string): void {
  assert.ok(
    expected.every((value, axis) => Math.abs(value - (actual[axis] ?? NaN)) < 1e-3),
    `${what}: ${actual.join(", ")} instead of ${expected.join(", ")}`,
  );
}

testOnGame("a waterfall is copied with a rail of its own", ({ romfs }) => {
  const falls = fallsIn(installedOnRace([copyOfFall({ moveTo: { X: 100, Y: 0, Z: 0 } })], romfs));
  const original = railOf(falls.find((fall) => fall["Id"] === FALL));
  const copy = railOf(falls.at(-1));
  const [top, bottom] = copy.nodes;
  // The rail moves as much as the flow, which goes from (0.8, −2.5, 250.4) to (100, 0, 0).
  near(axesAt(top, "Translate"), [100, 34.5, 0], "the top node");
  near(axesAt(bottom, "Translate"), [100, -1.7, 0], "the bottom node");
  near(axesAt(copy.edge, "ControlPoints", 0), [100, 34.5, 0], "the first control point");
  // The copy has its own identifiers, and its edge joins its own points.
  const [originalTop] = original.nodes;
  assert.notEqual(copy.railId, original.railId);
  assert.notEqual(top?.["Id"], originalTop?.["Id"]);
  assert.notEqual(top?.["Guid"], originalTop?.["Guid"]);
  assert.notEqual(copy.edge["Id"], original.edge["Id"]);
  assert.deepEqual([copy.edge["From"], copy.edge["To"]], [top?.["Guid"], bottom?.["Guid"]]);
  near(axesAt(originalTop, "Translate"), [0.8, 32, 250.4], "the top node of the game's fall");
});

testOnGame("a patch can shape the rail of a copied waterfall, from the place of the copy and before its turn", ({ romfs }) => {
  const shaped = copyOfFall({
    moveTo: { X: 100, Y: 0, Z: 0 },
    railPoints: { "Links.WaterFlowGraphRail.0": [{ X: 0, Y: 60, Z: 0 }, { X: 20, Y: 0, Z: 0 }] },
    turnY: 90,
  });
  const { nodes: [top, bottom], edge } = railOf(fallsIn(installedOnRace([shaped], romfs)).at(-1));
  near(axesAt(top, "Translate"), [100, 60, 0], "the top node");
  // 20 m along +X, turned by 90° around the vertical, is 20 m along -Z.
  near(axesAt(bottom, "Translate"), [100, 0, -20], "the bottom node");
  near(axesAt(edge, "ControlPoints", 0), [100, 60, 0], "the first control point");
  near(axesAt(edge, "ControlPoints", 1), [100, 0, -20], "the second control point");
});

testOnGame("a rail keeps the number of points of the game's rail", ({ romfs }) => {
  const threePoints = [{ X: 0, Y: 1, Z: 0 }, { X: 0, Y: 0, Z: 0 }, { X: 0, Y: 2, Z: 0 }];
  const wrong = copyOfFall({ moveTo: { X: 0, Y: 0, Z: 0 }, railPoints: { "Links.WaterFlowGraphRail.0": threePoints } });
  assert.throws(() => installedOnRace([wrong], romfs), /3 points .* 2 nodes/);
});
