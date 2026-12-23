/**
 * The Export environment's package (editor/viewer/exportPackage.ts): a .bnzmap imported lists its files; its details are
 * changed in place and kept when it is written again; the session keeps it whole.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { readSession, sessionText } from "../../editor/viewer/editorSession.ts";
import { exportFileBytes, exportFileKind, exportFiles, exportPackageBytes, exportPackageOf, exportSessionOf, exportView, importedPackage, readExportPackage, withExportDetails, withExportPreview } from "../../editor/viewer/exportPackage.ts";

import { pngOfSize } from "../support/png.ts";

const PLATEAU = readFileSync(fileURLToPath(new URL("../../examples/race-test-plateau.bnzon", import.meta.url)), "utf-8");

test("a .bnzmap opened lists patch.bnzon first, then its files by name, each with its kind", () => {
  const patchText = PLATEAU;
  const bytes = writeBnzmap(
    patchText,
    new Map([
      ["pieces/rock.vgeob", new Uint8Array([1, 2, 3])],
      ["cover.png", new Uint8Array([4, 5])],
    ]),
  );
  const opened = readExportPackage(bytes);
  assert.deepEqual(
    exportFiles(opened).map((file) => [file.name, file.size, file.kind]),
    [
      ["patch.bnzon", new TextEncoder().encode(patchText).length, "bnzon"],
      ["assets/cover.png", 2, "image"],
      ["assets/pieces/rock.vgeob", 3, "vgeob"],
    ],
  );
  assert.deepEqual(exportFileBytes(opened, "assets/cover.png"), new Uint8Array([4, 5]));
  assert.equal(exportFileBytes(opened, "assets/missing.png"), null);
  assert.equal(exportFileBytes(opened, "cover.png"), null, "only the package's own names");
  assert.equal(exportView(opened, "plateau.bnzmap").fileName, "plateau.bnzmap");
});

test("details changed in the window are written into patch.bnzon, and kept by the package written again", () => {
  const made = readExportPackage(writeBnzmap(PLATEAU));
  const details = { ...exportView(made, "plateau.bnzmap").details, name: "Plateau", author: "Me", version: "1.2", description: "A flat rock.\nTwo lines." };
  const changed = withExportDetails(made, details);
  const again = readExportPackage(exportPackageBytes(changed));
  const view = exportView(again, "plateau.bnzmap");
  assert.equal(view.details.version, "1.2");
  assert.equal(view.details.description, "A flat rock.\nTwo lines.");
  // Emptied: the key leaves the file.
  const emptied = withExportDetails(changed, { ...details, version: "" });
  assert.equal(exportView(emptied, "plateau.bnzmap").details.version, null);
});

test("a file's kind is read from its name's ending", () => {
  assert.equal(exportFileKind("a/B.VGEOB"), "vgeob");
  assert.equal(exportFileKind("x.jpeg"), "image");
  assert.equal(exportFileKind("notes.txt"), "text");
  assert.equal(exportFileKind("model.bfres"), "other");
});

test("the session keeps the package whole (its files' bytes in base64), and refuses a broken one", () => {
  const imported = readExportPackage(writeBnzmap(PLATEAU, new Map([["pieces/rock.vgeob", new Uint8Array([0, 255, 7])]])));
  const changed = withExportDetails(imported, { ...exportView(imported, "plateau.bnzmap").details, version: "2" });
  const kept = exportSessionOf(changed, "plateau.bnzmap");
  const text = sessionText({ view: { map: null, camera: null }, create: { document: null, camera: null }, export: kept });
  const read = readSession(text).export;
  assert.ok(read !== undefined);
  const again = exportPackageOf(read);
  assert.equal(again.patchText, changed.patchText);
  assert.deepEqual(again.assets.get("pieces/rock.vgeob"), new Uint8Array([0, 255, 7]));
  assert.equal(exportView(again, read.name).details.version, "2");
  // A session without Export's part has none; a file's path climbing out of "assets/" is refused.
  assert.equal(readSession(sessionText({ view: { map: null, camera: null }, create: { document: null, camera: null } })).export, undefined);
  assert.throws(() => readSession(text.replace('"pieces/rock.vgeob"', '"../rock.vgeob"')), /must be a file's path below "assets\/"/);
  assert.throws(() => exportPackageOf({ ...kept, patchText: "{}" }));
});

test("a .bnzmap imported becomes a remix crediting its creation (and the one that remixed before)", () => {
  const first = readExportPackage(writeBnzmap(PLATEAU));
  const original = exportView(first, "plateau.bnzmap").details;
  const imported = importedPackage(writeBnzmap(PLATEAU));
  const view = exportView(imported, "plateau.bnzmap");
  // The credit holds the creation's details, not its layers nor its release notes (they speak of its version, not of who made it).
  const { layerCount: _layers, sublayerNames: _names, releaseNotes: _notes, ...credited } = original;
  assert.deepEqual(view.remix, { ...credited, remix: null });
  assert.deepEqual(view.details, original, "its details stay until the new author changes them");
  // Remixed again by another author: the credit keeps the chain, the nearest first.
  const mine = withExportDetails(imported, { ...original, name: "Plateau remix", author: "Me" });
  const again = exportView(importedPackage(exportPackageBytes(mine)), "remix.bnzmap");
  assert.equal(again.remix?.author, "Me");
  assert.equal(again.remix?.remix?.author, original.author);
  assert.equal(again.remix?.remix?.remix, null);
});

test("a package's preview is listed as preview.png, kept in the session and written into the .bnzmap; it can be taken away", () => {
  const png = pngOfSize(275, 154);
  const base = readExportPackage(readFileSync(fileURLToPath(new URL("../../examples/race-test-plateau.bnzmap", import.meta.url))));
  const withPreview = withExportPreview(base, png);
  assert.deepEqual(exportFiles(withPreview).map((file) => file.name).slice(0, 2), ["patch.bnzon", "preview.png"]);
  assert.deepEqual(exportFileBytes(withPreview, "preview.png"), png);
  assert.deepEqual(exportPackageOf(exportSessionOf(withPreview, "x.bnzmap")).preview, png, "kept in the session");
  assert.deepEqual(readExportPackage(exportPackageBytes(withPreview)).preview, png, "written into the .bnzmap");
  assert.equal(withExportPreview(withPreview, null).preview, undefined);
});
