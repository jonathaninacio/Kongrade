/**
 * "Bake together" (editor/viewer/bakeTogether.ts, bakedGroups.ts): Write blocks of one material and one cell size make
 * one voxel piece; why some cannot; what they share; what ends it; and what the export, Create's Bake and the scripts
 * make of them.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { distanceToSolid } from "../../core/voxel/solids.ts";
import { bakedGroupOf, bakedLeads, bakedNames, withPlaceOf } from "../../editor/viewer/bakedGroups.ts";
import { bakeProblem, bakeProblemText, BAKED_BLOCKS_MAX, groupProblem, joinProblem, scriptsUsing, withBakedApart, withBakedKept, withBakedTogether } from "../../editor/viewer/bakeTogether.ts";
import {
  encodeTriangles,
  groupMembers,
  modelsOf,
  newSublayer,
  newVoxelSolid,
  readModDocument,
  voxelSolidOf,
  withAddedToGroup,
  withGroup,
  withGroupRenamed,
  withModel,
  withModInfo,
  withoutGroup,
  withoutPlacements,
  withPastedPlacements,
  withPlacement,
  withPlacementCellSize,
  withVoxelSolid,
  type ImportedModelElement,
  type ModDocument,
  type ModPlacement,
} from "../../editor/viewer/modDocument.ts";
import { modPatch, scriptTargetOf } from "../../editor/viewer/modExport.ts";
import { previewJobs, readPreviewJobs, solidOfBlockSolid, writeBlockPieces } from "../../editor/viewer/terrainPreview.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY, scriptOf, type Script } from "../../editor/viewer/scriptBlock.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Cave", layerCount: 2, sublayerNames: [] as string[], author: "Me", version: "1.0", description: "Dark.", contact: "", website: null, releaseNotes: null };
const none = (): undefined => undefined;

/** Three cubes in a row (each touches the next), a ball beside them, and an Erase block over the second cube. */
function bow(): ModDocument {
  let document: ModDocument = withModInfo({ ...newSublayer(), placements: [] }, INFO);
  for (const [index, name] of ["Knot", "Left loop", "Right loop"].entries()) {
    document = withPlacement(document, { ...newVoxelSolid([index * 5, 0, 0], { form: "cube", effect: "write" }), label: name });
  }
  document = withPlacement(document, { ...newVoxelSolid([100, 0, 0], { form: "sphere", effect: "write" }), label: "Ball" });
  return withPlacement(document, { ...newVoxelSolid([5, 3, 0], { form: "cube", effect: "erase" }), label: "Notch" });
}

const BOW = ["p1", "p2", "p3"];

function baked(document: ModDocument, ids: readonly string[] = BOW): ModDocument {
  const made = withBakedTogether(document, ids);
  assert.ok(made !== null);
  return made.document;
}

const scriptPlacement = (script: Script): Omit<ModPlacement, "id" | "pinned"> => ({ assetKey: SCRIPT_KEY, label: "Bow breaks", position: [0, 20, 0], rotation: [0, 0, 0], scale: [1, 1, 1], script });
const at = (document: ModDocument, id: string): ModPlacement => document.placements.find((placement) => placement.id === id)!;
const withMaterial = (document: ModDocument, id: string, material: string): ModDocument => withVoxelSolid(document, id, { ...voxelSolidOf(at(document, id)), material });

test("blocks baked together are a new group, or keep the group they were", () => {
  const made = withBakedTogether(bow(), BOW);
  assert.equal(made?.name, "Group001");
  assert.equal(made?.blocks, 3);
  assert.deepEqual(groupMembers(made!.document, "Group001"), BOW);
  assert.deepEqual(bakedNames(made!.document.placements), ["Group001"]);
  assert.deepEqual(bakedGroupOf(made!.document.placements, "p2")?.members.map((member) => member.id), BOW);
  assert.deepEqual([...bakedLeads(made!.document.placements)], [["p1", "p1"], ["p2", "p1"], ["p3", "p1"]]);
  const named = withGroupRenamed(withGroup(bow(), BOW)!.document, "Group001", "Gift 3 bow");
  assert.equal(withBakedTogether(named, BOW)?.name, "Gift 3 bow");
  // A part of a group leaves it for a new one.
  assert.equal(withBakedTogether(named, ["p1", "p2"])?.name, "Group001");
});

