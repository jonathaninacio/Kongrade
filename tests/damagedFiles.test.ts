/**
 * Every file the apps open, damaged at random a few hundred times (tests/support/damage.ts): each is read, or refused at
 * once with a sentence. A failure names its seed: `randomFrom(seed)` makes the same file again.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readBnzmap, writeBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import { withPatchDetails } from "../core/bnzon/patchHeader.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import { isRiskyPatch } from "../core/bnzon/riskyPatch.ts";
import { readSarc, writeSarc } from "../core/formats/sarc.ts";
import { readPieceAssets } from "../core/voxel/pieceAssets.ts";
import { buildShapedPiece } from "../core/voxel/shapes.ts";
import { buildShapedPieceArchives } from "../core/voxel/voxelPieceFiles.ts";
import { readAppSettings } from "../editor/viewer/appSettings.ts";
import { readCatalogue } from "../editor/viewer/assetCatalogue.ts";
import { readSession, sessionText } from "../editor/viewer/editorSession.ts";
import { exportFileBytes, exportFiles, exportView, importedPackage } from "../editor/viewer/exportPackage.ts";
import { readTextsFile } from "../editor/viewer/gameTexts.ts";
import { newSublayer, withPlacement } from "../editor/viewer/modDocument.ts";
import { readBuilds } from "../editor/viewer/myBuilds.ts";
import { DEFAULT_SCRIPT, SCRIPT_KEY, type Script } from "../editor/viewer/scriptBlock.ts";
import { newTriggerArea } from "../editor/viewer/triggerArea.ts";
import { damagedBytes, damagedJson, randomFrom, readingProblem } from "./support/damage.ts";

const PLATEAU = new Uint8Array(readFileSync(new URL("../examples/race-test-plateau.bnzmap", import.meta.url)));
const PATCH: unknown = JSON.parse(readBnzmap(PLATEAU).patchText);
const PIECE = buildShapedPieceArchives("MyRock", buildShapedPiece([{ shape: "box", minimum: [0, 0, 0], maximum: [4, 4, 4], material: "Rock_Type_00" }], 0.8));

/** Damages a file `times` times: `make` gives what reads it. */
function bombard(times: number, make: (random: () => number) => () => unknown): void {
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
      const opened = importedPackage(writeBnzmap(text));
      exportView(opened, "a.bnzmap");
      exportFiles(opened).forEach(({ name }) => exportFileBytes(opened, name));
    };
  });
});

test("a damaged piece of an author", () => {
  const damagedMember = (archive: Uint8Array, random: () => number): Uint8Array => writeSarc(new Map([...readSarc(archive).files].map(([name, data]) => [name, damagedBytes(data, random)])));
  bombard(600, (random) => {
    const damage = random() < 0.5 ? damagedBytes : damagedMember;
    const [geometry, voxels] = random() < 0.5 ? [damage(PIECE.geometryArchive, random), PIECE.voxelDataArchive] : [PIECE.geometryArchive, damage(PIECE.voxelDataArchive, random)];
    return () => readPieceAssets("MyRock", geometry, voxels);
  });
});

test("a damaged session", () => {
  const rock = withPlacement(newSublayer(), { assetKey: "a|1|x|t|0", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const area = withPlacement(rock, newTriggerArea(rock, [0, 0, 0]));
  const events = [{ kind: "bananas", target: "", count: 3 }, { kind: "entered", target: area.placements.at(-1)?.id ?? "" }] as const;
  const script: Script = { ...DEFAULT_SCRIPT, form: "lanes", lanes: { when: "all", events, rows: [[{ kind: "wait", seconds: 2 }]] } };
  const document = withPlacement(area, { assetKey: SCRIPT_KEY, label: "Script", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], script });
  const session: unknown = JSON.parse(sessionText({ view: { map: { stage: "RaceLevelStage", key: "Race", scenario: 3, sublayer: null }, camera: null }, create: { document, camera: null } }));
  bombard(600, (random) => {
    const text = JSON.stringify(damagedJson(session, random));
    return () => sessionText(readSession(text));
  });
});

test("a damaged file of texts, catalogue, builds or settings", () => {
  const texts = new TextEncoder().encode("BNZ TEXTS\n\n==== NPC p1 ==== Zebra\n\n---- TalkBalloon ----\n>> USen · English\nHi[[0.3:0001]]!\n>> EUfr · French\nSalut\n");
  bombard(600, (random) => {
    const text = new TextDecoder().decode(damagedBytes(texts, random));
    return () => readTextsFile(text);
  });
  const settings = { interfaceSize: 100, riskyMode: true, historySteps: 50, hotkeys: { move: "w" }, saveFolder: "C:\\mods" };
  bombard(600, (random) => {
    const value = damagedJson(settings, random);
    return () => {
      readAppSettings(typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});
      readCatalogue(damagedJson({ version: 1, categories: ["A"], assets: [{ key: "a", stage: "B", element: {} }] }, random));
      readBuilds(damagedJson({ version: 1, builds: [{ key: "a", name: "x", placements: [], assets: {}, switches: [] }] }, random));
    };
  });
});
