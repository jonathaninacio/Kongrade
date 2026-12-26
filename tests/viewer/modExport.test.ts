/**
 * The session's mod as its patch.bnzon (editor/viewer/modExport.ts): its header from the mod's details and the app's
 * versions; a sublayer as a "sublayer" patch relative to its arrival tunnel; each copy as copies of its elements, where
 * Create shows them; what the patch cannot say yet listed; and the patch read back by the patcher's own reader.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import type { CapturedElement, CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import { withoutMist, withTakenAway, customRainOf, DEFAULT_CUSTOM_RAIN, newCustomRain, withCustomRain, floorBoxOf, isWorldResetBlock, readModDocument, withWorldReset, isReturnCannon, newGameLayer, newRecyclePair, newSublayer, withModInfo, withFrozenIdKey, withPlacement, withPlacementMaterialChoice, withSwitch, withoutPlacements, type ModDocument, type ModPlacement,
  DEFAULT_WORLD_RESET,
  NEUTRAL_WORLD_RESET,
  WORLD_RESET_KEY,
  withSublayerBlock,
} from "../../editor/viewer/modDocument.ts";
import { modIdNamespace, modPatch, scriptTargetOf, WATER_SURFACES, WATER_ZONES } from "../../editor/viewer/modExport.ts";
import { newWaterBlock, gameLayerScenarios, withOtherScenarios, withWater } from "../../editor/viewer/modDocument.ts";
import { SWITCH_AND_KEY, SWITCH_AND_MODEL, withSwitchLink } from "../../editor/viewer/switchLinks.ts";
import { newVoxelSolid, encodeTriangles, PIECE_CELL_SIZES, PIECE_TYPES, modelKey, withModel, withoutModel } from "../../editor/viewer/modDocument.ts";
import { CELL_SIZE_BY_PARTS_TYPE } from "../../core/voxel/voxelPieceFiles.ts";
import { readStl } from "../../core/formats/stl.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { NpcDialogue } from "../../editor/viewer/npcDialogue.ts";
import { SUBLAYER_MAP } from "../../core/bnzon/bnzonTypes.ts";
import { ANY_MATERIAL } from "../../core/voxel/rainfallAreas.ts";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import type { TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { countAt, valueAt } from "../support/bymlQuery.ts";
import { newRegionPlacement, withRegionDescription, withRegionTaskAdded } from "../../editor/viewer/regionBlock.ts";
import { inventedMapJson, inventedSource, scenariosOf } from "../support/inventedMaps.ts";

/** A new sublayer without its return cannon: the copies a test adds are then the only ones. */
const bareSublayer = (): ReturnType<typeof newSublayer> => ({ ...newSublayer(), placements: [] });

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Cave", layerCount: 2, sublayerNames: [] as string[], author: "Me", version: "1.0", description: "Dark.", contact: "", website: null, releaseNotes: null };

function element(id: string, position: [number, number, number], links: CapturedElement["links"] = []): CapturedElement {
  return { id, list: "ObjectList", className: "FixMapParts", unitName: `Unit_${id}`, label: id, position, rotation: [0, 0, 0], scale: [1, 1, 1], modelName: null, links, fields: {} };
}

function asset(key: string, first: CapturedElement, parts: CapturedElement[] = [], dependencies: CapturedElement[] = [], preload: string[] = []): CatalogueAsset {
  return {
    key,
    stage: "RaceLevelStage",
    scenario: 3,
    element: first,
    parts,
    withDependencies: dependencies.length > 0,
    dependencies,
    linkedTargets: [],
    switches: [],
    missingTargets: [],
    picture: null,
    resources: preload.length === 0 ? null : ({ preloadPaths: preload } as unknown as CatalogueAsset["resources"]),
    objects: null,
    capturedAt: "2026-12-05T00:00:00.000Z",
    category: null,
  };
}

const LINK = { name: "SwitchOn", targetId: "switch", linkType: "Read", targetKind: "object" } as unknown as CapturedElement["links"][number];
const ASSETS = new Map<string, CatalogueAsset>([
  ["rock", asset("rock", element("rock", [100, 50, 0]), [], [], ["Pack/Actor/Rock.pack"])],
  ["door", asset("door", element("door", [10, 0, 0], [LINK]), [element("frame", [12, 0, 0])], [element("switch", [10, 0, 5])], ["Pack/Actor/Door.pack", "Pack/Actor/Rock.pack"])],
]);
const assetOf = (placement: ModPlacement): CatalogueAsset | undefined => ASSETS.get(placement.assetKey);

function operations(text: string): Record<string, unknown>[] {
  return (JSON.parse(text) as { operations: Record<string, unknown>[] }).operations;
}

test("a mod's identity, frozen at its first export, keeps its Id namespace when it is renamed", () => {
  const exported = withFrozenIdKey(withModInfo(bareSublayer(), INFO));
  const namespace = (JSON.parse(modPatch(exported, assetOf, VERSIONS).text) as Record<string, unknown>)["idNamespace"];
  assert.equal(namespace, modIdNamespace({ name: "Cave", author: "Me" }), "frozen as it was");
  // Renamed by the details form (which does not know the identity): the same namespace, so the same Ids.
  const renamed = withModInfo(exported, { ...INFO, name: "Deep cave", author: "Someone" });
  assert.equal((JSON.parse(modPatch(renamed, assetOf, VERSIONS).text) as Record<string, unknown>)["idNamespace"], namespace);
  // Saved and read back: still there; frozen again: unchanged.
  const reread = readModDocument(JSON.parse(JSON.stringify(renamed)), "mod");
  assert.equal(reread.info?.idKey, "Me/Cave");
  assert.equal(withFrozenIdKey(reread).info?.idKey, "Me/Cave");
  // Not exported yet: no identity, and its author and name stand in (mods made before keep their Ids).
  assert.equal(withModInfo(bareSublayer(), INFO).info?.idKey, undefined);
});

test("the header holds the mod's details (an empty one left out), the app's versions and the mod's Id namespace", () => {
  const mod = withModInfo(bareSublayer(), INFO);
  const header = JSON.parse(modPatch(mod, assetOf, VERSIONS).text) as Record<string, unknown>;
  assert.equal(header["name"], "Cave");
  assert.equal(header["layerCount"], 2);
  assert.equal(header["recompVersion"], "0.5.1+44ba6b1");
  assert.equal(header["idNamespace"], modIdNamespace({ name: "Cave", author: "Me" }));
  assert.equal("contact" in header, false);
  assert.equal("risky" in header, false, "a sublayer changes no game map");
  assert.deepEqual(modPatch(mod, assetOf, VERSIONS).blocker, null);
  // Not known yet: the versions (the recomp's folder not chosen), the details (no name): the patch waits.
  assert.deepEqual(modPatch(mod, assetOf, { recompVersion: null, gameVersion: null }).blocker, { kind: "versions" });
  assert.deepEqual(modPatch(bareSublayer(), assetOf, VERSIONS).blocker, { kind: "details" });
});

test("a sublayer is a sublayer patch: no map, its tunnels, every place relative to the arrival tunnel; read back", () => {
  const empty = withModInfo(bareSublayer(), INFO) as Extract<ModDocument, { kind: "sublayer" }>;
  const arrival = empty.arrival.position;
  const mod = withPlacement(empty, { assetKey: "rock", label: "Rock", position: [arrival[0] + 5, arrival[1] - 2, arrival[2] + 1], rotation: [0, 90, 0], scale: [2, 2, 2] });
  const made = modPatch(mod, assetOf, VERSIONS);
  const patch = parseBnzon(made.text);
  assert.equal(patch.kind, "sublayer");
  assert.equal(patch.map, SUBLAYER_MAP);
  assert.deepEqual(patch.tunnels.arrival?.position, [0, 0, 0]);
  const exit = empty.exit.position;
  assert.deepEqual(patch.tunnels.exit?.position, [exit[0] - arrival[0], exit[1] - arrival[1], exit[2] - arrival[2]]);
  const copy = patch.operations[0];
  assert.ok(copy?.operation === "copyObject");
  assert.deepEqual([copy.fromMap, copy.fromScenario, copy.objectId, copy.toMap], ["RaceLevelStage", 3, "rock", SUBLAYER_MAP]);
  assert.deepEqual(copy.moveTo, [5, -2, 1]);
  assert.equal(copy.scenarios, "all");
  assert.deepEqual(
    copy.set.map(({ field }) => field.join(".")),
    ["Rotate.X", "Rotate.Y", "Rotate.Z", "Scale.X", "Scale.Y", "Scale.Z"],
    "turned and stretched as Create shows it",
  );
  const preload = patch.operations[1];
  assert.ok(preload?.operation === "addPreloadEntries");
  assert.deepEqual(preload.entries, ["Pack/Actor/Rock.pack"]);
  assert.deepEqual(made.pending, [], "the tunnels are the patch's header");
});

