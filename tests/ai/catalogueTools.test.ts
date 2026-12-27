/** The builds and the 3D models of the user, for an AI that works without the window. It can list them and place them. */

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseJson } from "../../core/formats/json.ts";
import { userWorkspace } from "../../editor/ai/workspace.ts";
import { CATALOGUE_FILE_NAME, CatalogueFiles } from "../../editor/catalogueFiles.ts";
import { buildToAdd } from "../../editor/viewer/aiActions/groups.ts";
import type { Build } from "../../editor/viewer/catalogue/builds/build.ts";
import { BUILDS_FILE_NAME } from "../../editor/viewer/catalogue/builds/readBuilds.ts";
import { myModelKey } from "../../editor/viewer/catalogue/models/modelsInMod.ts";
import { myModelsFile } from "../../editor/viewer/catalogue/models/readMyModels.ts";
import { AiOnFile, withFolder, withNewMod, WRITE } from "../support/aiOnFile.ts";
import { asSaved } from "../support/asSaved.ts";
import { TOWER_ID, withTowerVoxels } from "../support/voxelizedModels.ts";

const PICTURE = "data:image/webp;base64,AAAA";

/** Two blocks baked together, kept from a first mod. */
async function giftBow(): Promise<Build> {
  let build: Build | null = null;
  await withNewMod(async (ai) => {
    const group = await ai.group([await ai.place(WRITE), await ai.place(WRITE, [4, 0, 0])], "bake_together");
    await ai.use("rename", { group, name: "Gift bow" });
    const mod = ai.host.session.mod();
    assert.throws(() => buildToAdd(mod, "Gift", ""), /group must be the name/);
    build = { ...buildToAdd(mod, "Gift bow", "2026-12-22T12:00:00.000Z"), picture: { image: PICTURE, frames: 8 } };
  });
  assert.ok(build !== null);
  return build;
}

test("the user's builds are listed, shown, and placed whole, still baked", () =>
  withFolder(async (folder) => {
    const build = await giftBow();
    const catalogue = join(folder, CATALOGUE_FILE_NAME);
    new CatalogueFiles(catalogue).writeBuilds(asSaved([build]));
    const ai = new AiOnFile(userWorkspace(folder, { BNZ_VIEWER_CATALOGUE_FILE: catalogue }));
    await ai.use("new_mod", { path: join(folder, "mod.bnzsession") });
    const { cards } = await ai.use("list_catalogue", { search: "gift" });
    assert.deepEqual(cards, [{ key: build.key, name: "Gift bow", from: "My builds", elements: 2, baked: true }]);
    assert.deepEqual(await ai.use("show_pictures", { cards: [build.key] }), { pictures: [{ of: build.key, name: "Gift bow", image: PICTURE }] });

    const { added, group } = await ai.use("add_element", { card: build.key, position: [10, 5, 0] });
    assert.ok(Array.isArray(added));
    assert.equal(group, "Gift bow");
    assert.deepEqual(added.map((id) => ai.element(String(id)).position), [[8, 5, 0], [12, 5, 0]]);
    const before = ai.view().elements.length;
    assert.equal((await ai.use("add_element", { card: build.key, position: [30, 5, 0] }))["group"], "Gift bow 2");
    assert.equal(ai.view().elements.length, before + 2);
    await ai.use("undo");
    assert.equal(ai.view().elements.length, before, "one step of the history");
  }));

test("the user's 3D models are listed and placed, and a block takes their form", () =>
  withFolder(async (folder) => {
    const catalogue = join(folder, CATALOGUE_FILE_NAME);
    new CatalogueFiles(catalogue).writeMyModels(asSaved(myModelsFile(withTowerVoxels())));
    const ai = new AiOnFile(userWorkspace(folder, { BNZ_VIEWER_CATALOGUE_FILE: catalogue }));
    await ai.use("new_mod", { path: join(folder, "mod.bnzsession") });
    const key = myModelKey(TOWER_ID);
    assert.deepEqual((await ai.use("list_catalogue", { search: "tower" }))["cards"], [{ key, name: "Tower", from: "My models" }]);
    const copy = await ai.place(key);
    const block = await ai.place(WRITE);
    await ai.use("set_block", { id: block, form: "model", model: key });
    assert.deepEqual([ai.element(copy).card, ai.view().models], ["model:m1", [{ id: "m1", name: "Tower" }]]);
    await ai.refuses("set_block", { id: block, model: "m2" }, /model must be one of/);
    await ai.use("set_block", { id: block, model: "m1" });
  }));

test("a damaged file of builds is copied beside before it is written over", () =>
  withFolder(async (folder) => {
    const files = new CatalogueFiles(join(folder, CATALOGUE_FILE_NAME));
    const path = join(folder, BUILDS_FILE_NAME);
    assert.deepEqual(files.readBuilds(), []);
    writeFileSync(path, "{ not json");
    assert.deepEqual(files.readBuilds(), []);
    files.writeBuilds([]);
    assert.equal(readFileSync(`${path}.unread`, "utf-8"), "{ not json");
    assert.deepEqual(parseJson(readFileSync(path, "utf-8")), { version: 1, builds: [] });
  }));

test("a damaged catalogue is empty, and characters kept for another version of the game are not used", () =>
  withFolder(async (folder) => {
    const path = join(folder, CATALOGUE_FILE_NAME);
    const files = new CatalogueFiles(path);
    writeFileSync(path, "{ not json");
    assert.deepEqual(files.readCatalogue().assets, []);
    files.writeGameNpcs([], "1.0");
    assert.deepEqual([files.readGameNpcs("1.0"), files.readGameNpcs("1.1")], [[], []]);
  }));
