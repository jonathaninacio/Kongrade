/**
 * The maps of the folder "maps", which come with each release. They are complete, they can be played without the risky
 * mode, and they give the address of the project.
 * tests/game/realReleaseMaps.test.ts installs them on the files of the game.
 */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PROJECT_PAGE } from "../core/about/about.ts";
import { readBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import { isRiskyPatch } from "../core/bnzon/riskyPatch.ts";

const root = join(import.meta.dirname, "..");

test("the release takes every map of the folder", () => {
  assert.ok(readdirSync(join(root, "maps")).every((name) => /^[A-Za-z0-9_-]+\.bnzmap$/.test(name)));
  assert.match(readFileSync(join(root, ".github", "workflows", "package.yml"), "utf-8"), /gh release create "\$TAG" packages\/\* maps\/\*\.bnzmap /);
});

for (const name of readdirSync(join(root, "maps"))) {
  test(`${name} can be read, and names the project`, () => {
    const { patch } = readBnzmap(readFileSync(join(root, "maps", name)));
    assert.equal(patch.kind, "sublayer");
    assert.equal(patch.website, PROJECT_PAGE);
    assert.equal(isRiskyPatch(patch), false);
  });
}