test("a group copy places each of its elements where Create shows it; its links point to the copies; preload lines once", () => {
  const layer = withModInfo(newGameLayer("RaceLevelStage", 2, null), INFO);
  const mod = withPlacement(withPlacement(layer, { assetKey: "door", label: "Door", position: [20, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }), {
    assetKey: "rock",
    label: "Rock",
    position: [100, 50, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  });
  const made = modPatch(mod, assetOf, VERSIONS);
  const header = JSON.parse(made.text) as Record<string, unknown>;
  assert.equal(header["map"], "RaceLevelStage");
  assert.deepEqual(header["scenario"], [2], "said once, for the whole mod");
  assert.equal(made.text.includes("scenarios"), false);
  assert.equal(header["risky"], true, "a game layer changes a game map");
  const copies = operations(made.text).filter((operation) => operation["operation"] === "copyObject");
  const door = mod.placements[0];
  assert.ok(door !== undefined);
  assert.deepEqual(
    copies.map((operation) => [operation["objectId"], operation["toMap"], operation["moveTo"]]),
    [
      ["switch", "RaceLevelStage", { X: 20, Y: 0, Z: 5 }],
      ["door", "RaceLevelStage", { X: 20, Y: 0, Z: 0 }],
      ["frame", "RaceLevelStage", { X: 22, Y: 0, Z: 0 }],
      ["rock", "RaceLevelStage", { X: 100, Y: 50, Z: 0 }],
    ],
  );
  assert.deepEqual(copies[1]?.["linkIdSeeds"], { "Links.SwitchOn.0": `${door.id}/switch` });
  assert.equal(copies[0]?.["idSeed"], `${door.id}/switch`, "the switch first: the door's link names its copy");
  assert.equal("set" in (copies[3] ?? {}), false, "not turned, not stretched: nothing set");
  const preload = operations(made.text).find((operation) => operation["operation"] === "addPreloadEntries");
  assert.deepEqual(preload?.["entries"], ["Pack/Actor/Door.pack", "Pack/Actor/Rock.pack"]);
  const read = parseBnzon(made.text).operations;
  assert.equal(read.length, 5, "the patcher reads it");
  assert.ok(read.every((operation) => "scenarios" in operation && String(operation.scenarios) === "2"), "each in the mod's scenario");
});

test("a game layer can be in several scenarios: kept in its session, written once in its patch, the one it was opened from first", () => {
  const layer = withPlacement(withModInfo(newGameLayer("RaceLevelStage", 3, null), INFO), { assetKey: "rock", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  assert.ok(layer.kind === "gameLayer");
  const everywhere = withOtherScenarios(layer, [2, 3, 1, 2]);
  assert.deepEqual(gameLayerScenarios(everywhere), [3, 1, 2]);
  assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(everywhere)), "session"), everywhere);
  assert.throws(() => readModDocument({ ...JSON.parse(JSON.stringify(layer)), alsoIn: [0] }, "session"), /alsoIn must be a list of scenario numbers/);
  const text = modPatch(everywhere, assetOf, VERSIONS).text;
  assert.deepEqual((JSON.parse(text) as Record<string, unknown>)["scenario"], [3, 1, 2]);
  const patch = parseBnzon(text);
  assert.deepEqual([patch.scenario, patch.scenarios], [3, [1, 2, 3]]);
  assert.ok(patch.operations.every((operation) => "scenarios" in operation && String(operation.scenarios) === "1,2,3"));
  assert.deepEqual(withOtherScenarios(everywhere, []), layer, "back to its own alone");
});

test("what the patch cannot say yet: a second tunnel of a kind, lost assets (a RecycleVoxel pair, an unused switch are said)", () => {
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], priority: 3 });
  mod = withPlacement(mod, { assetKey: "gone", label: "Gone", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [9, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, newRecyclePair([0, 0, 0]));
  mod = withSwitch(mod, "Open").document;
  assert.deepEqual(modPatch(mod, assetOf, VERSIONS).pending, [
    { part: "tunnels", count: 1 },
    { part: "missing", count: 1 },
  ]);
});

test("the mod's switches: prepared first, linked where the copies use them, an AND block copied from the game", () => {
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  const made = withSwitch(mod, "Open");
  mod = made.document;
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: SWITCH_AND_KEY, label: "AND", position: [4, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const [rockId, andId] = mod.placements.map((placement) => placement.id);
  mod = withSwitchLink(mod, rockId ?? "", "appear", made.id);
  mod = withSwitchLink(mod, andId ?? "", "output", made.id);
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const [first, ...rest] = patch.operations;
  assert.equal(first?.operation, "copySwitch");
  assert.ok(first?.operation === "copySwitch" && first.saveData, "a saved switch keeps its case");
  const rock = rest.find((operation) => operation.operation === "copyObject" && operation.objectId !== SWITCH_AND_MODEL.id);
  const and = rest.find((operation) => operation.operation === "copyObject" && operation.objectId === SWITCH_AND_MODEL.id);
  assert.ok(rock?.operation === "copyObject" && and?.operation === "copyObject");
  assert.deepEqual(rock.set.find((change) => change.field.join(".") === "Links.SwitchSaveAppear")?.field, ["Links", "SwitchSaveAppear"]);
  assert.ok(and.set.some((change) => change.field.join(".") === "Links.OutputSwitchSaveOn"));
  const preload = rest.find((operation) => operation.operation === "addPreloadEntries");
  assert.ok(preload?.operation === "addPreloadEntries" && preload.entries.includes(SWITCH_AND_MODEL.preload));
  // A switch no longer used is not prepared.
  const unlinked = withSwitchLink(withSwitchLink(mod, rockId ?? "", "appear", null), andId ?? "", "output", null);
  assert.ok(!parseBnzon(modPatch(unlinked, assetOf, VERSIONS).text).operations.some((operation) => operation.operation === "copySwitch"));
});

test("a game layer's tunnel copy is declared (where it opens, where it faces): the patcher makes it", () => {
  const layer = withModInfo(newGameLayer("RaceLevelStage", 3, null), INFO);
  const mod = withPlacement(layer, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [12, -80, 4], rotation: [0, 135, 0], scale: [1, 1, 1] });
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  assert.deepEqual(patch.tunnels, { arrival: null, exit: { position: [12, -80, 4], direction: 135, radius: 15 } });
  assert.equal(patch.operations.length, 0, "no operation: the tunnel is the patcher's to make");
});

