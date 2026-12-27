/** What the AI reads of the materials of the real game, without the window. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { isJsonList, isJsonObject, type JsonObject, type JsonValue } from "../../core/formats/json.ts";
import { pieceSlots } from "../../editor/viewer/gameModels/pieceDescription.ts";
import { readPieceDensities } from "../../editor/viewer/gameModels/pieceMesh.ts";
import { EMPTY_WORKSPACE, withNewMod, WRITE } from "../support/aiOnFile.ts";
import { testsOnGame } from "../support/gameFiles.ts";

/** The game has more palettes than this. */
const FEWEST_PALETTES = 50;

function listOf(value: JsonValue | undefined): readonly JsonValue[] {
  assert.ok(isJsonList(value));
  return value;
}

function objectsOf(value: JsonValue | undefined): JsonObject[] {
  return listOf(value).map((item) => {
    assert.ok(isJsonObject(item));
    return item;
  });
}

testsOnGame("the AI's materials on the real game", (configured) => {
  const { romfs } = configured;

  test("the AI's materials on the real game: palettes, sheets in words, a Write block's material", () =>
    withNewMod(async (ai) => {
      const { palettes, inScene } = await ai.use("list_materials");
      assert.ok(listOf(palettes).length > FEWEST_PALETTES, `${listOf(palettes).length} palettes`);
      // The map that a sublayer is built from: RaceLevelStage, scenario 3.
      assert.ok(listOf(inScene).includes("RaceLevel00"), listOf(inScene).join(", "));
      const rocks = objectsOf((await ai.use("list_materials", { palette: "RaceLevel00", type: "Rock" }))["materials"]);
      assert.ok(rocks.length > 0);
      for (const { slot, colour, breaking, material } of rocks) {
        assert.match(String(slot), /^Rock_Type_\d\d$/);
        assert.equal(typeof colour, "string", `${String(material)} has a colour`);
        assert.equal(typeof breaking, "string");
      }
      const id = await ai.place(WRITE);
      const { material } = await ai.use("set_material", { id, palette: "RaceLevel00", materialSlot: "Rock_Type_00" });
      assert.equal(material, rocks[0]?.["material"]);
      await ai.refuses("set_material", { id, palette: "RaceLevel00", materialSlot: "Rock_Type_99" }, /no slot Rock_Type_99/);
    }, { ...EMPTY_WORKSPACE, game: romfs }));

  test("a piece's slots from its description are its meshed parts' names", () => {
    const pieces = romfs
      .listPaths()
      .filter((path) => path.startsWith("Voxel/Geometry/") && path.endsWith(".alsarc.zs"))
      .map((path) => path.slice("Voxel/Geometry/".length, -".alsarc.zs".length))
      .slice(0, 12);
    assert.ok(pieces.length > 0);
    for (const piece of pieces) {
      assert.deepEqual(pieceSlots(romfs, piece), readPieceDensities(romfs, piece, 1000).materials.map((material) => material.name), piece);
    }
  });
});
