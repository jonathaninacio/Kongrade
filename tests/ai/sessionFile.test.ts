/**
 * An AI changes a session file while the window is not open. It makes it, saves it, opens it, exports it, and goes back
 * a step.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { readSession } from "../../editor/viewer/document/read/readSession.ts";
import { AiOnFile, withFolder, withNewMod, WRITE } from "../support/aiOnFile.ts";

const COUNT_OF_NEW_MOD = newSublayer().placements.length;

test("a new mod is the window's new sublayer, saved at once, never over a file", () =>
  withFolder(async (folder) => {
    const ai = new AiOnFile();
    const path = join(folder, "mod.bnzsession");
    await ai.use("new_mod", { path });
    assert.equal(ai.view().elements.length, COUNT_OF_NEW_MOD);
    assert.ok(existsSync(path));
    await ai.refuses("new_mod", { path }, /exists already/);
    await ai.refuses("new_mod", { path: join(folder, "mod.json") }, /\.bnzsession/);
    writeFileSync(join(folder, "other.bnzsession"), "x");
    await ai.refuses("new_mod", { path: join(folder, "other.bnzsession") }, /exists already/);
  }));

test("a tool that needs a mod is refused when none is open", async () => {
  const ai = new AiOnFile();
  for (const tool of ["describe_mod", "save", "add_element", "check"]) {
    await ai.refuses(tool, {}, /No mod is open/);
  }
});

test("the AI cannot name a file of another computer", async () => {
  const ai = new AiOnFile();
  for (const path of ["\\\\server\\share\\mod.bnzsession", "//server/share/mod.bnzsession", "\\\\?\\UNC\\server\\share\\mod.bnzsession"]) {
    await ai.refuses("open_mod", { path }, /a network share cannot be named here/);
    await ai.refuses("new_mod", { path }, /a network share cannot be named here/);
  }
});

test("undo, redo and save keep the session as the window does", () =>
  withFolder(async (folder) => {
    const path = join(folder, "mod.bnzsession");
    const ai = new AiOnFile();
    await ai.use("new_mod", { path });
    const { id } = ai.host.session.mod();
    await ai.refuses("undo", {}, /Nothing to undo/);
    await ai.refuses("redo", {}, /Nothing to redo/);
    await ai.use("set_details", { name: "A mod", author: "Someone" });
    await ai.place(WRITE);
    await ai.use("undo");
    assert.equal(ai.view().elements.length, COUNT_OF_NEW_MOD);
    assert.deepEqual(ai.host.session.history(), { canUndo: true, canRedo: true });
    await ai.use("redo");
    await ai.use("save");
    const saved = readSession(readFileSync(path, "utf-8")).create.document;
    assert.equal(saved?.id, id, "the mod is still the same one");
    assert.equal(saved.info?.name, "A mod");
    assert.equal(saved.placements.length, COUNT_OF_NEW_MOD + 1);
    const again = new AiOnFile();
    await again.use("open_mod", { path });
    assert.equal(again.view().elements.length, COUNT_OF_NEW_MOD + 1);
  }));

test("a new or opened mod comes with the work expected", () =>
  withFolder(async (folder) => {
    const path = join(folder, "mod.bnzsession");
    for (const tool of ["new_mod", "open_mod"]) {
      const { expected, mode, session } = await new AiOnFile().use(tool, { path });
      assert.ok(Array.isArray(expected) && expected.length > 10);
      assert.deepEqual([mode, session], ["file", path]);
    }
  }));

test("without the game, the mod cannot be exported: the versions are not known", () =>
  withFolder(async (folder) => {
    const ai = new AiOnFile();
    await ai.use("new_mod", { path: join(folder, "mod.bnzsession") });
    const { blocker, checks } = await ai.use("check");
    assert.match(String(blocker), /versions/);
    assert.deepEqual(checks, []);
    await ai.refuses("export_bnzmap", { path: join(folder, "mod.bnzmap") }, /versions/);
    await ai.refuses("test_install", {}, /versions/);
    assert.equal(existsSync(join(folder, "mod.bnzmap")), false);
  }));

test("the tools of the window are refused without it, saying what to do", () =>
  withNewMod(async (ai) => {
    for (const tool of ["look_at", "go_to", "bake_preview", "list_maps", "open_map", "list_map_elements", "capture_elements", "add_to_catalogue"]) {
      await ai.refuses(tool, {}, /This only works with Kongrade Editor open/);
    }
    await ai.refuses("show_pictures", { elements: ["x"] }, /This only works with Kongrade Editor open/);
  }));