test("a game layer has no tunnel IN (an old mod's is not exported) and one tunnel OUT at most; a paste makes no second one", async () => {
  const { hasExitTunnel, withPastedPlacements } = await import("../../editor/viewer/modDocument.ts");
  const layer = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  const withIn = withPlacement(layer, { assetKey: "builtin:TunnelIn", label: "Tunnel IN", position: [0, 10, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const made = modPatch(withIn, assetOf, VERSIONS);
  assert.deepEqual(parseBnzon(made.text).tunnels, { arrival: null, exit: null });
  assert.deepEqual(made.pending, [{ part: "tunnels", count: 1 }]);
  assert.equal(hasExitTunnel(layer), false);
  const withOut = withPlacement(layer, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [0, -80, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  assert.equal(hasExitTunnel(withOut), true);
  assert.equal(hasExitTunnel(withModInfo(newSublayer(), INFO)), true, "a sublayer has its own");
  const pasted = withPastedPlacements(withOut, [...withOut.placements, ...withIn.placements], [5, 0, 0]);
  assert.equal(pasted.ids.length, 0, "neither the second tunnel OUT nor the tunnel IN is pasted");
  assert.equal(pasted.document.placements.length, 1);
});

function rain(id: string, position: [number, number, number], scale: [number, number, number]): CapturedElement {
  return {
    ...element(id, position),
    list: "VoxelObjList",
    className: "VoxelObjectProcedureRainfall2",
    fields: {
      ModelName: "AreaCubeCenter",
      MaterialType: "Grass",
      MaterialTypeSlotId: { $i32: 0 },
      TargetMaterialType: "Rock",
      TargetMaterialTypeSlotId: { $i32: 0 },
      CheckInterval: { $f32: 1 },
      CheckIntervalRandomRange: { $f32: 1 },
      ShapeWidth: { $f32: 6 },
      ShapeWidthRandomRange: { $f32: 1 },
      ShapeHeight: { $f32: 2.5 },
      ShapeHeightRandomRange: { $f32: 1 },
      VoxelEditMode: { $i32: 3 },
    },
    scale,
  };
}

test("a voxel piece is a derived piece: its cell size, materials and Priority, the mod's rains painted on it (not copied)", () => {
  const island = { ...element("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([
    ["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])],
    ["grass", asset("grass", rain("grass", [0, 10, 0], [12, 2, 12]))],
  ]);
  const empty = withModInfo(bareSublayer(), INFO) as Extract<ModDocument, { kind: "sublayer" }>;
  const [ax, ay, az] = empty.arrival.position;
  let mod: ModDocument = withPlacement(empty, {
    assetKey: "island",
    label: "Island",
    position: [ax + 10, ay - 20, az],
    rotation: [0, 30, 0],
    scale: [2, 1, 2],
    cellSize: 0.8,
    materials: { Rock_Type_00: "Grass_Type_01" },
    priority: 2,
  });
  mod = withPlacement(mod, { assetKey: "grass", label: "Grass", position: [ax + 10, ay - 15, az], rotation: [0, 0, 0], scale: [12, 2, 12], digDepths: { grass: 0.7 } });
  const made = modPatch(mod, (placement) => assets.get(placement.assetKey), VERSIONS);
  const patch = parseBnzon(made.text);
  assert.deepEqual(
    patch.operations.map((operation) => operation.operation),
    ["addVoxelPiece", "addPreloadEntries"],
    "the rain is painted on the piece, not copied",
  );
  const piece = patch.operations[0];
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "derived");
  assert.equal(piece.map, SUBLAYER_MAP);
  assert.deepEqual(piece.position, [10, -20, 0]);
  assert.equal(piece.source.piece, "RaceLevelParts04");
  assert.deepEqual([piece.source.rotation, piece.source.scale, piece.source.cellSize], [[0, 30, 0], [2, 1, 2], 0.8]);
  assert.equal(piece.partsType, "MapObjDefault80cm", "the game's piece type drawn on its cell size");
  assert.deepEqual(piece.source.materials, { Rock_Type_00: "Grass_Type_01" });
  assert.deepEqual(piece.set.map(({ field }) => field.join(".")), ["Priority"]);
  const painted = piece.source.rainfalls[0];
  assert.ok(painted !== undefined);
  assert.deepEqual([painted.material, painted.target, painted.center, painted.digDepth], ["Grass_Type_00", "Rock_Type_00", [10, -15, 0], 0.7]);
  const grass = mod.placements[1];
  assert.equal(painted.seed, `${grass?.id}/grass`, "the seed Create's Bake paints with");
  assert.match(piece.name, /^Kg[0-9a-z]+_p1$/);
  assert.deepEqual(made.pending, []);
});

test("a custom rain is painted on the pieces with its own settings, the rains in the order of their priority; read back", () => {
  const island = { ...element("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([
    ["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])],
    ["grass", asset("grass", rain("grass", [0, 10, 0], [12, 2, 12]))],
  ]);
  const empty = withModInfo(bareSublayer(), INFO) as Extract<ModDocument, { kind: "sublayer" }>;
  const [ax, ay, az] = empty.arrival.position;
  let mod: ModDocument = withPlacement(empty, { assetKey: "island", label: "Island", position: [ax, ay - 20, az], rotation: [0, 0, 0], scale: [1, 1, 1] });
  // Petals on the snow (priority 2), the snow (priority 1), then a copied rain of the game (0, first).
  mod = withPlacement(mod, newCustomRain([ax, ay - 20, az]));
  mod = withPlacement(mod, newCustomRain([ax, ay - 20, az]));
  mod = withPlacement(mod, { assetKey: "grass", label: "Grass", position: [ax, ay - 15, az], rotation: [0, 0, 0], scale: [12, 2, 12] });
  const [, petals, snow] = mod.placements;
  mod = withCustomRain(mod, petals!.id, { ...DEFAULT_CUSTOM_RAIN, material: "FreshSnow_Type_00", target: "Snow_Type_00", priority: 2, model: "AreaCylinderBase", slopeLimit: 60 });
  mod = withCustomRain(mod, snow!.id, { ...DEFAULT_CUSTOM_RAIN, priority: 1, seed: 7 });
  // Saved and read back as the session keeps it.
  mod = readModDocument(JSON.parse(JSON.stringify(mod)), "mod");
  assert.equal(customRainOf(mod.placements[1]!).material, "FreshSnow_Type_00");
  const patch = parseBnzon(modPatch(mod, (placement) => assets.get(placement.assetKey), VERSIONS).text);
  assert.deepEqual(patch.operations.map((operation) => operation.operation), ["addVoxelPiece", "addPreloadEntries"], "the custom rains are not copied");
  const piece = patch.operations[0];
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "derived");
  const rains = piece.source.rainfalls;
  assert.deepEqual(rains.map((painted) => painted.material), ["Grass_Type_00", "Snow_Type_00", "FreshSnow_Type_00"]);
  const [, snowRain, petalRain] = rains;
  assert.deepEqual([snowRain?.target, snowRain?.onTop, snowRain?.slopeLimit, snowRain?.seed, snowRain?.model], [ANY_MATERIAL, true, undefined, `${snow!.id}/custom/7`, "AreaCubeCenter"]);
  assert.deepEqual([petalRain?.target, petalRain?.slopeLimit, petalRain?.model], ["Snow_Type_00", 60, "AreaCylinderBase"]);
  assert.deepEqual([snowRain?.shapeWidth, snowRain?.shapeHeight, snowRain?.interval], [3, 2.5, 1]);
  // Digging: its depth, not laid on top.
  const dug = withCustomRain(mod, snow!.id, { ...DEFAULT_CUSTOM_RAIN, behaviour: "dig", digDepth: 1.5 });
  const dugPiece = parseBnzon(modPatch(dug, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations[0];
  assert.ok(dugPiece?.operation === "addVoxelPiece" && dugPiece.source.kind === "derived");
  const dugRain = dugPiece.source.rainfalls.find((painted) => painted.material === "Snow_Type_00");
  assert.deepEqual([dugRain?.digDepth, dugRain?.onTop], [1.5, undefined]);
});

test("a voxel piece takes the palette chosen for it, else the one of the map it was captured in (none known: none)", () => {
  const island = { ...element("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])]]);
  const empty = withModInfo(bareSublayer(), INFO);
  const place = { assetKey: "island", label: "Island", position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] };
  const own = withPlacement(empty, place);
  const chosen = withPlacementMaterialChoice(own, own.placements[0]?.id ?? "", "Rock_Type_00", "Rock_Type_02", "MeltLevel00");
  const paletteOf = (patchText: string): unknown => {
    const piece = parseBnzon(patchText).operations[0];
    assert.ok(piece?.operation === "addVoxelPiece");
    return piece.palette;
  };
  const assetOf = (placement: { assetKey: string }): CatalogueAsset | undefined => assets.get(placement.assetKey);
  assert.equal(paletteOf(modPatch(own, assetOf, VERSIONS).text), undefined);
  assert.equal(paletteOf(modPatch(own, assetOf, VERSIONS, () => "RaceLevel00").text), "RaceLevel00");
  assert.equal(paletteOf(modPatch(chosen, assetOf, VERSIONS, () => "RaceLevel00").text), "MeltLevel00");
  assert.equal(chosen.placements[0]?.materials?.["Rock_Type_00"], "Rock_Type_02");
  const back = withPlacementMaterialChoice(chosen, chosen.placements[0]?.id ?? "", "Rock_Type_00", "Rock_Type_00", null);
  assert.equal(back.placements[0]?.palette, undefined, "the map's own palette chosen again: no palette kept");
});

test("a World mood block takes the fog away inside it and, when chosen, the decor of every voxel piece of the mod", () => {
  const island = { ...element("island", [0, 0, 0]), list: "VoxelObjList", className: "VoxelFixMapParts", unitName: "RaceLevelParts04" };
  const assets = new Map<string, CatalogueAsset>([["island", asset("island", island, [], [], ["Pack/Actor/RaceLevelParts04.pack"])]]);
  const assetOf = (placement: { assetKey: string }): CatalogueAsset | undefined => assets.get(placement.assetKey);
  const mod = withPlacement(withModInfo(newSublayer(), INFO), { assetKey: "island", label: "Island", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const exported = (document: ModDocument): { decor: unknown; fog: boolean } => {
    const operations = parseBnzon(modPatch(document, assetOf, VERSIONS).text).operations;
    const piece = operations.find((operation) => operation.operation === "addVoxelPiece");
    assert.ok(piece?.operation === "addVoxelPiece");
    return { decor: piece.removeActorDecor, fog: operations.some((operation) => operation.operation === "copyObject" && operation.idSeed === `${block.id}/default-environment`) };
  };
  // A new block: the fog taken away, the decor kept.
  assert.deepEqual(exported(mod), { decor: undefined, fog: true });
  assert.deepEqual(exported(withWorldReset(mod, block.id, { fog: false, actorDecor: true })), { decor: true, fog: false });
  // Without a block, nothing is taken away.
  assert.deepEqual(exported(withoutPlacements(mod, [block.id])), { decor: undefined, fog: false });
});

test("a World mood block's Mood becomes the sublayer patch's environment, read back from a saved session", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const environmentOf = (document: ModDocument): unknown => parseBnzon(modPatch(document, () => undefined, VERSIONS).text).environment;
  assert.equal(environmentOf(withWorldReset(mod, block.id, DEFAULT_WORLD_RESET)), undefined, "no Mood: the level's own");
  const withMood = withWorldReset(mod, block.id, { fog: true, actorDecor: false, mood: { environment: "IceLevel", profile: "IceLevel03" } });
  assert.deepEqual(environmentOf(withMood), { from: "IceLevel", profile: "IceLevel03" });
  const read = readModDocument(JSON.parse(JSON.stringify(withMood)), "mod");
  assert.deepEqual(read.placements.find(isWorldResetBlock)?.worldReset?.mood, { environment: "IceLevel", profile: "IceLevel03" });
  const bad = JSON.parse(JSON.stringify(withMood)) as { placements: { worldReset?: { mood?: unknown } }[] };
  const saved = bad.placements.find((placement) => placement.worldReset !== undefined);
  assert.ok(saved?.worldReset !== undefined);
  saved.worldReset.mood = { environment: "../Ice", profile: "x" };
  assert.throws(() => readModDocument(bad, "mod"), /level's environment/);
});

test("a Mood's settings changed by hand go into the patch's environment, read back; bad ones and the old name \"look\"", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const settings = { "75406ed9": [1, 0.5, 0.2, 1], "63aadc70": 120 };
  const withMood = withWorldReset(mod, block.id, { fog: true, actorDecor: false, mood: { environment: "RaceLevel", profile: "Default", settings } });
  assert.deepEqual(parseBnzon(modPatch(withMood, () => undefined, VERSIONS).text).environment, { from: "RaceLevel", profile: "Default", settings: { bprojgfxbase: settings } });
  const saved = JSON.parse(JSON.stringify(withMood)) as { placements: { worldReset?: Record<string, unknown> }[] };
  assert.deepEqual(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.mood, { environment: "RaceLevel", profile: "Default", settings });
  const reset = saved.placements.find((placement) => placement.worldReset !== undefined)?.worldReset;
  assert.ok(reset !== undefined);
  // Saved before 2026-12-08: "look".
  reset["look"] = reset["mood"];
  delete reset["mood"];
  assert.deepEqual(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.mood?.profile, "Default");
  reset["look"] = { environment: "IceLevel", profile: "IceLevel03", settings: { "75406ed9": 3 } };
  assert.throws(() => readModDocument(saved, "mod"), /settings must be/);
  reset["look"] = { environment: "IceLevel", profile: "IceLevel03", settings: { "12345678": 3 } };
  assert.throws(() => readModDocument(saved, "mod"), /settings must be/);
});

test("a World mood block's Confetti taken away and its air made clear reach the sublayer patch, and only when chosen", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const patchOf = (document: ModDocument) => parseBnzon(modPatch(document, () => undefined, VERSIONS).text);
  const reset = DEFAULT_WORLD_RESET;
  const untouched = patchOf(withWorldReset(mod, block.id, reset));
  assert.deepEqual([untouched.envEffect, untouched.environment], [undefined, undefined]);
  const chosen = withWorldReset(mod, block.id, withoutMist(withTakenAway(reset, "effect", true), true));
  const read = readModDocument(JSON.parse(JSON.stringify(chosen)), "mod");
  assert.equal(patchOf(read).envEffect, "none");
  assert.deepEqual(patchOf(read).environment, { from: "RaceLevel", profile: "Default", settings: { bprojgfxbase: { "63aadc70": 100000, d6a81521: 100000, babada86: 100001 } } });
  const kept = read.placements.find(isWorldResetBlock)?.worldReset;
  assert.ok(kept !== undefined);
  assert.deepEqual(withoutMist(withTakenAway(kept, "effect", false), false), reset);
});

test("a World mood block's Glow taken away: noGlow on the sublayer's mood, or on the level's own; read back; kept by default", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const environmentOf = (document: ModDocument): unknown => parseBnzon(modPatch(document, () => undefined, VERSIONS).text).environment;
  assert.equal(environmentOf(withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: false })), undefined, "the glow kept: no mood");
  const glowless = withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: true });
  assert.deepEqual(environmentOf(glowless), { from: "RaceLevel", profile: "Default", noGlow: true });
  const withMood = withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: true, mood: { environment: "IceLevel", profile: "IceLevel03" } });
  assert.deepEqual(environmentOf(withMood), { from: "IceLevel", profile: "IceLevel03", noGlow: true });
  const saved = JSON.parse(JSON.stringify(glowless)) as { placements: { worldReset?: Record<string, unknown> }[] };
  assert.equal(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.glow, true);
  const reset = saved.placements.find((placement) => placement.worldReset !== undefined)?.worldReset;
  assert.ok(reset !== undefined);
  reset["glow"] = "yes";
  assert.throws(() => readModDocument(saved, "mod"), /glow must be true or false/);
  const patch = JSON.parse(modPatch(glowless, () => undefined, VERSIONS).text) as { environment: Record<string, unknown> };
  patch.environment["noGlow"] = false;
  assert.throws(() => parseBnzon(JSON.stringify(patch)), /noGlow must be true/);
});

test("a preset's picture settings go to the level's own colour grading, the others to the .bprojgfxbase file", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const settings = { "171c2e4f": [0, 0, 0, 0], "442011f7": [0.2, 0.3, 1, 1] };
  const graded = withWorldReset(mod, block.id, { fog: true, actorDecor: false, glow: true, mood: { environment: "RaceLevel", profile: "Default", settings } });
  const environment = parseBnzon(modPatch(graded, () => undefined, VERSIONS).text).environment;
  assert.deepEqual(environment?.settings, { bprojgfxbase: { "442011f7": [0.2, 0.3, 1, 1] }, baglccr: { "171c2e4f": [0, 0, 0, 0] } });
  assert.equal(environment?.levelGrading, true);
  assert.equal(environment?.noGlow, true);
  const plain = withWorldReset(mod, block.id, { fog: true, actorDecor: false, mood: { environment: "IceLevel", profile: "IceLevel03", settings: { "442011f7": [1, 1, 1, 1] } } });
  assert.equal(parseBnzon(modPatch(plain, () => undefined, VERSIONS).text).environment?.levelGrading, undefined, "no picture setting: the borrowed grading");
  const saved = JSON.parse(JSON.stringify(graded)) as unknown;
  assert.deepEqual(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.mood?.settings, settings);
});

