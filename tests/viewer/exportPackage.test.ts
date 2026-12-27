/** The package that the Export page makes: its list of files, its picture, and the name of its file. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { sessionText } from "../../editor/viewer/document/editorSession.ts";
import { EMPTY_MOD_INFO } from "../../editor/viewer/document/modInfo.ts";
import { readSession } from "../../editor/viewer/document/read/readSession.ts";
import { exportPackageBytes, packageFileName } from "../../editor/viewer/package/exportPackage.ts";
import { type ModDraft, shownOf } from "../../editor/viewer/package/shownPackage.ts";
import { pngOfSize } from "../support/png.ts";

const PLATEAU = readFileSync(fileURLToPath(new URL("../mods/race-test-plateau.bnzon", import.meta.url)), "utf-8");
const MODEL = new Uint8Array([0, 255, 7]);
const PICTURE = pngOfSize(275, 154);
const DRAFT: ModDraft = {
  fileName: "Plateau.bnzmap",
  patchText: PLATEAU,
  details: EMPTY_MOD_INFO,
  pending: [],
  blocker: null,
  assets: new Map([["models/m1/element1.stl", MODEL]]),
};

test("the page lists the patch first, then the picture, then the files of the author, each with its content", () => {
  assert.deepEqual(shownOf(DRAFT, PICTURE).files, [
    { name: "patch.bnzon", kind: "patch", bytes: new TextEncoder().encode(PLATEAU) },
    { name: "preview.png", kind: "picture", bytes: PICTURE },
    { name: "assets/models/m1/element1.stl", kind: "other", bytes: MODEL },
  ]);
  assert.deepEqual(shownOf(DRAFT, null).files.map(({ name }) => name), ["patch.bnzon", "assets/models/m1/element1.stl"]);
});

test("the .bnzmap has the patch, the files and the picture of the mod", () => {
  const { patchText, assets } = DRAFT;
  const written = readBnzmap(exportPackageBytes({ patchText, assets, preview: PICTURE }));
  assert.equal(written.patchText, PLATEAU);
  assert.deepEqual(written.assets, assets);
  assert.deepEqual(written.preview, PICTURE);
  assert.equal(readBnzmap(exportPackageBytes({ patchText, assets })).preview, null);
});

test("the file has the name of the mod, without the characters that a file cannot have", () => {
  const named = JSON.stringify({ ...JSON.parse(PLATEAU), name: "Lava: the temple?" });
  assert.equal(packageFileName({ patchText: named, assets: new Map() }), "Lava_ the temple_.bnzmap");
});

test("a session of version 0.1.0 that kept an imported .bnzmap still opens, without it", () => {
  const session = { view: { map: null, camera: null }, create: { document: null, camera: null } };
  const old = JSON.stringify({ ...JSON.parse(sessionText(session)), export: { name: "plateau.bnzmap", patchText: PLATEAU, assets: {} } });
  assert.deepEqual(readSession(old), session);
});