test("why blocks cannot be baked together, in words", () => {
  const document = bow();
  const why = (changed: ModDocument, ids: readonly string[]): string | null => {
    const problem = bakeProblem(changed, ids);
    assert.equal(withBakedTogether(changed, ids) === null, problem !== null);
    return problem === null ? null : bakeProblemText(problem);
  };
  assert.equal(why(document, [...BOW, "p4"]), null);
  assert.match(why(document, ["p1"]) ?? "", /Choose two or more/);
  assert.match(why(document, ["p1", "p5"]) ?? "", /Notch is not a Write block/);
  assert.match(why(withMaterial(document, "p2", "Money_Type_01"), BOW) ?? "", /Left loop is Money_Type_01, the others are Rock_Type_00\.$/);
  assert.match(why(withMaterial(document, "p2", "Money_Type_01"), ["p1", "p2"]) ?? "", /Left loop is Money_Type_01, the other is Rock_Type_00\.$/);
  assert.match(why(withPlacementCellSize(document, "p1", 0.5), BOW) ?? "", /Knot has cells of 0\.5 m, the others have cells of 1\.2 m/);
  const palette = { ...document, placements: document.placements.map((placement) => (placement.id === "p3" ? { ...placement, palette: "2DStage04" } : placement)) };
  assert.match(why(palette, BOW) ?? "", /Right loop is Rock_Type_00 of 2DStage04, the others are Rock_Type_00\.$/, "the same slot of another palette is another material");
  const far = { ...document, placements: document.placements.map((placement) => (placement.id === "p3" ? { ...placement, position: [600, 0, 0] as const } : placement)) };
  assert.match(why(far as ModDocument, BOW) ?? "", /too far apart/);
  let many = { ...document, placements: [] as ModPlacement[] } as ModDocument;
  for (let index = 0; index <= BAKED_BLOCKS_MAX; index++) {
    many = withPlacement(many, newVoxelSolid([index, 0, 0], { form: "cube", effect: "write" }));
  }
  assert.match(why(many, many.placements.map((placement) => placement.id)) ?? "", /At most 200 blocks .* here 201/);
});

test("a model block is baked with others when all its elements are of their material", () => {
  const triangles = encodeTriangles(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]));
  const element = (name: string, material: string): ImportedModelElement => ({ name, material, palette: null, triangles });
  let document = withModel(bow(), { id: "m1", name: "Bust", cellSize: 1, elements: [element("Head", "Rock_Type_00"), element("Hat", "Money_Type_00")] }).document;
  document = withVoxelSolid(document, "p2", { ...voxelSolidOf(at(document, "p2")), form: "model", model: "m1" });
  assert.equal(modelsOf(document).length, 1);
  assert.deepEqual(bakeProblem(document, BOW), { kind: "severalMaterials", label: "Left loop" });
  document = withVoxelSolid(document, "p2", { ...voxelSolidOf(at(document, "p2")), partMaterials: [null, "Rock_Type_00"] });
  assert.equal(bakeProblem(document, BOW), null);
  // The piece's new material goes to every element of the model.
  const before = baked(document);
  const changed = withBakedKept(withMaterial(before, "p1", "Money_Type_01"), before);
  assert.deepEqual(voxelSolidOf(at(changed, "p2")).partMaterials, ["Money_Type_01", "Money_Type_01"]);
  assert.deepEqual(bakedNames(changed.placements), ["Group001"]);
});

test("the export makes one voxel piece of the group, its name in the comment, cut by what overlaps any of its blocks", () => {
  const apart = parseBnzon(modPatch(bow(), none, VERSIONS).text).operations.filter((operation) => operation.operation === "addVoxelPiece");
  assert.equal(apart.length, 4);
  const document = withGroupRenamed(baked(bow()), "Group001", "Gift 3 bow");
  const exported = modPatch(document, none, VERSIONS);
  const pieces = parseBnzon(exported.text).operations.filter((operation) => operation.operation === "addVoxelPiece");
  assert.equal(pieces.length, 2, "the bow, the ball");
  const [piece] = pieces;
  assert.ok(piece?.operation === "addVoxelPiece" && piece.source.kind === "solids");
  assert.deepEqual(piece.source.solids.map((solid) => solid.effect), ["write", "write", "write", "erase"]);
  assert.match(exported.text, /MOD: Gift 3 bow, a Write block \(3 baked together\) cut by 1/);
  assert.equal(pieces.map((each) => ("idSeed" in each ? each.idSeed : "")).join(), "p1/solid,p4/solid");
});