test("a new sublayer's World mood is neutral: no fog, glow nor confetti of the Rhinodrome; one saved without its choices keeps its look", () => {
  const mod = withModInfo(newSublayer(), INFO);
  assert.deepEqual(mod.placements.find(isWorldResetBlock)?.worldReset, { fog: true, actorDecor: false, glow: true, envEffect: "none" });
  const patch = parseBnzon(modPatch(mod, () => undefined, VERSIONS).text);
  assert.deepEqual([patch.environment, patch.envEffect], [{ from: "RaceLevel", profile: "Default", noGlow: true }, "none"]);
  // A second block placed from the catalogue: the same; a game layer's, which has no glow nor confetti to choose: the fog only.
  const more = withSublayerBlock(mod, WORLD_RESET_KEY, [0, 0, 0]);
  assert.ok(typeof more !== "string");
  assert.deepEqual(more.placements.at(-1)?.worldReset, NEUTRAL_WORLD_RESET);
  const layer = withSublayerBlock(newGameLayer("RaceLevelStage", 1, null), WORLD_RESET_KEY, [0, 0, 0]);
  assert.ok(typeof layer !== "string");
  assert.equal(layer.placements.at(-1)?.worldReset, undefined);
  // A mod saved before, its block without choices: the glow and the confetti stay.
  const saved = JSON.parse(JSON.stringify(mod)) as { placements: { worldReset?: unknown }[] };
  for (const placement of saved.placements) {
    delete placement.worldReset;
  }
  const old = parseBnzon(modPatch(readModDocument(saved, "mod"), () => undefined, VERSIONS).text);
  assert.deepEqual([old.environment, old.envEffect], [undefined, undefined]);
});

test("a World mood block's ambient effect becomes the sublayer patch's envEffect, read back; bad names refused", () => {
  const mod = withModInfo(newSublayer(), INFO);
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined);
  const patchOf = (document: ModDocument) => parseBnzon(modPatch(document, () => undefined, VERSIONS).text);
  assert.equal(patchOf(withWorldReset(mod, block.id, DEFAULT_WORLD_RESET)).envEffect, undefined, "absent: the level's");
  const none = withWorldReset(mod, block.id, { fog: true, actorDecor: false, envEffect: "none" });
  assert.equal(patchOf(none).envEffect, "none");
  const blizzard = withWorldReset(mod, block.id, { fog: true, actorDecor: false, envEffect: "EnvEffectIceLevelBlizzard" });
  assert.equal(patchOf(blizzard).envEffect, "EnvEffectIceLevelBlizzard");
  const saved = JSON.parse(JSON.stringify(blizzard)) as { placements: { worldReset?: Record<string, unknown> }[] };
  assert.equal(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.worldReset?.envEffect, "EnvEffectIceLevelBlizzard");
  const reset = saved.placements.find((placement) => placement.worldReset !== undefined)?.worldReset;
  assert.ok(reset !== undefined);
  reset["envEffect"] = "../Ice";
  assert.throws(() => readModDocument(saved, "mod"), /ambient effect/);
  const patch = JSON.parse(modPatch(blizzard, () => undefined, VERSIONS).text) as Record<string, unknown>;
  patch["envEffect"] = "Blizzard";
  assert.throws(() => parseBnzon(JSON.stringify(patch)), /ambient effect/);
});

test("a block saved as \"Default environment\" (before 2026-12-07) is read as a World mood block", () => {
  const saved = JSON.parse(JSON.stringify(withModInfo(newSublayer(), INFO))) as { placements: { assetKey: string; label: string }[] };
  const old = saved.placements.find((placement) => placement.assetKey === "builtin:WorldReset");
  assert.ok(old !== undefined);
  old.assetKey = "builtin:DefaultEnvironment";
  old.label = "Default environment";
  const read = readModDocument(saved, "mod").placements.find(isWorldResetBlock);
  assert.equal(read?.label, "World mood");
});

test("a block saved as \"World reset\" (before 2026-12-22) is read with its new name; a name of its own stays", () => {
  const saved = JSON.parse(JSON.stringify(withModInfo(newSublayer(), INFO))) as { placements: { assetKey: string; label: string }[] };
  const old = saved.placements.find((placement) => placement.assetKey === "builtin:WorldReset");
  assert.ok(old !== undefined);
  old.label = "World reset";
  assert.equal(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.label, "World mood");
  old.label = "Night of the reds";
  assert.equal(readModDocument(saved, "mod").placements.find(isWorldResetBlock)?.label, "Night of the reds");
});

