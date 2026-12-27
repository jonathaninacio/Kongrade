/**
 * Each kind of file that the apps open is damaged at random, a few hundred times (tests/support/damage.ts). The app
 * must read it, or refuse it at once with a sentence.
 * A failure gives its seed, and `randomFrom(seed)` makes the same file again.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readBnzmap, writeBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import { withPatchDetails } from "../core/bnzon/patchHeader.ts";
import { isRiskyPatch } from "../core/bnzon/riskyPatch.ts";
import { isJsonObject, parseJson } from "../core/formats/json.ts";
import { readSarc, writeSarc } from "../core/formats/sarc.ts";
import { buildShapedPieceArchives } from "../core/voxel/files/pieceArchives.ts";
import { readPieceAssets } from "../core/voxel/files/pieceAssets.ts";
import { buildShapedPiece } from "../core/voxel/shapes.ts";
import { newTriggerArea } from "../editor/viewer/blocks/triggerArea.ts";
import { readBuilds } from "../editor/viewer/catalogue/builds/readBuilds.ts";
import { readCatalogue } from "../editor/viewer/catalogue/readCatalogue.ts";
import { sessionText } from "../editor/viewer/document/editorSession.ts";
import { newSublayer } from "../editor/viewer/document/newMod.ts";
import { withPlacement } from "../editor/viewer/document/placementList.ts";
import { readSession } from "../editor/viewer/document/read/readSession.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY } from "../editor/viewer/scripts/scriptBlock.ts";
import type { Script } from "../editor/viewer/scripts/scriptTypes.ts";
import { readAppSettings } from "../editor/viewer/settings/readAppSettings.ts";
import { readTextsFile } from "../editor/viewer/texts/textsFile/readTextsFile.ts";
import { damagedBytes, damagedJson, randomFrom, readingProblem } from "./support/damage.ts";

const PLATEAU = new Uint8Array(readFileSync(new URL("./mods/race-test-plateau.bnzmap", import.meta.url)));
const PATCH = parseJson(readBnzmap(PLATEAU).patchText);
const PIECE = buildShapedPieceArchives("MyRock", buildShapedPiece([{ shape: "box", minimum: [0, 0, 0], maximum: [4, 4, 4], material: "Rock_Type_00" }], 0.8));

/** Damages a file `times` times. `make` gives the function that reads it. */
function bombard(times: number, make: (random: () => number) => () => void): void {
  for (let seed = 1; seed <= times; seed++) {
    assert.equal(readingProblem(make(randomFrom(seed))), null, `seed ${seed}`);
  }
}

test("a damaged mod", () => {
  bombard(400, (random) => {
    const bytes = damagedBytes(PLATEAU, random);
    return () => readBnzmap(bytes);
  });
  bombard(400, (random) => {
    const text = JSON.stringify(damagedJson(PATCH, random));
    return () => {
      const patch = parseBnzon(text);
      isRiskyPatch(patch);
      withPatchDetails(text, { ...patch, name: "A", author: "B" });
      readBnzmap(writeBnzmap(text));
    };
  });
});

test("a damaged piece of an author", () => {
  const damagedMember = (archive: Uint8Array, random: () => number): Uint8Array => writeSarc(new Map([...readSarc(archive).files].map(
    ([name, data]) => [name, damagedBytes(data, random)],
  )));
  bombard(600, (random) => {
    const damage = random() < 0.5 ? damagedBytes : damagedMember;
    const [geometry, voxels] = random() < 0.5
      ? [damage(PIECE.geometryArchive, random), PIECE.voxelDataArchive]
      : [PIECE.geometryArchive, damage(PIECE.voxelDataArchive, random)];
    return () => readPieceAssets("MyRock", geometry, voxels);
  });
});

test("a damaged session", () => {
  const rock = withPlacement(newSublayer(), { assetKey: "a|1|x|t|0", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const area = withPlacement(rock, newTriggerArea(rock, [0, 0, 0]));
  const events = [{ kind: "bananas", target: "", count: 3 }, { kind: "entered", target: area.placements.at(-1)?.id ?? "" }] as const;
  const script: Script = { ...DEFAULT_SCRIPT, form: "lanes", lanes: { when: "all", events, rows: [[{ kind: "wait", seconds: 2 }]] } };
  const document = withPlacement(area, { assetKey: SCRIPT_KEY, label: "Script", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], script });
  const session = parseJson(sessionText({
    view: { map: { stage: "RaceLevelStage", key: "Race", scenario: 3, sublayer: null }, camera: null },
    create: { document, camera: null },
  }));
  bombard(600, (random) => {
    const text = JSON.stringify(damagedJson(session, random));
    return () => sessionText(readSession(text));
  });
});

test("a damaged file of texts, catalogue, builds or settings", () => {
  const texts = new TextEncoder().encode(
    "BNZ TEXTS\n\n==== NPC p1 ==== Zebra\n\n---- TalkBalloon ----\n>> USen · English\nHi[[0.3:0001]]!\n>> EUfr · French\nSalut\n",
  );
  bombard(600, (random) => {
    const text = new TextDecoder().decode(damagedBytes(texts, random));
    return () => readTextsFile(text);
  });
  const settings = { interfaceSize: 100, riskyMode: true, historySteps: 50, hotkeys: { move: "w" }, saveFolder: "C:\\mods" };
  bombard(600, (random) => {
    const value = damagedJson(settings, random);
    return () => {
      readAppSettings(isJsonObject(value) ? value : {});
      readCatalogue(damagedJson({ version: 1, categories: ["A"], assets: [{ key: "a", stage: "B", element: {} }] }, random));
      readBuilds(damagedJson({ version: 1, builds: [{ key: "a", name: "x", placements: [], assets: {}, switches: [] }] }, random));
    };
  });
});
