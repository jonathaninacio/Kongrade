/**
 * A Write / Erase / Dig block's name and a Write model block's own materials: kept
 * in the session, used by the export's pieces (terrainPreview.ts `solidOfBlock`), and given to the AI as the window
 * gives them to the user (a block's name, a script's name, a model block's element material).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { withBlockChanged } from "../../editor/viewer/aiCommands.ts";
import { withMaterialChosen, type MaterialContext } from "../../editor/viewer/aiMaterials.ts";
import { withScriptChanged } from "../../editor/viewer/aiScripts.ts";
import {
  modelWithPartMaterials,
  newSublayer,
  newVoxelSolid,
  readModDocument,
  voxelSolidOf,
  withPlacement,
  withVoxelSolid,
  withScript,
  withVoxelSolidLabel,
  type ImportedModel,
  type ModDocument,
} from "../../editor/viewer/modDocument.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../../editor/viewer/scriptBlock.ts";
import { solidOfBlock } from "../../editor/viewer/terrainPreview.ts";

const MODEL: ImportedModel = {
  id: "m1",
  name: "Bust",
  cellSize: 1,
  elements: [
    { name: "Bust", material: "Rock_Type_00", palette: null, triangles: "" },
    { name: "Plinth", material: "Rock_Type_01", palette: null, triangles: "" },
  ],
};

/** A mod with a cube Write block and a Write block of the model. */
function mod(): { document: ModDocument; cube: string; statue: string } {
  let document: ModDocument = { ...withPlacement(newSublayer(), newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" })), models: [MODEL] };
  const cube = document.placements.at(-1)?.id ?? "";
  document = withPlacement(document, newVoxelSolid([10, 0, 0], { form: "cube", effect: "write" }));
  const statue = document.placements.at(-1)?.id ?? "";
  const placement = document.placements.at(-1);
  document = withVoxelSolid(document, statue, { ...(placement === undefined ? voxelSolidOf(document.placements[0]!) : voxelSolidOf(placement)), form: "model", model: "m1" });
  return { document, cube, statue };
}

const labelOf = (document: ModDocument, id: string): string | undefined => document.placements.find((placement) => placement.id === id)?.label;
const solidOf = (document: ModDocument, id: string) => voxelSolidOf(document.placements.find((placement) => placement.id === id)!);

test("a block's name: typed, kept when its form changes, its automatic one again when emptied", () => {
  const { document, cube } = mod();
  assert.equal(labelOf(document, cube), "Cube Write");
  const named = withVoxelSolidLabel(document, cube, "  Scaffold, level 1  ");
  assert.equal(labelOf(named, cube), "Scaffold, level 1");
  const sphere = withVoxelSolid(named, cube, { ...solidOf(named, cube), form: "sphere" });
  assert.equal(labelOf(sphere, cube), "Scaffold, level 1");
  assert.equal(labelOf(withVoxelSolidLabel(sphere, cube, " "), cube), "Sphere Write");
});

test("a model block's own materials: per element, the model's where it has none, the same model when none differs", () => {
  assert.equal(modelWithPartMaterials(MODEL, undefined), MODEL);
  assert.equal(modelWithPartMaterials(MODEL, [null, "Rock_Type_01"]), MODEL);
  const own = modelWithPartMaterials(MODEL, ["Money_Type_00"]);
  assert.deepEqual(own.elements.map((element) => element.material), ["Money_Type_00", "Rock_Type_01"]);
  assert.deepEqual(MODEL.elements.map((element) => element.material), ["Rock_Type_00", "Rock_Type_01"]);
});

test("the export's solid of a model block takes its own materials; an Erase block of the model keeps the model's", () => {
  const { document, statue } = mod();
  const coloured = withVoxelSolid(document, statue, { ...solidOf(document, statue), partMaterials: [null, "Money_Type_00"] });
  const block = coloured.placements.find((placement) => placement.id === statue)!;
  const solid = solidOfBlock(block, block.position, coloured.models ?? []);
  assert.deepEqual(solid?.model?.elements.map((element) => element.material), ["Rock_Type_00", "Money_Type_00"]);
  // The same materials give the same model (its triangles decoded once).
  assert.equal(solidOfBlock(block, block.position, coloured.models ?? [])?.model, solid?.model);
  const erase = withVoxelSolid(coloured, statue, { ...solidOf(coloured, statue), effect: "erase" });
  const erased = erase.placements.find((placement) => placement.id === statue)!;
  assert.equal(solidOfBlock(erased, erased.position, erase.models ?? [])?.model, MODEL);
});

test("the session keeps a block's own materials and refuses wrong ones", () => {
  const { document, statue } = mod();
  const coloured = withVoxelSolid(document, statue, { ...solidOf(document, statue), partMaterials: ["Money_Type_00", null] });
  const read = readModDocument(JSON.parse(JSON.stringify(coloured)), "document");
  assert.deepEqual(solidOf(read, statue).partMaterials, ["Money_Type_00", null]);
  const wrong = JSON.parse(JSON.stringify(coloured)) as { placements: { id: string; solid?: { partMaterials?: unknown } }[] };
  const placement = wrong.placements.find((each) => each.id === statue);
  if (placement?.solid !== undefined) {
    placement.solid.partMaterials = ["Lava"];
  }
  assert.throws(() => readModDocument(wrong, "document"), /partMaterials must be a list/);
});

test("the AI names a block and a script, and chooses a model block's element material, as the window does", () => {
  const { document, cube, statue } = mod();
  assert.equal(labelOf(withBlockChanged(document, cube, { name: "Gate" }), cube), "Gate");
  assert.equal(labelOf(withBlockChanged(withBlockChanged(document, cube, { name: "Gate" }), cube, { name: "" }), cube), "Cube Write");
  assert.throws(() => withBlockChanged(document, cube, { name: "x".repeat(61) }), /at most 60 characters/);
  const context: MaterialContext = {
    palettes: { Default: { Rock: ["Rock000", "Rock001"], Money: ["Money000"] } },
    scene: [],
    pieceSlots: () => null,
    assetOf: () => undefined,
    ownPaletteOf: () => undefined,
  };
  const chosen = withMaterialChosen(document, statue, { palette: "Default", materialSlot: "Money_Type_00", element: 1 }, context).document;
  assert.deepEqual(solidOf(chosen, statue).partMaterials, [null, "Money_Type_00"]);
  assert.throws(() => withMaterialChosen(document, statue, { palette: "Default", materialSlot: "Money_Type_00" }, context), /0 Bust, 1 Plinth/);
  const scripted = withPlacement(newSublayer(), { assetKey: SCRIPT_KEY, label: "Script", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const script = scripted.placements.at(-1)?.id ?? "";
  const ready = withScript(scripted, script, DEFAULT_SCRIPT);
  assert.equal(labelOf(withScriptChanged(ready, () => undefined, script, { name: " Statue rises " }), script), "Statue rises");
  assert.throws(() => withScriptChanged(ready, () => undefined, script, { name: " " }), /1 to 200 characters/);
});
