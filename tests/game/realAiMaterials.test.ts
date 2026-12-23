/**
 * The AI's materials on the real game, without the window (editor/ai/editorCommands.ts `listMaterials`,
 * `setMaterial`): the game's palettes, a palette's slots with their sheets in words, a Write block given one, and a
 * piece's slots read from its description alone as its meshed parts are named (editor/viewer/pieceMesh.ts).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AiEditor } from "../../editor/ai/editorCommands.ts";
import { EMPTY_CATALOGUE } from "../../editor/viewer/assetCatalogue.ts";
import { pieceSlotNames, readPieceDensities } from "../../editor/viewer/pieceMesh.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the AI's materials on the real game", { skip: configured.skipReason }, () => {});
} else {
  const { romfs } = configured;

  test("the AI's materials on the real game: palettes, sheets in words, a Write block's material", async () => {
    const folder = mkdtempSync(join(tmpdir(), "kongrade-ai-materials-"));
    try {
      const editor = new AiEditor({
        game: romfs,
        versions: { recompVersion: null, gameVersion: null },
        riskyMode: false,
        historySteps: 100,
        catalogue: EMPTY_CATALOGUE,
        gameProblem: null,
        installFolder: null,
        modatoryFolder: "",
      });
      editor.newMod(join(folder, "mod.bnzsession"));
      const all = (await editor.listMaterials(undefined, undefined)) as { palettes: readonly string[]; inScene: readonly string[] };
      assert.ok(all.palettes.length > 50, `${all.palettes.length} palettes`);
      // A sublayer's scene: the rhinodrome's, scenario 3.
      assert.ok(all.inScene.includes("RaceLevel00"), all.inScene.join(", "));
      const rocks = (await editor.listMaterials("RaceLevel00", "Rock")) as { materials: readonly Readonly<Record<string, unknown>>[] };
      assert.ok(rocks.materials.length > 0);
      for (const entry of rocks.materials) {
        assert.match(String(entry["slot"]), /^Rock_Type_\d\d$/);
        assert.equal(typeof entry["colour"], "string", `${String(entry["material"])} has a colour`);
        assert.equal(typeof entry["breaking"], "string");
      }
      const write = (editor.addElement("builtin:VoxelSolid/write", [0, 0, 0]) as { added: string }).added;
      const chosen = editor.setMaterial(write, { palette: "RaceLevel00", materialSlot: "Rock_Type_00" }) as { material: string };
      assert.equal(chosen.material, rocks.materials[0]?.["material"]);
      assert.throws(() => editor.setMaterial(write, { palette: "RaceLevel00", materialSlot: "Rock_Type_99" }), /no slot Rock_Type_99/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("a piece's slots from its description are its meshed parts' names", () => {
    const pieces = romfs
      .listPaths()
      .filter((path) => path.startsWith("Voxel/Geometry/") && path.endsWith(".alsarc.zs"))
      .map((path) => path.slice("Voxel/Geometry/".length, -".alsarc.zs".length))
      .slice(0, 12);
    assert.ok(pieces.length > 0);
    for (const piece of pieces) {
      assert.deepEqual(pieceSlotNames(romfs, piece), readPieceDensities(romfs, piece, 1000).materials.map((material) => material.name), piece);
    }
  });
}