test("the one piece has the shape of its blocks together: the same material at the same places", () => {
  const inWorld = (document: ModDocument): ((point: readonly [number, number, number]) => boolean) => {
    const pieces = writeBlockPieces(document.placements);
    return (point) =>
      pieces.some(({ origin, solids }) => {
        const local: [number, number, number] = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]];
        const inside = (effect: string): boolean => solids.some((solid) => solid.effect === effect && distanceToSolid(local, solidOfBlockSolid(solid)) < 0);
        return inside("write") && !inside("erase");
      });
  };
  const apart = inWorld(bow());
  const together = inWorld(baked(bow()));
  let filled = 0;
  for (let x = -4; x <= 14; x += 0.75) {
    for (let y = -4; y <= 4; y += 0.75) {
      for (const z of [-3.5, -1, 0, 2.5]) {
        assert.equal(together([x, y, z]), apart([x, y, z]), `${x}, ${y}, ${z}`);
        filled += apart([x, y, z]) ? 1 : 0;
      }
    }
  }
  assert.ok(filled > 100, "the points do meet the blocks");
});

test("Create's Bake makes one job of the group, under its first block", () => {
  const jobs = readPreviewJobs(JSON.parse(JSON.stringify(previewJobs(baked(bow()).placements, none))));
  assert.deepEqual(jobs.map((job) => [job.placementId, job.solids?.length]), [["p1", 4], ["p4", 1]]);
});

test("what the piece has once is shared: changed on one block, it changes on all", () => {
  const before = baked(bow());
  const material = withBakedKept(withMaterial(before, "p2", "Money_Type_01"), before);
  assert.deepEqual(BOW.map((id) => voxelSolidOf(at(material, id)).material), ["Money_Type_01", "Money_Type_01", "Money_Type_01"]);
  assert.equal(voxelSolidOf(at(material, "p4")).material, "Rock_Type_00", "not a block of the group");
  const fine = withBakedKept(withPlacementCellSize(material, "p3", 0.5), material);
  assert.deepEqual(BOW.map((id) => at(fine, id).cellSize), [0.5, 0.5, 0.5]);
  const wide = withBakedKept(withPlacementCellSize(fine, "p1", null), fine);
  assert.deepEqual(BOW.map((id) => at(wide, id).cellSize), [undefined, undefined, undefined], "back to the usual size too");
  // Its form is the block's own.
  const round = withBakedKept(withVoxelSolid(wide, "p1", { ...voxelSolidOf(at(wide, "p1")), form: "sphere" }), wide);
  assert.deepEqual(BOW.map((id) => voxelSolidOf(at(round, id)).form), ["sphere", "cube", "cube"]);
  assert.equal(withBakedKept(round, wide), round, "nothing to share: the same document");
});

test("a block that no longer writes ends it; the blocks stay a group", () => {
  const before = baked(bow());
  const after = withBakedKept(withVoxelSolid(before, "p2", { ...voxelSolidOf(at(before, "p2")), effect: "erase" }), before);
  assert.deepEqual(bakedNames(after.placements), []);
  assert.deepEqual(groupMembers(after, "Group001"), BOW);
  assert.ok(after.placements.every((placement) => placement.baked === undefined));
});

