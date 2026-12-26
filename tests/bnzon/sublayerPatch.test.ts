/**
 * A sublayer patch (`kind: "sublayer"`): it names no
 * map and no scenario, says where its two tunnels are (the arrival at 0, 0, 0), and its operations name no map. Applied
 * as a map patch, it is refused (the patcher places it); in Kongrade Patcher's list it is in the modatory mod's chain.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { SUBLAYER_MAP, type BnzonOperation } from "../../core/bnzon/bnzonTypes.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { chainMapOf } from "../../patcher/modLibrary.ts";
import { exitOperations, tunnelOperations } from "../../core/bnzon/patchTunnels.ts";
import { applyBnzonPatches } from "../../core/bnzon/applyPatches.ts";
import { floorAboveOf, placeSublayer, returnCannonLanding, sublayerExitBottom } from "../../core/bnzon/placeSublayer.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";
import { turnPoint, turnRotation } from "../../core/bnzon/turnAround.ts";

const TUNNELS = {
  arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 0, radius: 15 },
  exit: { position: { X: 40, Y: -60, Z: 10 }, direction: 90, radius: 15 },
};

function sublayerText(operations: unknown[], changes: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "Kongrade Editor",
    name: "Cave",
    author: "Tester",
    idNamespace: "test/cave",
    kind: "sublayer",
    ...TUNNELS,
    operations,
    ...changes,
  });
}

const COPY = { operation: "copyObject", fromMap: "RaceLevelStage", fromList: "ObjectList", objectId: "a", idSeed: "p1/a", moveTo: { X: 1, Y: 2, Z: 3 } };

test("a sublayer patch is read: its tunnels, no map (the sublayer stand-in), its operations naming none", () => {
  const patch = parseBnzon(sublayerText([COPY, { operation: "addPreloadEntries", entries: ["Pack/Actor/Rock.pack"] }]));
  assert.equal(patch.kind, "sublayer");
  assert.equal(patch.map, SUBLAYER_MAP);
  assert.deepEqual(patch.tunnels.exit, { position: [40, -60, 10], direction: 90, radius: 15 });
  const copy = patch.operations[0];
  assert.ok(copy?.operation === "copyObject");
  assert.equal(copy.toMap, SUBLAYER_MAP);
  assert.equal(copy.fromMap, "RaceLevelStage", "it still copies from a game map");
});

test("a map patch is still a map patch when it does not say (kind and tunnels absent)", () => {
  const text = sublayerText([], { kind: undefined, arrival: undefined, exit: undefined, map: "RaceLevelStage", scenario: 1 });
  const patch = parseBnzon(text);
  assert.equal(patch.kind, "map");
  assert.deepEqual(patch.tunnels, { arrival: null, exit: null });
  // A game layer may declare a tunnel (the modatory mod's exit), in its map's places: the patcher makes it.
  const exit = { position: { X: 5, Y: -90, Z: 7 }, direction: 45, radius: 15 };
  assert.deepEqual(parseBnzon(text.replace('"operations"', `"exit":${JSON.stringify(exit)},"operations"`)).tunnels.exit, { position: [5, -90, 7], direction: 45, radius: 15 });
});

test("what a sublayer patch may not say: a map, a scenario, an operation's map, a tunnel wrong", () => {
  assert.throws(() => parseBnzon(sublayerText([], { map: "RaceLevelStage" })), /names no map and no scenario/);
  assert.throws(() => parseBnzon(sublayerText([], { scenario: 1 })), /names no map and no scenario/);
  assert.throws(() => parseBnzon(sublayerText([{ ...COPY, toMap: "RaceLevelStage" }])), /operations\[0\]\.toMap: an operation of a sublayer patch names no map/);
  assert.throws(() => parseBnzon(sublayerText([], { exit: undefined })), /patch\.exit must be an object/);
  assert.throws(() => parseBnzon(sublayerText([], { exit: { ...TUNNELS.exit, radius: 0 } })), /patch\.exit\.radius/);
  assert.throws(() => parseBnzon(sublayerText([], { arrival: { ...TUNNELS.arrival, position: { X: 1, Y: 0, Z: 0 } } })), /relative to its arrival tunnel/);
  assert.throws(() => parseBnzon(sublayerText([], { kind: "floor" })), /patch\.kind/);
});

test("a sublayer patch says its layers' names (at most one per layer); a return cannon is a sublayer's only", () => {
  assert.deepEqual(parseBnzon(sublayerText([], { layerCount: 2, sublayerNames: ["Cave", "Grotto"] })).sublayerNames, ["Cave", "Grotto"]);
  assert.deepEqual(parseBnzon(sublayerText([])).sublayerNames, []);
  assert.throws(() => parseBnzon(sublayerText([], { sublayerNames: ["A", "B"] })), /gives 2 names for 1 layer/);
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };
  const read = parseBnzon(sublayerText([cannon])).operations[0];
  assert.ok(read?.operation === "addReturnCannon");
  assert.deepEqual(read.position, [5, -20, 0]);
  const asMap = sublayerText([{ ...cannon, map: "RaceLevelStage" }], { kind: undefined, arrival: undefined, exit: undefined, map: "RaceLevelStage", scenario: 1 });
  assert.throws(() => parseBnzon(asMap), /belongs to a sublayer patch/);
});

const MODATORY_EXIT = { position: { X: 265.8, Y: -27.2, Z: 174 }, direction: 0, radius: 15 };
const modatoryText = (): string =>
  sublayerText([], { kind: undefined, arrival: undefined, exit: MODATORY_EXIT, map: "RaceLevelStage", scenario: 3, name: "Exit", idNamespace: "test/exit", risky: true });

test("a sublayer is placed under the floor above: moved under its tube, its floor, death zone, exit and return cannon made", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()));
  assert.ok(above !== null);
  assert.deepEqual([above.floor, above.bottom, above.scenario], [1100, -600, 3]);
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };
  const sublayer = parseBnzon(sublayerText([COPY, cannon, { operation: "addPreloadEntries", entries: ["Pack/Actor/Rock.pack"] }]));
  const { patch, floor } = placeSublayer(sublayer, above, true);
  assert.equal(patch.kind, "map");
  assert.equal(patch.map, "RaceLevelStage");
  assert.deepEqual(patch.tunnels, { arrival: null, exit: null });
  // The sublayer's own operations come after the made ones (its floor declared before its bananas).
  const copy = patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "p1/a");
  assert.ok(copy?.operation === "copyObject");
  assert.deepEqual([copy.toMap, copy.scenarios, copy.moveTo], ["RaceLevelStage", [3], [265.8 + 1, -600 + 2, 174 + 3]]);
  // The next floor: its number, its exit moved with it, its tube down under its death zone.
  assert.equal(floor.floor, 1101);
  assert.deepEqual(floor.exit.position, [265.8 + 40, -660, 174 + 10]);
  assert.equal(floor.bottom, sublayerExitBottom(-660));
  // The return cannon: the Lagoon's, at its place, landing on the rim of the exit above (behind its arrow: −Z for 0°).
  const cannonCopy = patch.operations.find((operation) => operation.operation === "copyObject" && operation.fromMap === "LakeLevelStage" && operation.toList === "ObjectList");
  assert.ok(cannonCopy?.operation === "copyObject");
  assert.deepEqual(cannonCopy.moveTo, [270.8, -620, 174]);
  assert.deepEqual(returnCannonLanding({ ...MODATORY_EXIT, position: [265.8, -27.2, 174] }), [265.8, -27.2, 156.5]);
  const names = patch.operations.map((operation) => operation.operation);
  assert.equal(names.filter((name) => name === "setDataValue").length, 0, "the Seal material is the modatory mod's to add");
  const deathZone = patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/death-zone");
  assert.ok(deathZone?.operation === "copyObject");
  assert.deepEqual(deathZone.moveTo, [305.8, -660 - 75, 184]);
  // Plugged (the last floor): a plug, no peg.
  assert.ok(patch.operations.some((operation) => operation.operation === "addVoxelPiece" && operation.name.endsWith("_TunnelOutPlug")));
  assert.ok(!names.includes("copySwitch"));
  assert.ok(placeSublayer(sublayer, above, false).patch.operations.some((operation) => operation.operation === "copySwitch"), "open: its peg's saved switch");
});

test("the level's world border, an invisible wall, is widened beyond every sublayer, and never narrowed by the next one", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const borders = (patch: { readonly operations: readonly { readonly operation: string }[] }) =>
    patch.operations.flatMap((operation) => {
      const change = operation as { operation: string; objectId?: string; field?: readonly string[]; expected?: { bytes: Uint8Array }; value?: { bytes: Uint8Array } };
      return change.operation === "setField" ? [[change.field?.join("."), Buffer.from(change.expected!.bytes).readFloatLE(0), Buffer.from(change.value!.bytes).readFloatLE(0)]] : [];
    });
  const first = placeSublayer(parseBnzon(sublayerText([])), above, false);
  // 1250 m of radius, as wide as the death zones, instead of the game's 650 m.
  assert.deepEqual(borders(first.patch), [["Scale.X", 130, 250], ["Scale.Z", 130, 250]]);
  // A wide floor needs more: its floor area's farthest corner, from the border's axis (-100, 100), and 300 m more.
  const box = (scale: number[]) => ({ position: { X: 1000, Y: -100, Z: 0 }, scale: { X: scale[0], Y: scale[1], Z: scale[2] } });
  const wide = placeSublayer(parseBnzon(sublayerText([], { floorArea: box([60, 40, 80]), mapBorder: box([60, 40, 80]), landing: box([6, 2, 6]) })), first.floor, false);
  const [[, before, after] = []] = borders(wide.patch) as number[][];
  assert.equal(before, 250);
  const area = wide.patch.operations.find((operation) => operation.operation === "copyObject" && operation.set.some(({ field }) => field.join(".") === "FloorIdx"));
  assert.ok(area?.operation === "copyObject" && area.moveTo !== null);
  assert.equal(after, Math.ceil((Math.hypot(area.moveTo[0] + 100, area.moveTo[2] - 100) + 500 + 300) / 5));
  // An element far out of its floor area counts too.
  const stray = placeSublayer(parseBnzon(sublayerText([{ ...COPY, moveTo: { X: 0, Y: 0, Z: 3000 } }])), above, true);
  const copy = stray.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "p1/a");
  assert.ok(copy?.operation === "copyObject" && copy.moveTo !== null);
  assert.equal(stray.floor.worldBorder, Math.ceil((Math.hypot(copy.moveTo[0] + 100, copy.moveTo[2] - 100) + 300) / 5));
  // Ten floors that all go the same way: each exit stays inside the border its floor writes.
  let last = above;
  for (let floor = 0; floor < 10; floor++) {
    last = placeSublayer(parseBnzon(sublayerText([], { exit: { position: { X: 0, Y: -60, Z: 400 }, direction: 0, radius: 15 } })), last, false).floor;
    assert.ok(Math.hypot(last.exit.position[0] + 100, last.exit.position[2] - 100) + 300 <= last.worldBorder * 5, `floor ${floor}`);
  }
  assert.ok(last.worldBorder * 5 > 4000, "it followed them");
  // The next one is inside already: nothing to change.
  const next = placeSublayer(parseBnzon(sublayerText([])), { ...wide.floor, worldBorder: 2000 }, true);
  assert.deepEqual([borders(next.patch), next.floor.worldBorder], [[], 2000]);
});

test("a sublayer's own invisible wall and death zone: placed with it, joined to the floor above by a passage, the level's border left alone", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const box = (position: number[], scale: number[]) => ({ position: { X: position[0], Y: position[1], Z: position[2] }, scale: { X: scale[0], Y: scale[1], Z: scale[2] } });
  const floor = { floorArea: box([0, -30, 0], [20, 20, 20]), mapBorder: box([0, -30, 0], [20, 20, 20]), landing: box([0, -60, 0], [6, 2, 6]) };
  // A ramp of 2000 m: the wall and the death zone far to one side, the zone 200 m under the exit (at -60).
  const made = placeSublayer(parseBnzon(sublayerText([], { ...floor, worldWall: box([1000, 0, 0], [250, 60, 80]), deathZone: box([1000, -260, 0], [300, 5, 120]) })), above, false);
  const area = (seed: string) => {
    const copy = made.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === `sublayer/${seed}`);
    assert.ok(copy?.operation === "copyObject" && copy.moveTo !== null, seed);
    const scale = ["X", "Y", "Z"].map((axis) => Number(copy.set.find(({ field }) => field.join(".") === `Scale.${axis}`)?.value === undefined ? NaN : Buffer.from((copy.set.find(({ field }) => field.join(".") === `Scale.${axis}`)!.value as { bytes: Uint8Array }).bytes).readFloatLE(0)).toFixed(2));
    return { fromMap: copy.fromMap, middle: copy.moveTo.map((value) => Number(value.toFixed(2))), scale: scale.map(Number) };
  };
  // The wall: down to the middle of the death zone (its author's stopped at -300).
  assert.deepEqual(area("world-wall"), { fromMap: "LakeLevelStage", middle: [1265.8, -600, 174], scale: [250, 60, 80] });
  assert.deepEqual(area("death-zone"), { fromMap: "RaceLevelStage", middle: [1265.8, -860, 174], scale: [300, 5, 120] });
  // The passage: around the tunnel, from above the ring of the exit above to under the arrival.
  assert.deepEqual(area("world-wall-passage"), { fromMap: "LakeLevelStage", middle: [265.8, -313.6, 174], scale: [8, 63.28, 8] });
  // The death zone (3000 x 1200 m) is under all of the wall (2500 x 800 m): no net needed.
  assert.ok(!made.patch.operations.some((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/world-wall-net"));
  // The level's own border is not touched, and the exit's tube goes under the lower death zone.
  assert.ok(!made.patch.operations.some((operation) => operation.operation === "setField"));
  assert.equal(made.floor.worldBorder, above.worldBorder);
  assert.equal(made.floor.bottom, -600 - 285 - 10);
  // A wall that leaves out a tunnel is widened to hold both, and to the middle of the death zone.
  const small = placeSublayer(parseBnzon(sublayerText([], { ...floor, worldWall: box([0, 0, 0], [2, 2, 2]) })), above, true);
  const wall = small.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/world-wall");
  assert.ok(wall?.operation === "copyObject" && wall.moveTo !== null);
  assert.deepEqual(wall.moveTo.map((value) => Number(value.toFixed(2))), [285.8, -600 + (10 - 135) / 2, 179]);
  // A wall that goes past its death zone, and deeper: a net on all its bottom, the exit's tube under it.
  const beside = placeSublayer(parseBnzon(sublayerText([], { ...floor, worldWall: box([0, -200, 0], [100, 60, 100]), deathZone: box([20, -135, 0], [100, 5, 100]) })), above, false);
  const net = beside.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/world-wall-net");
  assert.ok(net?.operation === "copyObject" && net.moveTo !== null);
  assert.deepEqual(net.moveTo.map((value) => Number(value.toFixed(2))), [265.8, -600 - 500, 174]);
  assert.equal(beside.floor.bottom, -600 - 500 - 10 - 10);
  // Asked without the floor's boxes: refused.
  assert.throws(() => parseBnzon(sublayerText([], { deathZone: box([0, 0, 0], [1, 1, 1]) })), /floor boxes together/);
});

test("two floors whose fog zones are far apart sideways: each gets a twin over the other's middle, so its own zone is the nearest everywhere in it", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const fog = (position: number[], scale: number[]) => ({
    operation: "copyObject",
    fromMap: "LakeLevelStage",
    fromList: "AreaList",
    objectId: "51333239-b0e7-4fc2-907f-4f5729b4e971",
    idSeed: "p2/default-environment",
    moveTo: { X: position[0], Y: position[1], Z: position[2] },
    set: { "Scale.X": { $f32: scale[0] }, "Scale.Y": { $f32: scale[1] }, "Scale.Z": { $f32: scale[2] } },
  });
  type Zone = { at: readonly number[]; scale: number[]; turn: number };
  const zonesOf = (patch: { readonly operations: readonly BnzonOperation[] }): Zone[] =>
    patch.operations.flatMap((operation) => {
      if (operation.operation !== "copyObject" || operation.objectId !== "51333239-b0e7-4fc2-907f-4f5729b4e971" || operation.moveTo === null) {
        return [];
      }
      const real = (name: string): number => {
        const value = operation.set.find(({ field }) => field.join(".") === name)?.value;
        return value === undefined ? 0 : Buffer.from((value as { bytes: Uint8Array }).bytes).readFloatLE(0);
      };
      return [{ at: operation.moveTo, scale: ["X", "Y", "Z"].map((axis) => real(`Scale.${axis}`)), turn: real("Rotate.Y") + (operation.turnY ?? 0) }];
    });
  // Is `place` clear of fog: the ball of the nearest zone holds it (the rule seen in game).
  const clear = (zones: readonly Zone[], place: readonly number[]): boolean => {
    const far = (zone: Zone): number => Math.hypot(...zone.at.map((value, axis) => value - place[axis]!));
    const zone = zones.reduce((best, one) => (far(one) < far(best) ? one : best));
    const [x, y, z] = turnPoint([place[0]! - zone.at[0]!, place[1]! - zone.at[1]!, place[2]! - zone.at[2]!], [0, 0, 0], -zone.turn);
    return (x / (zone.scale[0]! * 5)) ** 2 + (y / (zone.scale[1]! * 5)) ** 2 + (z / (zone.scale[2]! * 5)) ** 2 <= 1.001; // The box's corners are on the ball itself.
  };
  // A wide sublayer: a box of 1500 x 300 x 300 m whose middle is 550 m from the arrival; the floor below, 200 m wide.
  const wide = placeSublayer(parseBnzon(sublayerText([fog([550, 100, 0], [383.76, 36, 76.75])])), above, false);
  const below = placeSublayer(parseBnzon(sublayerText([fog([0, 0, 0], [51.17, 36, 51.17])], { name: "Below", idNamespace: "test/below" })), wide.floor, true);
  const [own, under] = [zonesOf(wide.patch), zonesOf(below.patch)];
  assert.deepEqual([own.length, under.length, below.floor.fogZones.length], [1, 2, 2], "the wide floor's twin; the small one needs none");
  const zones = [...own, ...under];
  const middle = own[0]!;
  // Every place of the wide box, from 30 m above the middle between the two floors: fog came back on some without the twin.
  let before = 0;
  for (let x = -750; x <= 750; x += 125) {
    for (let z = -150; z <= 150; z += 75) {
      for (const y of [-90, 0, 150]) {
        const [px, , pz] = turnPoint([x, 0, z], [0, 0, 0], middle.turn);
        const place = [middle.at[0]! + px, middle.at[1]! + y, middle.at[2]! + pz];
        before += clear([own[0]!, under.at(-1)!], place) ? 0 : 1;
        assert.ok(clear(zones, place), `${x}, ${y}, ${z}`);
      }
    }
  }
  assert.ok(before > 0);
  // A stack of new sublayers (arrival 200 m above the exit, 120 m beside it, the mood's box between them): no twin.
  const tunnels = { arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 270, radius: 15 }, exit: { position: { X: -120, Y: -200, Z: 0 }, direction: 270, radius: 15 } };
  const usual = (name: string) => parseBnzon(sublayerText([fog([-60, -100, 0], [76.75, 36, 76.75])], { name, idNamespace: `test/${name}`, ...tunnels }));
  const first = placeSublayer(usual("First"), above, false);
  const second = placeSublayer(usual("Second"), first.floor, true);
  assert.deepEqual([zonesOf(first.patch).length, zonesOf(second.patch).length, second.floor.fogZones.length], [1, 1, 2]);
});

test("a sublayer patch is not applied as a map patch: the patcher places it", () => {
  const patch = parseBnzon(sublayerText([]));
  assert.throws(() => applyBnzonPatch(patch, {} as never), /is a sublayer mod/);
});

test("in the patcher's list, a sublayer mod is in the modatory mod's chain", () => {
  const modatory = { patch: { map: "RaceLevelStage" }, sha256: "" } as never;
  assert.equal(chainMapOf(SUBLAYER_MAP, modatory), "RaceLevelStage");
  assert.equal(chainMapOf(SUBLAYER_MAP, null), SUBLAYER_MAP);
  assert.equal(chainMapOf("OtherStage", modatory), "OtherStage");
});

test("a floor above in every scenario: its tunnel and the sublayer under it are made in each", () => {
  const modatory = parseBnzon(sublayerText([], { kind: undefined, arrival: undefined, exit: MODATORY_EXIT, map: "RaceLevelStage", scenario: [3, 1, 2], name: "Exit", idNamespace: "test/exit", risky: true }));
  const above = floorAboveOf(modatory);
  assert.ok(above !== null);
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };
  const first = placeSublayer(parseBnzon(sublayerText([COPY, cannon])), above, false);
  const second = placeSublayer(parseBnzon(sublayerText([COPY])), first.floor, true);
  for (const operations of [tunnelOperations(modatory, false), first.patch.operations, second.patch.operations]) {
    const placed = operations.filter((operation) => "scenarios" in operation);
    assert.ok(placed.length > 0);
    assert.deepEqual([...new Set(placed.map((operation) => String((operation as { scenarios: unknown }).scenarios)))], ["1,2,3"]);
  }
});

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
  assert.deepEqual(open, ["addVoxelPiece", "addVoxelPiece", "addVoxelPiece", "setDataValue", "copySwitch", "copyObject", "copyObject", "copyObject", "useEnvironmentProfile", "copyObject"]);
  // Nothing in the open tube: a stone stopper there (tried 2026-12-23) made the hole's edges ugly, as a tube full in its middle had.
  // Its mood: the dark profile once, an area around the tube naming it.
  const mood = tunnelOperations(layer, false).at(-1);
  assert.ok(mood?.operation === "copyObject" && mood.fromMap === "BranchLevelStage");
  // From 15 m under the ring (−27.2) to 15 m above the tube's bottom (−600): a camera near the tunnel stays out of it.
  assert.ok(layer.tunnels.exit !== null);
  const written = exitOperations(layer.tunnels.exit, [3], "tunnel-out", "KgTest_TunnelOut", false).at(-1) as { moveTo: { Y: number }; set: { "Scale.Y": { $f32: number } } };
  const moodHeight = written.set["Scale.Y"].$f32 * 10;
  const moodCentre = written.moveTo.Y;
  assert.ok(Math.abs(moodCentre + moodHeight / 2 - (-27.2 - 15)) < 0.01, "the mood ends 15 m under the ring");
  assert.ok(Math.abs(moodCentre - moodHeight / 2 - (-600 + 15)) < 0.01, "the mood begins 15 m above the tube's bottom");
  // No recipe yet: another map's exit, an arrival in a game map. None declared: nothing.
  const elsewhere = parseBnzon(sublayerText([], { kind: undefined, arrival: undefined, exit, map: "WildStage", scenario: 1 }));
  assert.throws(() => tunnelOperations(elsewhere, true), /only makes the Rhinodrome's/);
  const arriving = parseBnzon(sublayerText([], { kind: undefined, exit: undefined, map: "RaceLevelStage", scenario: 1 }));
  assert.throws(() => tunnelOperations(arriving, true), /arrival tunnel in a game map/);
  const none = parseBnzon(sublayerText([], { kind: undefined, arrival: undefined, exit: undefined, map: "RaceLevelStage", scenario: 1 }));
  assert.deepEqual(tunnelOperations(none, true), []);
});

test("in game files: the modatory mod then two sublayers apply, the first exits open, the last plugged", (context) => {
  const opened = openConfiguredRomfs();
  if ("skipReason" in opened) {
    context.skip(opened.skipReason);
    return;
  }
  // The real exit faces 17.8°: the sublayers are turned (their arrival faces 0°).
  const modatory = parseBnzon(modatoryText().replace('"direction":0', '"direction":17.8'));
  assert.equal(modatory.tunnels.exit?.direction, 17.8);
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };
  const environment = {
    operation: "copyObject",
    fromMap: "LakeLevelStage",
    fromList: "AreaList",
    objectId: "51333239-b0e7-4fc2-907f-4f5729b4e971",
    idSeed: "p3/default-environment",
    moveTo: { X: -60, Y: -100, Z: 0 },
    set: { "Scale.X": { $f32: 30 }, "Scale.Y": { $f32: 30 }, "Scale.Z": { $f32: 30 } },
  };
  // A banana of the Lagoon, a new collectable of the cave's floor (1101), saved, named in French apart.
  const banana = {
    operation: "addBanana",
    fromMap: "LakeLevelStage",
    copyOf: "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb",
    idSeed: "p4/banana",
    moveTo: { X: 10, Y: -30, Z: 0 },
    name: "Deep down",
    names: { EUfr: "Tout en bas" },
    saveData: true,
    set: { "Rotate.X": { $f32: 0 }, "Rotate.Y": { $f32: 0 }, "Rotate.Z": { $f32: 0 } },
  };
  const cave = parseBnzon(sublayerText([cannon, environment, banana]));
  const grotto = parseBnzon(sublayerText([], { name: "Grotto", idNamespace: "test/grotto" }));
  const mods = [modatory, cave, grotto].map((patch) => ({ name: patch.name, patch, assets: new Map<string, Uint8Array>() }));
  const result = applyBnzonPatches(mods, opened.romfs);
  assert.ok(result.files.has("StageData/RaceLevelStage.alsarc.zs"));
  assert.deepEqual(result.mods.map(({ name }) => name), ["Exit", "Cave", "Grotto"]);
  assert.ok(result.files.has("BananamondInfoList.alsarc.zs") && result.files.has("GameData/GameDataList.Product.320.byml.zs"), "the banana's line and save cases");
  // A sublayer with no floor above it is refused, saying why.
  assert.throws(() => applyBnzonPatches([mods[1]!], opened.romfs), /no mod before it makes a floor/);
});

test("an open exit with no ground in its ring is closed with a stopper for its peg to dig through; with ground, or plugged, it never is", (context) => {
  const opened = openConfiguredRomfs();
  if ("skipReason" in opened) {
    context.skip(opened.skipReason);
    return;
  }
  // Placed: the stopper is ready, flush with the ring, under another Id than the plug's (the save keeps holes by Id).
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  assert.equal(placeSublayer(parseBnzon(sublayerText([])), above, true).stopper, null, "plugged");
  const { stopper } = placeSublayer(parseBnzon(sublayerText([])), above, false);
  assert.deepEqual([stopper?.piece.idSeed, stopper?.piece.position[1], stopper?.tube.position], ["sublayer-exit/stopper", -660 - 6.01, [305.8, -660, 184]]);
  // The disc that opened cleanly in game: wider than the ring (18.2 m), 6 m high, its middle on the tube's axis, 1 m cells.
  const source = stopper?.piece.source;
  assert.ok(source?.kind === "solids" && source.solids.length === 1);
  const [disc] = source.solids;
  assert.deepEqual([disc?.form, disc?.size, source.cellSize, stopper?.piece.partsType], ["cylinder", [44, 6, 44], 1, "MapObjDefault"]);
  assert.deepEqual([0, 1, 2].map((axis) => +(stopper!.piece.position[axis as 0]! + disc!.center[axis as 0]!).toFixed(3)), [305.8, -663, 184]);
  // Its ground: a slab whose top is at the exit's ring (40, −60, 10), or 60 m away from it.
  const slab = (x: number): object => ({
    operation: "addVoxelPiece",
    name: "KgCave_slab",
    partsType: "MapObjDefault80cm",
    position: { X: x, Y: -64, Z: 0 },
    rotationY: 0,
    idSeed: "p5/slab",
    shapes: [{ shape: "box", minimum: { X: 0, Y: 0, Z: 0 }, maximum: { X: 30, Y: 4, Z: 30 }, material: "Rock_Type_00" }],
  });
  const modatory = parseBnzon(modatoryText());
  const last = parseBnzon(sublayerText([], { name: "Grotto", idNamespace: "test/grotto" }));
  const stoppers = (operations: object[], after: boolean): string[] => {
    const cave = parseBnzon(sublayerText(operations));
    const mods = [modatory, cave, ...(after ? [last] : [])].map((patch) => ({ name: patch.name, patch, assets: new Map<string, Uint8Array>() }));
    return [...applyBnzonPatches(mods, opened.romfs).files.keys()].filter((path) => path.startsWith("Voxel/Geometry/") && path.includes("Stopper"));
  };
  assert.equal(stoppers([slab(90)], true).length, 1, "off the land");
  assert.deepEqual(stoppers([slab(25)], true), [], "on the land: the accepted entrance, nothing added");
  assert.deepEqual(stoppers([slab(90)], false), [], "the last floor: its plug");
});

test("turning around the vertical: a point around a centre, a game rotation (Z, Y, X) composed, a pure turn kept exact", () => {
  assert.deepEqual(turnPoint([10, 5, 0], [0, 0, 0], 90), [0, 5, -10], "the direction 90° (+X) turned by 90° is 180° (−Z)");
  assert.deepEqual(turnRotation([0, 350, 0], 20), [0, 10, 0]);
  // Turned, then turned back: the same rotation (to 1/10000 of a degree).
  const there = turnRotation([30, 40, 50], 75);
  const back = turnRotation(there, -75);
  back.forEach((value, index) => assert.ok(Math.abs(value - [30, 40, 50][index]!) < 1e-3, `${back}`));
});

test("a sublayer is turned so that its arrival faces as the exit above: places, turns, its exit and death zone with it", () => {
  // The exit above faces 90°, the arrival 0°: the sublayer turns by 90°.
  const above = { map: "RaceLevelStage", scenario: 3, scenarios: [3], floor: 1100, floorIndex: 1, exit: { position: [100, -27, 50] as const, direction: 90, radius: 15 }, bottom: -600, worldBorder: 130, fogZones: [] };
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 0, Y: -20, Z: 10 }, rotationY: 90 };
  const sublayer = parseBnzon(sublayerText([COPY, cannon]));
  const { patch, floor } = placeSublayer(sublayer, above, true);
  const copy = patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "p1/a");
  assert.ok(copy?.operation === "copyObject");
  // (1, 2, 3) turned by 90°: (3, 2, −1); then moved under the tube above.
  assert.deepEqual(copy.moveTo, [103, -598, 49]);
  assert.equal(copy.turnY, 90);
  // The exit (40, −60, 10), facing 90°: (10, −60, −40), facing 180°.
  assert.deepEqual(floor.exit.position, [110, -660, 10]);
  assert.equal(floor.exit.direction, 180);
  const made = patch.operations.find((operation) => operation.operation === "copyObject" && operation.fromMap === "LakeLevelStage" && operation.toList === "ObjectList");
  assert.ok(made?.operation === "copyObject");
  assert.deepEqual(made.moveTo, [110, -620, 50]);
});

test("a placed sublayer is a floor of its level: its floor area (the level's own, next index), map border, banana line, intro and landing", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const boxes = {
    mapBorder: { position: { X: 0, Y: -30, Z: 0 }, scale: { X: 20, Y: 8, Z: 20 } },
    floorArea: { position: { X: 0, Y: -30, Z: 0 }, scale: { X: 20, Y: 6, Z: 20 } },
    landing: { position: { X: 0, Y: -50, Z: 0 }, scale: { X: 6, Y: 2, Z: 6 } },
  };
  const first = placeSublayer(parseBnzon(sublayerText([], boxes)), above, false);
  const second = placeSublayer(parseBnzon(sublayerText([], { idNamespace: "test/grotto" })), first.floor, true);
  assert.deepEqual([first.floor.floor, first.floor.floorIndex, second.floor.floor, second.floor.floorIndex], [1101, 2, 1102, 3]);
  const area = first.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-area");
  assert.ok(area?.operation === "copyObject");
  assert.equal(area.fromMap, "RaceLevelStage", "the level's own floor area: its music and environment");
  assert.deepEqual(area.moveTo, [265.8, -630, 174]);
  const line = first.patch.operations.find((operation) => operation.operation === "appendDataEntry");
  assert.ok(line?.operation === "appendDataEntry");
  // Given in part: refused.
  assert.throws(() => parseBnzon(sublayerText([], { landing: boxes.landing })), /gives its floor boxes together/);
});

test("a sublayer's cameras turn with it: a script's camera zone and an NPC's scene still show the same thing", () => {
  const above = { map: "RaceLevelStage", scenario: 3, scenarios: [3], floor: 1100, floorIndex: 1, exit: { position: [100, -27, 50] as const, direction: 90, radius: 15 }, bottom: -600, worldBorder: 130, fogZones: [] };
  const camera = { lookAt: { X: 1, Y: 2, Z: 3 }, angleH: 300, angleV: 15, distance: 25 };
  const zone = { ...COPY, fromMap: "LakeLevelStage", fromList: "AreaList", idSeed: "script/s/camera-zone", camera };
  const npc = { operation: "addTalkingNpc", fromMap: "BranchLevelStage", copyOf: "npc", idSeed: "p2/npc", moveTo: { X: 0, Y: 0, Z: 0 }, talk: "message", line: "Look!", scene: { waitFrames: 60, camera } };
  const { patch } = placeSublayer(parseBnzon(sublayerText([zone, npc])), above, true);
  const placedZone = patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "script/s/camera-zone");
  const placedNpc = patch.operations.find((operation) => operation.operation === "addTalkingNpc");
  assert.ok(placedZone?.operation === "copyObject" && placedNpc?.operation === "addTalkingNpc");
  // (1, 2, 3) turned by 90° then moved, as a copy placed there; the side it stands on turned as much.
  const there = { lookAt: [103, -598, 49], angleH: 30, angleV: 15, distance: 25 };
  assert.deepEqual(placedZone.camera, there);
  assert.deepEqual(placedNpc.scene?.camera, there);
});

test("a sublayer's intro camera sets the point its intro shows, placed and turned with the sublayer", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const json = JSON.parse(sublayerText([])) as Record<string, unknown>;
  const placedWith = (camera: unknown) => placeSublayer(parseBnzon(JSON.stringify({ ...json, ...(camera === undefined ? {} : { introCamera: camera }) })), above, true);
  const introOf = (camera: unknown) =>
    placedWith(camera).patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-intro");
  const without = introOf(undefined);
  assert.ok(without?.operation === "copyObject");
  const setsFocus = (set: readonly { field: unknown }[]): boolean => set.some(({ field }) => JSON.stringify(field).includes("FloorIntroCamera") && JSON.stringify(field).includes("Translate"));
  assert.equal(setsFocus(without.set), false, "absent: where the game has it");
  const withCamera = introOf({ position: { X: 5, Y: -20, Z: 3 } });
  assert.ok(withCamera?.operation === "copyObject");
  assert.ok(setsFocus(withCamera.set));
  assert.throws(() => parseBnzon(JSON.stringify({ ...json, introCamera: 4 })), /patch\.introCamera must be an object/);
});

test("a placed sublayer's landing has no saved appear switch (else it never comes and the intro never plays), and the intro camera moves both cameras", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const json = JSON.parse(sublayerText([])) as Record<string, unknown>;
  const placed = placeSublayer(parseBnzon(JSON.stringify({ ...json, introCamera: { position: { X: 5, Y: -20, Z: 3 } } })), above, true);
  const landing = placed.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/landing");
  assert.ok(landing?.operation === "copyObject");
  assert.ok(landing.remove.some((field) => field.join(".") === "Links.SwitchSaveAppear"));
  const intro = placed.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-intro");
  assert.ok(intro?.operation === "copyObject");
  const moved = (link: string): boolean => intro.set.some(({ field }) => field.join(".") === `Links.${link}.0.Translate`);
  assert.ok(moved("FloorIntroCamera"));
  assert.ok(moved("LevelIntroCamera"));
});

test("a sublayer's intro camera framing (introCamera.cameraSet) goes to the floor intro's copy", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const json = JSON.parse(sublayerText([])) as Record<string, unknown>;
  const cameraSet = { "Links.FloorIntroCamera.0": { "Param.Poser.AngleV": { $f32: 60 }, "Param.MaxStep": { $i32: 1200 } } };
  const placed = placeSublayer(parseBnzon(JSON.stringify({ ...json, introCamera: { position: { X: 5, Y: -20, Z: 3 }, cameraSet } })), above, true);
  const intro = placed.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-intro");
  assert.ok(intro?.operation === "copyObject");
  const changes = intro.cameraSet?.get("Links.FloorIntroCamera.0") ?? [];
  assert.deepEqual(changes.map(({ field }) => field.join(".")), ["Param.Poser.AngleV", "Param.MaxStep"]);
  const plain = placeSublayer(parseBnzon(JSON.stringify({ ...json, introCamera: { position: { X: 5, Y: -20, Z: 3 } } })), above, true);
  const plainIntro = plain.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-intro");
  assert.ok(plainIntro?.operation === "copyObject");
  assert.equal(plainIntro.cameraSet?.size ?? 0, 0);
});

test("a sublayer's introCamera.set changes the floor intro's copy last, and introCamera.preload adds packs to its own", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const json = JSON.parse(sublayerText([])) as Record<string, unknown>;
  const introCamera = {
    position: { X: 5, Y: -20, Z: 3 },
    set: { "Links.FloorIntroCamera.0.ObjectName": "KeyMoveCameraRailMove" },
    preload: ["Pack/Actor/KeyMoveCameraRailMove.pack"],
  };
  const placed = placeSublayer(parseBnzon(JSON.stringify({ ...json, introCamera })), above, true);
  const intro = placed.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-intro");
  assert.ok(intro?.operation === "copyObject");
  assert.ok(intro.set.some(({ field, value }) => field.join(".") === "Links.FloorIntroCamera.0.ObjectName" && value === "KeyMoveCameraRailMove"));
  const preload = placed.patch.operations.find((operation) => operation.operation === "addPreloadEntries");
  assert.ok(preload?.operation === "addPreloadEntries");
  assert.deepEqual(preload.entries, ["Pack/Actor/FloorIntroCamera.pack", "Pack/Actor/KeyMoveCameraRailMove.pack"]);
  assert.throws(() => parseBnzon(JSON.stringify({ ...json, introCamera: { ...introCamera, preload: ["../x"] } })), /must be a list of "Pack\/Actor/);
  assert.throws(() => parseBnzon(JSON.stringify({ ...json, introCamera: { ...introCamera, set: 3 } })), /introCamera\.set must be an object/);
});

test("a sublayer's introCamera.rail makes the intro's camera the game's rail camera: renamed, a rail through the targets, the rail camera's ticket with a point per key", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()))!;
  const json = JSON.parse(sublayerText([])) as Record<string, unknown>;
  const rail = { keys: [{ camera: { X: 0, Y: 10, Z: 40 }, target: { X: 0, Y: 10, Z: 0 } }, { camera: { X: 0, Y: 40, Z: -60 }, target: { X: 0, Y: 10, Z: 0 } }], duration: 600 };
  const placed = placeSublayer(parseBnzon(JSON.stringify({ ...json, introCamera: { position: { X: 0, Y: 10, Z: 0 }, rail } })), above, true);
  const intro = placed.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-intro");
  assert.ok(intro?.operation === "copyObject");
  const setOf = (path: string) => intro.set.find(({ field }) => field.join(".") === path)?.value;
  assert.equal(setOf("Links.FloorIntroCamera.0.ObjectName"), "KeyMoveCameraRailMove");
  const railValue = setOf("Links.FloorIntroCamera.0.Links.LookAtRail");
  assert.ok(railValue !== undefined && typeof railValue !== "string" && railValue.kind === "array" && railValue.items.length === 1);
  assert.deepEqual(intro.cameraFrom?.get("Links.FloorIntroCamera.0"), { map: "MeltLevelStage", objectId: "8719cc9e-4cec-4ce8-82f1-89aecff38a13" });
  const ticket = intro.cameraSet?.get("Links.FloorIntroCamera.0") ?? [];
  assert.deepEqual(ticket.map(({ field }) => field.join(".")), ["Param.MaxStep", "Param.Poser.PointList"]);
  // The camera played on coming back to the checkpoint from a save is the same rail, an object of its own.
  assert.equal(setOf("Links.LevelIntroCamera.0.ObjectName"), "KeyMoveCameraRailMove");
  const returnRail = setOf("Links.LevelIntroCamera.0.Links.LookAtRail");
  assert.ok(returnRail !== undefined && typeof returnRail !== "string");
  const ids = (value: unknown): string[] => JSON.stringify(value, (_key, part: unknown) => (part instanceof Map ? [...part] : part)).match(/[0-9a-f]{8}-[0-9a-f-]{27}/g) ?? [];
  assert.ok(ids(railValue).length > 0 && ids(returnRail).length === ids(railValue).length);
  assert.ok(ids(returnRail).every((id) => !ids(railValue).includes(id)), "no identifier shared by the two rails");
  assert.deepEqual(intro.cameraFrom?.get("Links.LevelIntroCamera.0"), intro.cameraFrom?.get("Links.FloorIntroCamera.0"));
  assert.deepEqual(intro.cameraSet?.get("Links.LevelIntroCamera.0"), ticket);
  // With a "returnCamera", that camera goes along its own rail and the landing's keeps the intro's.
  const own = { position: { X: 0, Y: 5, Z: 0 }, rail: { keys: [{ camera: { X: 0, Y: 5, Z: 12 }, target: { X: 0, Y: 5, Z: 0 } }, { camera: { X: 0, Y: 5, Z: 30 }, target: { X: 0, Y: 5, Z: 0 } }], duration: 90 } };
  const apart = placeSublayer(parseBnzon(JSON.stringify({ ...json, introCamera: { position: { X: 0, Y: 10, Z: 0 }, rail }, returnCamera: own })), above, true);
  const introApart = apart.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-intro");
  assert.ok(introApart?.operation === "copyObject");
  assert.deepEqual(introApart.cameraSet?.get("Links.FloorIntroCamera.0"), ticket);
  const steps = (link: string) => JSON.stringify(introApart.cameraSet?.get(link)?.find(({ field }) => field.join(".") === "Param.MaxStep")?.value, (_key, part: unknown) => (typeof part === "bigint" ? Number(part) : part));
  assert.notEqual(steps("Links.LevelIntroCamera.0"), steps("Links.FloorIntroCamera.0"));
  assert.throws(() => parseBnzon(JSON.stringify({ ...json, returnCamera: { position: { X: 0, Y: 0, Z: 0 } } })), /patch\.returnCamera\.rail must be an object/);
  assert.throws(() => parseBnzon(modatoryText().replace(/^\s*\{/, (start) => `${start} "returnCamera": {},`)), /patch\.returnCamera is a sublayer's/);
  const preload = placed.patch.operations.find((operation) => operation.operation === "addPreloadEntries");
  assert.ok(preload?.operation === "addPreloadEntries" && preload.entries.includes("Pack/Actor/KeyMoveCameraRailMove.pack"));
  assert.throws(() => parseBnzon(JSON.stringify({ ...json, introCamera: { position: { X: 0, Y: 0, Z: 0 }, rail: { ...rail, keys: [rail.keys[0]] } } })), /2 to 16 keys/);
});
