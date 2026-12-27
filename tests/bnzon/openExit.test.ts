/** The exit of a floor. The last floor has a plug. An exit that goes through no ground has a stopper. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { placeSublayer } from "../../core/bnzon/placeSublayer.ts";
import { floorAboveOf } from "../../core/bnzon/sublayer/floorAbove.ts";
import { tunnelOperations } from "../../core/bnzon/tunnels/tunnelOperations.ts";
import { float32Of } from "../../core/formats/byml/bymlNumbers.ts";
import { dataNumber } from "../../core/formats/numbers.ts";
import { mapVector } from "../../core/geometry/vector3.ts";
import { present } from "../support/present.ts";
import { modatoryText, sublayerText } from "../support/sublayerTexts.ts";

test("the patcher makes a game layer's declared exit: plugged when last (no peg, no zones), open with its peg otherwise", () => {
  const exit = { position: { X: 265.8, Y: -27.2, Z: 174 }, direction: 17.8, radius: 15 };
  const layer = parseBnzon(sublayerText([], { kind: undefined, arrival: undefined, exit, map: "RaceLevelStage", scenario: 3 }));
  const plugged = tunnelOperations(layer, true);
  assert.deepEqual(plugged.map((operation) => operation.operation), ["addVoxelPiece", "addVoxelPiece", "addVoxelPiece", "setDataValue", "addVoxelPiece"]);
  const plug = plugged[4];
  assert.ok(plug?.operation === "addVoxelPiece" && plug.source.kind === "shapes");
  assert.match(plug.name, /^Kg[0-9a-z]+_TunnelOutPlug$/);
  assert.deepEqual(plug.scenarios, [3]);
  assert.equal(plug.position[1], -27.2 - 8, "the plug closes the tube's top 8 m");
  const tube = plugged[0];
  assert.ok(tube?.operation === "addVoxelPiece");
  assert.equal(tube.position[1], -600, "the tube goes down under the death area");
  const open = tunnelOperations(layer, false).map((operation) => operation.operation);
  assert.deepEqual(open, [
    "addVoxelPiece",
    "addVoxelPiece",
    "addVoxelPiece",
    "setDataValue",
    "copySwitch",
    "copyObject",
    "copyObject",
    "copyObject",
    "useEnvironmentProfile",
    "copyObject",
  ]);
  // Nothing closes the open tube. The last operation is its mood, which is an area around the tube with the dark
  // mood.
  const mood = tunnelOperations(layer, false).at(-1);
  assert.ok(mood?.operation === "copyObject" && mood.fromMap === "BranchLevelStage");
  // The zone goes from 15 m under the ring (−27.2) to 15 m above the end of the tube (−600). A camera near the tunnel
  // is not in it.
  assert.ok(layer.tunnels.exit !== null);
  assert.ok(mood.moveTo !== null);
  const moodHeight = present(float32Of(mood.set.find(({ field }) => field.join(".") === "Scale.Y")?.value)) * 10;
  const moodCentre = mood.moveTo[1];
  assert.ok(Math.abs(moodCentre + moodHeight / 2 - (-27.2 - 15)) < 0.01, "the mood ends 15 m under the ring");
  assert.ok(Math.abs(moodCentre - moodHeight / 2 - (-600 + 15)) < 0.01, "the mood begins 15 m above the tube's bottom");
  // Nothing is made for the exit of another map, for an arrival in a map of the game, or without a tunnel. There is
  // no recipe for them.
  const elsewhere = parseBnzon(sublayerText([], { kind: undefined, arrival: undefined, exit, map: "WildStage", scenario: 1 }));
  assert.throws(() => tunnelOperations(elsewhere, true), /only makes the Rhinodrome's/);
  const arriving = parseBnzon(sublayerText([], { kind: undefined, exit: undefined, map: "RaceLevelStage", scenario: 1 }));
  assert.throws(() => tunnelOperations(arriving, true), /arrival tunnel in a game map/);
  const none = parseBnzon(sublayerText([], { kind: undefined, arrival: undefined, exit: undefined, map: "RaceLevelStage", scenario: 1 }));
  assert.deepEqual(tunnelOperations(none, true), []);
});

test("the stopper of an open exit: a disc wider than its ring, flush with it", () => {
  // The stopper is ready, flush with the ring, under another Id than the plug's (the save keeps holes by Id).
  const above = present(floorAboveOf(parseBnzon(modatoryText())));
  assert.equal(placeSublayer(parseBnzon(sublayerText([])), above, true).stopper, null, "plugged");
  const { stopper } = placeSublayer(parseBnzon(sublayerText([])), above, false);
  assert.deepEqual([stopper?.piece.idSeed, stopper?.piece.position[1], stopper?.tube.position], ["sublayer-exit/stopper", -660 - 6.01, [305.8, -660, 184]]);
  // This disc opens the exit well in the game. It is wider than the ring (18.2 m) and 6 m high, with its middle on
  // the axis of the tube, and its cells have 1 m.
  const source = stopper?.piece.source;
  assert.ok(source?.kind === "solids" && source.solids.length === 1);
  const [disc] = source.solids;
  assert.deepEqual([disc?.form, disc?.size, source.cellSize, stopper?.piece.partsType], ["cylinder", [44, 6, 44], 1, "MapObjDefault"]);
  const { position } = present(stopper).piece;
  assert.deepEqual(mapVector(present(disc).center, (value, axis) => dataNumber(position[axis] + value)), [305.8, -663, 184]);
});