test("an NPC with a balloon dialogue is a talking NPC, with its idle animation: one, two or three balloons, of its map or another", () => {
  const npc = { ...element("npc", [5, 0, 5]), className: "NpcSimple", unitName: "NpcMonkey" };
  const assets = new Map<string, CatalogueAsset>([["npc", asset("npc", npc)]]);
  const balloon = {
    kind: "balloon",
    lines: [
      { key: "TalkBalloon", texts: { USen: "This is your exit.", EUfr: "Voici ta sortie." }, switch: null },
      { key: "TalkBalloon_SwitchOn", texts: { USen: "", EUfr: "" }, switch: null },
    ],
  } as unknown as NpcDialogue;
  const layer = withModInfo(newGameLayer("RaceLevelStage", 3, null), INFO);
  const mod = withPlacement(layer, { assetKey: "npc", label: "Monkey", position: [8, 0, 1], rotation: [0, 90, 0], scale: [1, 1, 1], dialogue: balloon, waitAnim: 4 });
  const patch = parseBnzon(modPatch(mod, (placement) => assets.get(placement.assetKey), VERSIONS).text);
  const talking = patch.operations[0];
  assert.ok(talking?.operation === "addTalkingNpc");
  assert.deepEqual([talking.copyOf, talking.moveTo, talking.line, talking.lines, talking.afterSwitch], ["npc", [8, 0, 1], "This is your exit.", { USen: "This is your exit.", EUfr: "Voici ta sortie." }, null]);
  assert.ok(talking.set.some(({ field }) => field.join(".") === "WaitAnim"));
  assert.ok(talking.set.some(({ field }) => field.join(".") === "Rotate.Y"));
  // Two balloons: the others said too, each listening to its own switch of the mod.
  const low = withSwitch(layer, "Forest");
  const high = withSwitch(low.document, "Glacier");
  const twoBalloons = {
    kind: "balloon2",
    lines: [
      { key: "TalkBalloon", texts: { USen: "Hello." }, switch: null },
      { key: "TalkBalloon_SwitchLow", texts: { USen: "The forest is done." }, switch: { kind: "mod", id: low.id } },
      { key: "TalkBalloon_SwitchHigh", texts: { USen: "", EUfr: "Le glacier aussi." }, switch: { kind: "mod", id: high.id } },
    ],
  } as unknown as NpcDialogue;
  const two = withPlacement(high.document, { assetKey: "npc", label: "Villager", position: [8, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: twoBalloons, waitAnim: 4 });
  const made = modPatch(two, (placement) => assets.get(placement.assetKey), VERSIONS);
  assert.deepEqual(made.pending, []);
  const villager = parseBnzon(made.text).operations.find((operation) => operation.operation === "addTalkingNpc");
  assert.ok(villager?.operation === "addTalkingNpc");
  assert.equal(villager.fromMap, null, "a character of the map changed");
  assert.deepEqual(
    villager.moreBalloons.map((balloon) => [balloon.key, balloon.line, balloon.lines]),
    [
      ["SwitchLow", "The forest is done.", { USen: "The forest is done." }],
      ["SwitchHigh", "Le glacier aussi.", { EUfr: "Le glacier aussi." }],
    ],
  );
  const linkNames = villager.set.map(({ field }) => field.join("."));
  assert.ok(linkNames.includes("Links.NewSwitchEventChangeSave") && linkNames.includes("Links.NewSwitchEventChange2Save"), linkNames.join(", "));
  // A character of another map: copied from its own map, in a game layer and in a sublayer.
  const elsewhere = new Map<string, CatalogueAsset>([["npc", { ...asset("npc", npc), stage: "BranchLevelStage" }]]);
  const fromBranch = parseBnzon(modPatch(mod, (placement) => elsewhere.get(placement.assetKey), VERSIONS).text).operations[0];
  assert.ok(fromBranch?.operation === "addTalkingNpc");
  assert.equal(fromBranch.fromMap, "BranchLevelStage");
  // Made a conversation (the Dialogue tab's Type): talked to, its event file changed, its pages kept.
  const talk = {
    kind: "conversation",
    lines: [
      { key: "TalkMessage", texts: { USen: "Hello.\n\nThe exit is below." }, switch: null },
      { key: "TalkMessage_SwitchOn", texts: { USen: "Off you go!" }, switch: { kind: "mod", id: low.id } },
    ],
  } as unknown as NpcDialogue;
  const talking2 = withPlacement(low.document, { assetKey: "npc", label: "Monkey", position: [8, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: talk });
  const conversation = parseBnzon(modPatch(talking2, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations.find((operation) => operation.operation === "addTalkingNpc");
  assert.ok(conversation?.operation === "addTalkingNpc");
  assert.deepEqual([conversation.talk, conversation.line, conversation.messageModel], ["message", "Hello.\n\nThe exit is below.", null]);
  assert.deepEqual([conversation.afterSwitch?.talk, conversation.afterSwitch?.line], ["message", "Off you go!"]);
  const changes = new Map(conversation.set.map(({ field, value }) => [field.join("."), value]));
  assert.equal(changes.get("EventFileParamPath"), "SimpleLookCameraTalk_LookCameraTalk");
  assert.ok(changes.has("Links.SwitchEventChangeSave"));
  // A line still on a switch of the game (kept from the game's NPC): left out quietly, nothing "not in the patch".
  const gameSwitch = { ...talk, lines: talk.lines.map((line) => (line.key === "TalkMessage_SwitchOn" ? { ...line, switch: { kind: "game", id: "7c2a5790" } } : line)) } as NpcDialogue;
  const quiet = modPatch(withPlacement(low.document, { assetKey: "npc", label: "Monkey", position: [8, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: gameSwitch }), (placement) => assets.get(placement.assetKey), VERSIONS);
  assert.deepEqual(quiet.pending, []);
  // An NPC talking its own way: its event file left as it is.
  const own = parseBnzon(modPatch(mod, (placement) => new Map([["npc", asset("npc", { ...npc, fields: { ...npc.fields, EventFileParamPath: "SimpleBalloon_Balloon" } })]]).get(placement.assetKey), VERSIONS).text).operations[0];
  assert.ok(own?.operation === "addTalkingNpc" && !own.set.some(({ field }) => field.join(".") === "EventFileParamPath"));
});

test("an NPC that gives a banana: its three lines (givesBanana), then its banana held by it (givenBy); its lines needed", () => {
  const npc = { ...element("zebra", [5, 0, 5]), className: "Npc2AnimalTalkerZebra", unitName: "Npc2AnimalTalkerZebra", fields: { EventFileParamPath: "SimpleBalloon_Balloon" } };
  const assets = new Map<string, CatalogueAsset>([["zebra", { ...asset("zebra", npc), stage: "IceLevelStage" }]]);
  const giver = {
    kind: "banana",
    bananaName: { USen: "Banana of H", EUfr: "Banane de H" },
    lines: [
      { key: "BananaOffer", texts: { USen: "I have a banana for you.", EUfr: "J'ai une banane pour toi." }, switch: null },
      { key: "BananaGiving", texts: { USen: "Here it is!" }, switch: null },
      { key: "BananaAlreadyGiven", texts: { EUfr: "Tu as deja eu la mienne." }, switch: null },
    ],
  } as unknown as NpcDialogue;
  const sublayer = withModInfo(bareSublayer(), INFO);
  const mod = withPlacement(sublayer, { assetKey: "zebra", label: "H", position: [8, -20, 1], rotation: [0, 90, 0], scale: [1, 1, 1], dialogue: giver });
  const made = modPatch(mod, (placement) => assets.get(placement.assetKey), VERSIONS);
  assert.equal(made.blocker, null);
  assert.deepEqual(made.pending, []);
  const patch = parseBnzon(made.text);
  const [talking, banana] = patch.operations;
  assert.ok(talking?.operation === "addTalkingNpc" && banana?.operation === "addBanana");
  assert.equal(talking.givesBanana, true);
  assert.deepEqual([talking.fromMap, talking.copyOf, talking.talk, talking.line], ["IceLevelStage", "zebra", "message", "I have a banana for you."]);
  assert.deepEqual([talking.afterSwitch?.talk, talking.afterSwitch?.line, talking.thirdLine?.line], ["message", "Here it is!", "Tu as deja eu la mienne."]);
  assert.deepEqual(talking.thirdLine?.lines, { EUfr: "Tu as deja eu la mienne." });
  const fields = talking.set.map(({ field }) => field.join("."));
  assert.ok(!fields.includes("EventFileParamPath"), "the patcher names its own parameter file");
  assert.ok(fields.includes("Rotate.Y"));
  // Its banana: a copy of the game banana of the tested lots, 1.5 m above and 4.7 m behind it, held by the NPC.
  assert.deepEqual([banana.fromMap, banana.copyOf, banana.givenBy, banana.saveData], ["LakeLevelStage", "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb", talking.idSeed, true]);
  assert.ok(sublayer.kind === "sublayer");
  const arrival = sublayer.arrival.position;
  assert.deepEqual(banana.moveTo, [8 - arrival[0], -20 + 1.5 - arrival[1], 1 - 4.7 - arrival[2]].map((value) => Math.round(value * 1000) / 1000));
  assert.deepEqual([banana.name, banana.names], ["Banana of H", { USen: "Banana of H", EUfr: "Banane de H" }]);
  const preload = patch.operations.find((operation) => operation.operation === "addPreloadEntries");
  assert.ok(preload?.operation === "addPreloadEntries" && preload.entries.includes("Model/BananamondSub.BananamondSub.bfres"));
  // Its banana unnamed: "Banana of <the NPC>".
  const unnamed = withPlacement(sublayer, { assetKey: "zebra", label: "H", position: [8, -20, 1], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: { ...giver, bananaName: {} } });
  const plain = parseBnzon(modPatch(unnamed, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations[1];
  assert.ok(plain?.operation === "addBanana" && plain.name === "Banana of H" && plain.names === null);
  // An NPC that talks its own way in the game (Cranky): the same, its own event file not set either.
  const cranky = { ...npc, id: "cranky", className: "Npc2KongTalkerCrankyKong", unitName: "Npc2KongTalkerCrankyKong", fields: { EventFileParamPath: "SimpleTalkGetBanana_Balloon" } };
  const own = withPlacement(sublayer, { assetKey: "cranky", label: "C", position: [8, -20, 1], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: giver });
  const [crankyTalks, crankyBanana] = parseBnzon(modPatch(own, () => asset("cranky", cranky), VERSIONS).text).operations;
  assert.ok(crankyTalks?.operation === "addTalkingNpc" && crankyTalks.givesBanana && crankyBanana?.operation === "addBanana");
  assert.ok(!crankyTalks.set.some(({ field }) => field.join(".") === "EventFileParamPath"));
  // To the scripts, it is a giver: it appears and disappears as an NPC, never says a script's next line.
  const id = mod.placements[0]?.id ?? "";
  assert.equal(scriptTargetOf(mod, (placement) => assets.get(placement.assetKey), id)?.kind, "giver");
  // A line not written in any language: the export waits for it.
  const unwritten = { ...giver, lines: giver.lines.map((line) => (line.key === "BananaGiving" ? { ...line, texts: {} } : line)) } as NpcDialogue;
  const waiting = modPatch(withPlacement(sublayer, { assetKey: "zebra", label: "H", position: [8, -20, 1], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: unwritten }), (placement) => assets.get(placement.assetKey), VERSIONS);
  assert.deepEqual(waiting.blocker, { kind: "bananaLines", labels: ["H"] });
});

test("a game banana in a sublayer is a new collectable: copied from its map, saved, its names by language", () => {
  const banana = { ...element("banana", [5, 0, 5]), className: "Bananamond", unitName: "BananamondSub" };
  const assets = new Map<string, CatalogueAsset>([["banana", { ...asset("banana", banana), stage: "LakeLevelStage" }]]);
  const sublayer = withModInfo(bareSublayer(), INFO);
  const named = withPlacement(sublayer, {
    assetKey: "banana",
    label: "Banana",
    position: [8, -20, 1],
    rotation: [0, 90, 0],
    scale: [1, 1, 1],
    bananaName: { texts: { USen: "Deep down", EUfr: "Tout en bas" } },
  });
  const added = parseBnzon(modPatch(named, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations[0];
  assert.ok(added?.operation === "addBanana");
  assert.deepEqual([added.fromMap, added.copyOf, added.name, added.names, added.saveData], ["LakeLevelStage", "banana", "Deep down", { USen: "Deep down", EUfr: "Tout en bas" }, true]);
  assert.ok(added.set.some(({ field }) => field.join(".") === "Rotate.Y"));
  // Its names not read yet: the copy's label, which the patcher writes in every language.
  const unnamed = withPlacement(sublayer, { assetKey: "banana", label: "Banana", position: [8, -20, 1], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const plain = parseBnzon(modPatch(unnamed, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations[0];
  assert.ok(plain?.operation === "addBanana" && plain.name === "Banana" && plain.names === null);
  // A checkpoint stays a copy, with its names; without any, its label.
  const post = { ...element("post", [5, 0, 5]), className: "CheckPoint", unitName: "CheckPoint" };
  assets.set("post", { ...asset("post", post), stage: "BranchLevelStage" });
  const posted = withPlacement(sublayer, { assetKey: "post", label: "Checkpoint", position: [8, -20, 1], rotation: [0, 0, 0], scale: [1, 1, 1], checkpointName: { texts: { USen: "The Pier", EUfr: "Le quai" } } });
  const reread = readModDocument(JSON.parse(JSON.stringify(posted)), "mod");
  const copyOf = (document: ModDocument) => parseBnzon(modPatch(document, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations[0];
  const copied = copyOf(reread);
  assert.ok(copied?.operation === "copyObject");
  assert.deepEqual(copied.checkpointName, { name: "The Pier", names: { USen: "The Pier", EUfr: "Le quai" } });
  const cleared = copyOf(withPlacement(sublayer, { assetKey: "post", label: "Checkpoint", position: [8, -20, 1], rotation: [0, 0, 0], scale: [1, 1, 1], checkpointName: { texts: {} } }));
  assert.ok(cleared?.operation === "copyObject");
  assert.deepEqual(cleared.checkpointName, { name: "Checkpoint", names: null });
  // In a game layer, a banana stays a copy (its floor is not known there).
  const layer = withPlacement(withModInfo(newGameLayer("LakeLevelStage", 1, null), INFO), { assetKey: "banana", label: "Banana", position: [8, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1] });
  assert.equal(parseBnzon(modPatch(layer, (placement) => assets.get(placement.assetKey), VERSIONS).text).operations[0]?.operation, "copyObject");
});

test("a game layer's patch is applied by the patcher: the door turned, its switch copied, its link pointing to the copy", () => {
  const vector = (x: number, y: number, z: number): TaggedJson => ({ X: { $f32: x }, Y: { $f32: y }, Z: { $f32: z } });
  const placed = (id: string, x: number, links: Record<string, TaggedJson> = {}): TaggedJson => ({
    Id: id,
    Translate: vector(x, 0, 0),
    Rotate: vector(0, 0, 0),
    Scale: vector(1, 1, 1),
    Links: links,
  });
  const lake = [{ ObjectList: [placed("door", 10, { SwitchOn: [placed("switch", 10)] }), placed("switch", 10)] }];
  const lakeDoor = { ...asset("lakeDoor", element("door", [10, 0, 0], [LINK]), [], [element("switch", [10, 0, 0])]), stage: "Lake", scenario: 1 };
  const layer = withModInfo(newGameLayer("Race", 1, null), INFO);
  const mod = withPlacement(layer, { assetKey: "lakeDoor", label: "Door", position: [30, 0, 0], rotation: [0, 90, 0], scale: [1, 1, 1] });
  const patch = parseBnzon(modPatch(mod, () => lakeDoor, VERSIONS).text);
  const result = applyBnzonPatch(patch, inventedSource({ Lake: lake, Race: inventedMapJson() }));
  const scenarios = scenariosOf(result.files, "Race");
  assert.equal(countAt(scenarios, "0.ObjectList"), 2);
  const switchId = valueAt(scenarios, "0.ObjectList.0.Id");
  assert.notEqual(switchId, "switch");
  assert.deepEqual(valueAt(scenarios, "0.ObjectList.1.Rotate"), vector(0, 90, 0));
  assert.deepEqual(valueAt(scenarios, "0.ObjectList.1.Translate"), vector(30, 0, 0));
  assert.equal(valueAt(scenarios, "0.ObjectList.1.Links.SwitchOn.0.Id"), switchId, "the door reads its own switch's copy");
});

test("a new sublayer has a return cannon (deletable): the patch asks the patcher for it, relative to the arrival", () => {
  const mod = withModInfo(newSublayer(), { ...INFO, sublayerNames: ["Cave", "Grotto", "Too many"] }) as Extract<ModDocument, { kind: "sublayer" }>;
  const cannon = mod.placements[0];
  assert.ok(cannon !== undefined && isReturnCannon(cannon) && cannon.pinned);
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const made = patch.operations.find((operation) => operation.operation === "addReturnCannon");
  assert.ok(made?.operation === "addReturnCannon");
  const arrival = mod.arrival.position;
  assert.deepEqual(made.position, [cannon.position[0] - arrival[0], cannon.position[1] - arrival[1], cannon.position[2] - arrival[2]]);
  assert.equal(made.rotationY, 90);
  // The layers' names: one per layer (2 here), the rest left out.
  assert.deepEqual(patch.sublayerNames, ["Cave", "Grotto"]);
  // Deleted: no cannon asked for.
  const without = withoutPlacements(mod, [cannon.id]);
  assert.ok(!parseBnzon(modPatch(without, assetOf, VERSIONS).text).operations.some((operation) => operation.operation === "addReturnCannon"));
});

test("a new sublayer's World mood block is a copy of the game's YFogInvalidArea, at its centre, its ball around the box", () => {
  const mod = withModInfo(newSublayer(), INFO) as Extract<ModDocument, { kind: "sublayer" }>;
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined && block.pinned);
  const copy = parseBnzon(modPatch(mod, assetOf, VERSIONS).text).operations.find(
    (operation) => operation.operation === "copyObject" && operation.idSeed === `${block.id}/default-environment`,
  );
  assert.ok(copy?.operation === "copyObject");
  assert.deepEqual([copy.fromMap, copy.objectId, copy.toList], ["LakeLevelStage", "51333239-b0e7-4fc2-907f-4f5729b4e971", "AreaList"]);
  const arrival = mod.arrival.position;
  assert.deepEqual(copy.moveTo, [0 - arrival[0], 0 - arrival[1], 0 - arrival[2]]);
  // The game's zone is a ball in its box: every corner of the box drawn is inside it, and it goes little above and below it.
  const half = ["X", "Y", "Z"].map((axis) => {
    const value = copy.set.find(({ field }) => field.join(".") === `Scale.${axis}`)?.value as { bytes: Uint8Array };
    return Buffer.from(value.bytes).readFloatLE(0) * 5;
  });
  assert.ok([0, 1, 2].reduce((sum, axis) => sum + ((block.scale[axis as 0 | 1 | 2] * 5) / half[axis]!) ** 2, 0) <= 1.001, `corners inside: ${half}`);
  assert.equal(Math.round(half[1]!), Math.round(block.scale[1] * 5 * 1.2));
  // Deleted: no block.
  assert.ok(!modPatch(withoutPlacements(mod, [block.id]), assetOf, VERSIONS).text.includes("default-environment"));
});

test("a sublayer's floor boxes are declared in its header (relative to the arrival), for the patcher to make", () => {
  const mod = withModInfo(newSublayer(), INFO) as Extract<ModDocument, { kind: "sublayer" }>;
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  assert.ok(patch.floorBoxes !== null);
  const landing = mod.placements.find((placement) => floorBoxOf(placement) === "landing")!;
  const arrival = mod.arrival.position;
  assert.deepEqual(patch.floorBoxes.landing, {
    position: [landing.position[0] - arrival[0], landing.position[1] - arrival[1], landing.position[2] - arrival[2]],
    scale: [6, 2, 6],
  });
  assert.ok(!patch.operations.some((operation) => operation.operation === "copyObject" && operation.idSeed.includes(landing.id)), "not a copy");
  const camera = mod.placements.find((placement) => placement.assetKey === "builtin:IntroCamera")!;
  assert.deepEqual(patch.introCamera, [camera.position[0] - arrival[0], camera.position[1] - arrival[1], camera.position[2] - arrival[2]], "the intro camera: its place only");
});

test("a copy of an imported model is a piece of the patcher's own voxels, its elements STL files of the package; read back", () => {
  // A cube of 4 m in rock (12 triangles), its bottom centre at 0.
  const corner = (i: number): number[] => [i & 1 ? 2 : -2, i & 2 ? 4 : 0, i & 4 ? 2 : -2];
  const faces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]] as const;
  const cube = new Float32Array(faces.flatMap(([a, b, c, d]) => [...corner(a), ...corner(b), ...corner(c), ...corner(a), ...corner(c), ...corner(d)]));
  const made = withModel(withModInfo(newSublayer(), INFO), {
    name: "Cube",
    cellSize: 1,
    elements: [{ name: "cube", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(cube) }],
  });
  let mod = withPlacement(made.document, { assetKey: modelKey(made.id), label: "Cube", position: [10, 0, 5], rotation: [0, 45, 0], scale: [2, 1, 2] });
  mod = withPlacement(mod, { assetKey: modelKey(made.id), label: "Cube", position: [-10, 0, 5], rotation: [0, 0, 0], scale: [1, 1, 1] });
  // Read back from the session as it was saved.
  assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(mod)), "mod"), mod);
  const exported = modPatch(mod, assetOf, VERSIONS);
  assert.deepEqual([...exported.assets.keys()], ["models/m1/element1.stl"]);
  assert.deepEqual(readStl(exported.assets.get("models/m1/element1.stl") ?? new Uint8Array()), cube);
  const pieces = parseBnzon(exported.text).operations.filter((operation) => operation.operation === "addVoxelPiece");
  assert.equal(pieces.length, 2);
  const [first] = pieces;
  assert.ok(first !== undefined && first.operation === "addVoxelPiece" && first.source.kind === "model");
  assert.deepEqual(first.source.elements, [{ file: "models/m1/element1.stl", material: "Rock_Type_00" }]);
  assert.deepEqual([first.source.rotation, first.source.scale, first.source.cellSize], [[0, 45, 0], [2, 1, 2], 1]);
  assert.equal(first.partsType, "MapObjDefault");
  // Each cell size gets the game's piece type drawn on that size (the type sets how finely the game draws it).
  for (const metres of PIECE_CELL_SIZES) {
    const sized = withModel(withModInfo(newSublayer(), INFO), { name: "Cube", cellSize: metres, elements: [{ name: "cube", material: "Rock_Type_00", palette: null, triangles: encodeTriangles(cube) }] });
    const copy = withPlacement(sized.document, { assetKey: modelKey(sized.id), label: "Cube", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    const piece = parseBnzon(modPatch(copy, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
    assert.ok(piece !== undefined && piece.operation === "addVoxelPiece");
    assert.equal(CELL_SIZE_BY_PARTS_TYPE[piece.partsType], metres, piece.partsType);
    assert.equal(PIECE_TYPES[String(metres)], piece.partsType);
  }
  // Without its model, a copy is counted as missing.
  assert.deepEqual(modPatch(withoutModel(mod, made.id), assetOf, VERSIONS).pending, []);
  assert.equal(withoutModel(mod, made.id).placements.some((placement) => placement.assetKey === modelKey(made.id)), false);
});

test("a Write / Erase / Dig block in the form of an imported model: its STL files in the package, read back; gone with its model", () => {
  const corner = (i: number): number[] => [i & 1 ? 2 : -2, i & 2 ? 4 : 0, i & 4 ? 2 : -2];
  const faces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]] as const;
  const cube = new Float32Array(faces.flatMap(([a, b, c, d]) => [...corner(a), ...corner(b), ...corner(c), ...corner(a), ...corner(c), ...corner(d)]));
  const made = withModel(withModInfo(newSublayer(), INFO), {
    name: "Cube",
    cellSize: 1,
    elements: [{ name: "cube", material: "Soil_Type_00", palette: null, triangles: encodeTriangles(cube) }],
  });
  let mod = withPlacement(made.document, newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }));
  const writeId = mod.placements.at(-1)!.id;
  mod = withPlacement(mod, { ...newVoxelSolid([1, 1, 0], { form: "model", effect: "erase" }), solid: { form: "model", effect: "erase", material: "Rock_Type_00", model: made.id }, scale: [1, 2, 1] });
  assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(mod)), "mod"), mod);
  const exported = modPatch(mod, assetOf, VERSIONS);
  assert.deepEqual([...exported.assets.keys()], ["models/m1/element1.stl"]);
  const piece = parseBnzon(exported.text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(piece !== undefined && piece.operation === "addVoxelPiece" && piece.source.kind === "solids");
  const [, cut] = piece.source.solids;
  assert.deepEqual(cut?.model, [{ file: "models/m1/element1.stl", material: "Soil_Type_00" }]);
  assert.deepEqual(cut?.size, [1, 2, 1], "a model's size is its stretch");
  // A model block whose model is deleted becomes a cube.
  const without = withoutModel(mod, made.id);
  assert.equal(without.placements.find((placement) => placement.solid !== undefined && placement.id !== writeId)?.solid?.form, "cube");
  assert.equal(without.placements.find((placement) => placement.solid !== undefined && placement.id !== writeId)?.solid?.model, undefined);
});


test("an intro camera's two cameras go to the patch as its rail camera (offsets made relative to the arrival), saved and read back", async () => {
  const { withIntroCamera, withFloorBoxes, withIntroCameras, introCamerasOf, isIntroCamera, DEFAULT_INTRO_CAMERAS } = await import("../../editor/viewer/modDocument.ts");
  const mod = withModInfo(withIntroCamera(withFloorBoxes(bareSublayer())), INFO);
  const camera = mod.placements.find(isIntroCamera)!;
  type Rail = { keys: { camera: { X: number; Y: number; Z: number }; target: { X: number; Y: number; Z: number } }[]; duration: number };
  const introOf = (document: ModDocument): { position: { X: number; Y: number; Z: number }; rail: Rail } =>
    (JSON.parse(modPatch(document, assetOf, VERSIONS).text) as Record<string, never>)["introCamera"]!;
  const plain = introOf(mod);
  assert.equal(plain.rail.keys.length, 2, "always the rail camera, the game's framing by default");
  assert.equal(plain.rail.duration, 472);
  const framed = withIntroCameras(mod, camera.id, { start: { camera: [0, 0, 20], target: [0, 0, 0] }, end: { camera: [30, 10, 0], target: [5, 0, 0] }, duration: 1200 });
  const rail = introOf(framed).rail;
  const at = introOf(framed).position;
  assert.deepEqual([rail.keys[1]!.camera.X - at.X, rail.keys[1]!.camera.Y - at.Y, rail.keys[1]!.camera.Z - at.Z], [30, 10, 0]);
  assert.deepEqual([rail.keys[1]!.target.X - at.X, rail.keys[1]!.target.Z - at.Z], [5, 0]);
  assert.equal(rail.duration, 1200);
  assert.ok(parseBnzon(modPatch(framed, assetOf, VERSIONS).text).introRail !== undefined);
  const reread = readModDocument(JSON.parse(JSON.stringify(framed)), "d");
  assert.equal(introCamerasOf(reread.placements.find(isIntroCamera)!).duration, 1200);
  // The framing saved before the rail camera (one line) is read as two cameras on that line.
  const old = JSON.parse(JSON.stringify(mod)) as { placements: Record<string, unknown>[] };
  old.placements.find((placement) => placement["assetKey"] === "builtin:IntroCamera")!["introFraming"] = { angleH: 90, angleV: 0, startDistance: 20, endDistance: 80, duration: 360 };
  const converted = introCamerasOf(readModDocument(old, "d").placements.find(isIntroCamera)!);
  assert.ok(Math.abs(converted.end.camera[0] - 80) < 1e-9 && Math.abs(converted.end.camera[2]) < 1e-9);
  assert.equal(withIntroCameras(framed, camera.id, DEFAULT_INTRO_CAMERAS).placements.find(isIntroCamera)!.introCameras, undefined);
});

test("a return camera is written only when it shows a view of its own, and saved and read back either way", async () => {
  const { withReturnCamera, withIntroCamera, withFloorBoxes, withIntroCameras, withReturnCameraSame, introCamerasOf, isIntroCamera, isReturnCamera, showsIntroView } = await import("../../editor/viewer/modDocument.ts");
  const intro = { start: { camera: [0, 0, 20] as const, target: [0, 0, 0] as const }, end: { camera: [30, 10, 0] as const, target: [5, 0, 0] as const }, duration: 1200 };
  const base = withIntroCamera(withFloorBoxes(bareSublayer()));
  const mod = withModInfo(withReturnCamera(withIntroCameras(base, base.placements.find(isIntroCamera)!.id, intro)), INFO);
  const back = mod.placements.find(isReturnCamera)!;
  const headerOf = (document: ModDocument) => JSON.parse(modPatch(document, assetOf, VERSIONS).text) as { introCamera: { rail: { duration: number } }; returnCamera?: { position: object; rail: { duration: number } } };
  assert.ok(showsIntroView(back) && back.pinned, "at first the intro's view, as in the mods made before it");
  assert.equal(headerOf(mod).returnCamera, undefined);
  // Its own: a copy of the intro's to start from, then changed alone.
  const own = withReturnCameraSame(mod, back.id, false);
  assert.deepEqual(introCamerasOf(own.placements.find(isReturnCamera)!), intro);
  assert.deepEqual(headerOf(own).returnCamera, headerOf(own).introCamera);
  const shorter = withIntroCameras(own, back.id, { ...intro, duration: 90 });
  assert.equal(headerOf(shorter).returnCamera?.rail.duration, 90);
  assert.equal(headerOf(shorter).introCamera.rail.duration, 1200);
  assert.equal(parseBnzon(modPatch(shorter, assetOf, VERSIONS).text).returnRail?.duration, 90);
  // Ticked again, then unticked: its own view comes back.
  const same = withReturnCameraSame(shorter, back.id, true);
  assert.equal(headerOf(same).returnCamera, undefined);
  const reread = readModDocument(JSON.parse(JSON.stringify(same)), "d");
  assert.ok(showsIntroView(reread.placements.find(isReturnCamera)!));
  assert.equal(introCamerasOf(withReturnCameraSame(reread, back.id, false).placements.find(isReturnCamera)!).duration, 90);
});

test("a block's sides, round edges and relief go to the patch's solids, read back the same, and are saved", async () => {
  const { newVoxelSolid, withVoxelSolid, voxelSolidOf } = await import("../../editor/viewer/modDocument.ts");
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, newVoxelSolid([0, 0, 0], { form: "cylinder", effect: "write" }));
  const id = mod.placements[0]!.id;
  mod = withVoxelSolid(mod, id, { ...voxelSolidOf(mod.placements[0]!), sides: 6, rounding: 1.5, relief: { noise: "worley", strength: 2, size: 6, seed: 42 } });
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const piece = patch.operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "solids");
  const solid = piece.source.solids[0]!;
  assert.equal(solid.sides, 6);
  assert.equal(solid.rounding, 1.5);
  assert.deepEqual(solid.relief, { noise: "worley", strength: 2, size: 6, seed: 42 });
  const reread = readModDocument(JSON.parse(JSON.stringify(mod)), "d");
  assert.deepEqual(voxelSolidOf(reread.placements[0]!).relief, { noise: "worley", strength: 2, size: 6, seed: 42 });
  // A cube keeps no sides (a cylinder's only).
  const cube = withVoxelSolid(mod, id, { ...voxelSolidOf(mod.placements[0]!), form: "cube" });
  const cubePiece = parseBnzon(modPatch(cube, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(cubePiece?.operation === "addVoxelPiece" && cubePiece.source.kind === "solids" && cubePiece.source.solids[0]!.sides === undefined);
});

test("a relief turned off keeps its settings in the mod, but is neither exported nor baked; turned on again, it is", async () => {
  const { newVoxelSolid, withVoxelSolid, voxelSolidOf } = await import("../../editor/viewer/modDocument.ts");
  const { previewJobs, readPreviewJobs } = await import("../../editor/viewer/terrainPreview.ts");
  const relief = { noise: "perlin", strength: 4, size: 8, seed: 3 } as const;
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }));
  const id = mod.placements[0]!.id;
  const off = withVoxelSolid(mod, id, { ...voxelSolidOf(mod.placements[0]!), relief, reliefOff: true });
  const piece = parseBnzon(modPatch(off, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "solids");
  assert.equal(piece.source.solids[0]!.relief, undefined);
  const reread = readModDocument(JSON.parse(JSON.stringify(off)), "d");
  assert.deepEqual(voxelSolidOf(reread.placements[0]!).relief, relief);
  assert.equal(voxelSolidOf(reread.placements[0]!).reliefOff, true);
  const jobs = readPreviewJobs(JSON.parse(JSON.stringify(previewJobs(off.placements, () => undefined))));
  assert.ok(jobs.length > 0 && jobs.every((job) => (job.solids ?? []).every((solid) => solid.relief === undefined)));
  const { reliefOff: _, ...cleaned } = voxelSolidOf(off.placements[0]!);
  const back = withVoxelSolid(off, id, cleaned);
  const onPiece = parseBnzon(modPatch(back, assetOf, VERSIONS).text).operations.find((operation) => operation.operation === "addVoxelPiece");
  assert.ok(onPiece?.operation === "addVoxelPiece" && onPiece.source.kind === "solids");
  assert.deepEqual(onPiece.source.solids[0]!.relief, relief);
  assert.throws(() => readModDocument({ ...JSON.parse(JSON.stringify(off)), placements: [{ ...JSON.parse(JSON.stringify(off.placements[0])), solid: { ...voxelSolidOf(off.placements[0]!), reliefOff: false } }] }, "d"), /reliefOff/);
});

test("a mod keeps its own copy of each asset it places (one per asset, no picture): it exports without the catalogue", async () => {
  const { withModAsset, modAssetOf, withUsedAssetsOnly } = await import("../../editor/viewer/modDocument.ts");
  const pictured: CatalogueAsset = { ...ASSETS.get("rock")!, picture: { image: "data:image/png;base64,AAAA", frames: 8 }, category: "Rocks" };
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  for (const x of [0, 10, 20]) {
    mod = withPlacement(withModAsset(mod, pictured), { assetKey: "rock", label: "Rock", position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  assert.deepEqual(Object.keys(mod.assets ?? {}), ["rock"], "one copy for three copies placed");
  assert.equal(modAssetOf(mod, "rock")?.picture, null, "the catalogue's picture is not kept");
  assert.equal(modAssetOf(mod, "rock")?.category, null);
  // Saved and read back, then exported with no catalogue at all: every copy is there.
  const reread = readModDocument(JSON.parse(JSON.stringify(mod)), "mod");
  const made = modPatch(reread, (placement) => modAssetOf(reread, placement.assetKey), VERSIONS);
  assert.deepEqual(made.pending, []);
  assert.equal(operations(made.text).filter((operation) => operation["operation"] === "copyObject").length, 3);
  // Its copies deleted, a saved mod keeps no asset; an asset under another key is refused.
  assert.equal(withUsedAssetsOnly(withoutPlacements(mod, mod.placements.map((placement) => placement.id))).assets, undefined);
  assert.throws(() => readModDocument({ ...JSON.parse(JSON.stringify(mod)), assets: { other: modAssetOf(mod, "rock") } }, "mod"), /under its own key/);
});

test("a water piece copied whole (a floating ball) keeps the palette of its map; another copy names none; read back", () => {
  const ball: CapturedElement = { ...element("ball", [0, 10, 0]), className: "WaterVoxelFixMapParts", unitName: "LakeLevelWaterParts00" };
  const balls = new Map<string, CatalogueAsset>([["ball", { ...asset("ball", ball), stage: "LakeLevelStage", scenario: 1 }], ...ASSETS]);
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, { assetKey: "ball", label: "Ball", position: [0, 10, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const made = modPatch(mod, (placement) => balls.get(placement.assetKey), VERSIONS, (copied) => (copied.stage === "LakeLevelStage" ? "LakeLevel00" : "RaceLevel00"));
  const copies = operations(made.text).filter((operation) => operation["operation"] === "copyObject");
  assert.deepEqual(copies.map((operation) => [operation["objectId"], operation["palette"]]), [["ball", "LakeLevel00"], ["rock", undefined]]);
  const read = parseBnzon(made.text).operations.find((operation) => operation.operation === "copyObject" && operation.objectId === "ball");
  assert.ok(read?.operation === "copyObject" && read.palette === "LakeLevel00");
  const bad = JSON.parse(made.text) as { operations: Record<string, unknown>[] };
  bad.operations.find((operation) => operation["objectId"] === "ball")!["palette"] = "../Lake";
  assert.throws(() => parseBnzon(JSON.stringify(bad)), /palette must be the name of a game palette/);
});

test("a Water block is a swim zone of its type and a surface of its look on its top, stretched, the lake's put back on its middle; read back", () => {
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, { ...newWaterBlock([10, 20, 30]), scale: [2.6, 0.8, 2.6], rotation: [0, 90, 0] });
  const id = mod.placements.at(-1)?.id ?? "";
  mod = withWater(mod, id, { type: "poison", look: "lake" });
  const made = modPatch(mod, assetOf, VERSIONS);
  const copies = operations(made.text).filter((operation) => operation["operation"] === "copyObject");
  const zone = copies.find((operation) => operation["idSeed"] === `${id}/water-zone`);
  const surface = copies.find((operation) => operation["idSeed"] === `${id}/water-surface`);
  assert.equal(zone?.["objectId"], WATER_ZONES.poison.id);
  assert.equal(surface?.["objectId"], WATER_SURFACES.lake.id);
  const f32 = (operation: Record<string, unknown> | undefined, field: string): number => ((operation?.["set"] as Record<string, { $f32: number }>)[field]?.$f32 ?? Number.NaN);
  // The zone: where the block is (its top under the click), of its size, turned around the vertical only.
  assert.deepEqual([f32(zone, "Scale.X"), f32(zone, "Scale.Y"), f32(zone, "Scale.Z"), f32(zone, "Rotate.X"), f32(zone, "Rotate.Y")], [2.6, 0.8, 2.6, 0, 90]);
  // The lake's model is 55 m across, its top middle at (0, -2.5, -36): stretched to 26 m, turned 90°, put back on the block.
  const stretch = 26 / 55;
  assert.ok(Math.abs(f32(surface, "Scale.X") - stretch) < 1e-3 && Math.abs(f32(surface, "Scale.Z") - stretch) < 1e-3);
  const zoneAt = zone?.["moveTo"] as { X: number; Y: number; Z: number };
  const surfaceAt = surface?.["moveTo"] as { X: number; Y: number; Z: number };
  assert.ok(Math.abs(surfaceAt.X - (zoneAt.X + 36 * stretch)) < 1e-3, "the lake's offset along Z, turned 90°, is taken off along X");
  assert.ok(Math.abs(surfaceAt.Y - (zoneAt.Y + 4 + 2.5)) < 1e-3, "on the zone's top, the model's top at it");
  assert.ok(Math.abs(surfaceAt.Z - zoneAt.Z) < 1e-3);
  const preload = operations(made.text).find((operation) => operation["operation"] === "addPreloadEntries");
  assert.ok(WATER_SURFACES.lake.preload.every((line) => (preload?.["entries"] as string[]).includes(line)));
  // Saved and read back; a bad type is refused.
  const saved = JSON.parse(JSON.stringify(mod)) as { placements: { id: string; water?: Record<string, unknown> }[] };
  assert.deepEqual(readModDocument(saved, "mod").placements.find((placement) => placement.id === id)?.water, { type: "poison", look: "lake" });
  const last = saved.placements.find((placement) => placement.id === id);
  assert.ok(last?.water !== undefined);
  last.water["type"] = "lava";
  assert.throws(() => readModDocument(saved, "mod"), /type must be one of normal, poison, icy/);
});

test("a region is left out of the export: the same patch as without it, nothing of its name or notes, no lost asset", () => {
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [100, 50, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const without = modPatch(mod, assetOf, VERSIONS);
  let regions = withPlacement(mod, { ...newRegionPlacement(mod, [100, 50, 0]), label: "Secret village" });
  const id = regions.placements.at(-1)?.id ?? "";
  const described = withRegionDescription(regions, id, "Snowmen live here.");
  assert.ok(typeof described !== "string");
  const noted = withRegionTaskAdded(described, id, "Add a lamp");
  assert.ok(typeof noted !== "string");
  regions = noted;
  const made = modPatch(regions, assetOf, VERSIONS);
  assert.equal(made.text, without.text);
  assert.deepEqual(made.pending, without.pending);
  assert.ok(!/Secret village|Snowmen|Add a lamp|Region/.test(made.text));
});

test("no name or dialogue typed in the editor reaches the patch as anything but its text", () => {
  // An element named as a code, or with hidden characters: its name in the game is its plain text.
  const banana = { ...element("banana", [5, 0, 5]), className: "Bananamond", unitName: "BananamondSub" };
  const npc = { ...element("npc", [5, 0, 5]), className: "NpcSimple", unitName: "NpcMonkey" };
  const assets = new Map<string, CatalogueAsset>([["banana", asset("banana", banana)], ["npc", asset("npc", npc)]]);
  const made = (document: Parameters<typeof modPatch>[0]): ReturnType<typeof modPatch> => modPatch(document, (placement) => assets.get(placement.assetKey), VERSIONS);
  const placed = { position: [8, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1] } as const;
  const named = made(withPlacement(withModInfo(bareSublayer(), { ...INFO, name: "Ca\u202eve\u200b", author: "Me\u0007" }), { assetKey: "banana", label: 'Gold[[999.7:ffff]]\u202e "}],"x":1', ...placed }));
  const patch = parseBnzon(named.text);
  assert.deepEqual([patch.name, patch.author, patch.idNamespace], ["Cave", "Me", "kongrade-editor/mods/Me/Cave"]);
  const added = patch.operations.find((operation) => operation.operation === "addBanana");
  assert.ok(added?.operation === "addBanana");
  assert.equal(added.name, 'Gold "}],"x":1', "quotes and brackets stay a text");
  assert.equal(patch.operations.length, parseBnzon(made(withPlacement(withModInfo(bareSublayer(), INFO), { assetKey: "banana", label: "Gold", ...placed })).text).operations.length, "nothing added");
  // A dialogue with a mark that is not a code of the game keeps the mod from being exported, saying whose it is.
  const says = (text: string): ReturnType<typeof modPatch>["blocker"] =>
    made(withPlacement(withModInfo(bareSublayer(), INFO), { assetKey: "npc", label: "Monkey", ...placed, dialogue: { kind: "balloon", lines: [{ key: "TalkBalloon", texts: { USen: "Hi", EUfr: text }, switch: null }] } as unknown as NpcDialogue })).blocker;
  assert.deepEqual(says("Salut [[999.7:ffffffff]]"), { kind: "unknownCodes", labels: ["Monkey"] });
  assert.equal(says("Salut [[0.3:0001]]toi[[0.3:ffff]] [ok]"), null);
});
