/** The .bnzmap package: a patch and its files go in, and come out the same. A package with anything else is refused. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { writeZip } from "../../core/formats/zip/writeZip.ts";
import { pngOfSize } from "../support/png.ts";

const testMods = resolve(dirname(fileURLToPath(import.meta.url)), "..", "mods");
const plateauPatch = readFileSync(resolve(testMods, "race-test-plateau.bnzon"), "utf-8");
const encoder = new TextEncoder();

test("a package with only its patch reads back the same patch", () => {
  const read = readBnzmap(writeBnzmap(plateauPatch));
  assert.equal(read.patchText, plateauPatch);
  assert.equal(read.patch.name, "RaceLevelStage test plateau");
  assert.equal(read.assets.size, 0);
});

test("a preview is a PNG whose size the window can show", () => {
  const packed = (preview: Uint8Array): Uint8Array => writeBnzmap(plateauPatch, new Map(), preview);
  assert.deepEqual(readBnzmap(packed(pngOfSize(275, 154))).preview, pngOfSize(275, 154));
  // A few bytes that promise a picture of 60 000 × 60 000 points. It would take 14 GB of memory.
  assert.throws(() => packed(pngOfSize(60_000, 60_000)), /1 to 4096 points on each side/);
  assert.throws(() => packed(pngOfSize(0, 10)), /1 to 4096 points on each side/);
  assert.throws(() => packed(pngOfSize(10, 10).slice(0, 12)), /1 to 4096 points on each side/);
  assert.throws(() => packed(new Uint8Array([1, 2, 3])), /must be a PNG/);
});

test("assets come back under their own paths", () => {
  const read = readBnzmap(writeBnzmap(plateauPatch, new Map([["pieces/Plateau.vgeob", new Uint8Array([1, 2, 3])]])));
  assert.deepEqual(read.assets.get("pieces/Plateau.vgeob"), new Uint8Array([1, 2, 3]));
});

test("a package without patch, or with files outside assets/, is refused", () => {
  assert.throws(() => readBnzmap(writeZip(new Map([["assets/a", new Uint8Array()]]))), /no "patch\.bnzon"/);
  const extra = writeZip(
    new Map([
      ["patch.bnzon", encoder.encode(plateauPatch)],
      ["run-me.bat", encoder.encode("echo hello")],
    ]),
  );
  assert.throws(() => readBnzmap(extra), /only "patch\.bnzon", "preview\.png" and files in "assets\/"/);
});

test("a broken patch is never packed", () => {
  assert.throws(() => writeBnzmap("{ not json"), /not valid JSON/);
});