test("bake apart, ungroup, delete down to one, paste, join and save", () => {
  const document = baked(bow());
  const apart = withBakedApart(document, "Group001");
  assert.deepEqual(groupMembers(apart, "Group001"), BOW, "still a group");
  assert.deepEqual(bakedNames(apart.placements), []);
  const loose = (changed: ModDocument): boolean => changed.placements.every((placement) => placement.baked === undefined);
  assert.ok(loose(withoutGroup(document, "Group001")));
  assert.ok(loose(withoutPlacements(document, ["p1", "p2"])));
  // Copied whole: another piece. A block copied alone: a block of its own.
  const pasted = withPastedPlacements(document, BOW.map((id) => at(document, id)), [50, 0, 0]);
  assert.deepEqual(bakedNames(pasted.document.placements), ["Group001", "Group002"]);
  const alone = withPastedPlacements(document, [at(document, "p2")], [50, 0, 0]).document.placements.at(-1);
  assert.deepEqual([alone?.group, alone?.baked], [undefined, undefined]);
  // Joining: only what fits; the others are refused.
  assert.equal(joinProblem(document, ["p4"], "Group001"), null);
  assert.deepEqual(bakedLeads(withBakedKept(withAddedToGroup(document, ["p4"], "Group001"), document).placements).get("p4"), "p1");
  assert.deepEqual(joinProblem(document, ["p5"], "Group001"), { kind: "notWrite", label: "Notch" });
  assert.deepEqual(groupProblem(document, ["p2", "p4"]), { kind: "baked", name: "Group001" });
  assert.equal(groupProblem(document, ["p4", "p5"]), null);
  // Two baked groups make one.
  const joined = withBakedTogether(pasted.document, ["p1", ...groupMembers(pasted.document, "Group002")]);
  assert.equal(joined?.blocks, 6);
  assert.equal(bakedNames(joined!.document.placements).length, 1);
  const reread = readModDocument(JSON.parse(JSON.stringify(document)), "d");
  assert.deepEqual(BOW.map((id) => at(reread, id)), BOW.map((id) => at(document, id)));
});

const breaks = (target: string, start = "p4"): Script => ({ ...DEFAULT_SCRIPT, start: { kind: "broken", target: start }, steps: [{ wait: 0, then: [{ kind: "break", target }] }] });

test("a script uses the piece as one object, whichever of its blocks it named", () => {
  let document = withPlacement(bow(), scriptPlacement(breaks("p2")));
  const scriptId = document.placements.at(-1)!.id;
  document = baked(document);
  assert.deepEqual(scriptOf(at(document, scriptId)).steps[0]?.then, [{ kind: "break", target: "p1" }], "named by its first block");
  assert.equal(scriptsUsing(document, "Group001"), 1);
  assert.deepEqual(scriptTargetOf(document, none, "p3"), { seed: "p1/solid", kind: "solid", label: "Group001" });
  const text = modPatch(document, none, VERSIONS).text;
  const pieces = parseBnzon(text).operations.filter((operation) => operation.operation === "addVoxelPiece");
  assert.equal(pieces.length, 2);
  assert.match(JSON.stringify(pieces[0]), /SwitchBreakFromSwitch/, "one break for the whole piece");
  // Its first block deleted: the next one stands for it.
  const shorter = withBakedKept(withoutPlacements(document, ["p1"]), document);
  assert.deepEqual(scriptOf(at(shorter, scriptId)).steps[0]?.then, [{ kind: "break", target: "p2" }]);
});

test("a script's steps that broke each block break the piece once; its waits stay", () => {
  const lanes = { when: "all" as const, events: [{ kind: "broken" as const, target: "p4" }], rows: [[{ kind: "break" as const, target: "p1" }, { kind: "wait" as const, seconds: 1 }, { kind: "wait" as const, seconds: 1 }, { kind: "break" as const, target: "p2" }]] };
  const document = baked(withPlacement(bow(), scriptPlacement({ ...DEFAULT_SCRIPT, form: "lanes", lanes })));
  assert.deepEqual(scriptOf(document.placements.at(-1)!).lanes?.rows, [[{ kind: "break", target: "p1" }, { kind: "wait", seconds: 1 }, { kind: "wait", seconds: 1 }]]);
});

test("a baked group that takes another's place is moved whole, its blocks keep their turns and sizes", () => {
  const document = baked(bow());
  const moved = withPlaceOf(document, "p2", "p4");
  assert.deepEqual(BOW.map((id) => at(moved, id).position), [[95, 0, 0], [100, 0, 0], [105, 0, 0]]);
  assert.deepEqual(BOW.map((id) => at(moved, id).scale), BOW.map((id) => at(document, id).scale));
  assert.deepEqual(at(withPlaceOf(document, "p4", "p1"), "p4").position, [5, 0, 0], "in the middle of the group");
});
