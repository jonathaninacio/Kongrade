/** The Parameters' "Storage" (editor/storage.ts): what is measured, and what "Clear" takes away, in folders made here. */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { bytesOf, clearMarkedViewCache, clearStorage, measureStorage, type StoragePlaces } from "../../editor/storage.ts";
import { isClearablePart, megabytes, partsBySize, sharePercent } from "../../editor/viewer/storageTypes.ts";

let root = "";
let places: StoragePlaces;

function put(path: string, bytes: number): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, new Uint8Array(bytes));
}

before(() => {
  root = mkdtempSync(join(tmpdir(), "kongrade-storage-"));
  const editorFolder = join(root, "kongrade-editor");
  const patcherFolder = join(root, "kongrade-patcher");
  places = { editorFolder, patcherFolder, settingsFile: join(root, "project", "local-settings.json"), programs: [join(root, "program")] };
  put(join(editorFolder, "texture-cache", "game-1", "a.rgba"), 1000);
  put(join(editorFolder, "GPUCache", "data_0"), 200);
  put(join(editorFolder, "ShaderCache", "data_0"), 100);
  put(join(editorFolder, "asset-catalogue.json"), 30);
  put(join(editorFolder, "asset-catalogue.json.bak-before"), 7);
  put(join(editorFolder, "my-builds.json"), 20);
  put(join(editorFolder, "Preferences"), 5);
  put(join(patcherFolder, "mods", "one.bnzmap"), 40);
  put(join(patcherFolder, "Network", "Cookies"), 6);
  put(places.settingsFile, 3);
  put(join(root, "program", "app.exe"), 5000);
});

after(() => rmSync(root, { recursive: true, force: true }));

test("each part is measured once: the caches, the apps with what they keep to run, and what is the user's", async () => {
  assert.deepEqual(await measureStorage(places), { textures: 1000, view: 300, apps: 5011, yours: 100, viewAtNextStart: false });
  assert.equal(await bytesOf(join(root, "nothing")), 0);
});

test("clearing the textures takes only them", async () => {
  await clearStorage(places.editorFolder, "textures");
  assert.deepEqual(await measureStorage(places), { textures: 0, view: 300, apps: 5011, yours: 100, viewAtNextStart: false });
});

test("the 3D view's cache is in use: it goes before the next start, once", async () => {
  await clearStorage(places.editorFolder, "view");
  const asked = await measureStorage(places);
  assert.deepEqual([asked.view, asked.viewAtNextStart], [300, true]);
  clearMarkedViewCache(places.editorFolder);
  assert.deepEqual(await measureStorage(places), { textures: 0, view: 0, apps: 5011, yours: 100, viewAtNextStart: false });
  put(join(places.editorFolder, "GPUCache", "data_0"), 50);
  clearMarkedViewCache(places.editorFolder);
  assert.equal((await measureStorage(places)).view, 50);
  assert.ok(existsSync(join(places.editorFolder, "asset-catalogue.json")));
});

test("only the two caches can be cleared", () => {
  assert.deepEqual(["textures", "view", "apps", "yours", "..", 3, null].filter(isClearablePart), ["textures", "view"]);
});

test("the parts are shown from the smallest to the largest", () => {
  assert.deepEqual(partsBySize({ textures: 725, apps: 372, view: 12, yours: 3, viewAtNextStart: false }), ["yours", "view", "apps", "textures"]);
  assert.deepEqual(partsBySize({ textures: 0, apps: 372, view: 12, yours: 3, viewAtNextStart: false }), ["textures", "yours", "view", "apps"]);
});

test("sizes and shares are read at a glance", () => {
  assert.deepEqual([0, 1000, 724.6 * 1024 * 1024].map(megabytes), ["0 MB", "< 1 MB", "725 MB"]);
  assert.deepEqual([sharePercent(0, 0), sharePercent(1, 1000), sharePercent(870, 1000)], ["0 %", "< 1 %", "87 %"]);
});
