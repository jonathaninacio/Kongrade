/**
 * Checks how the "mods" folder of the recomp is written: only with files of the game, and without deleting anything of
 * the user.
 */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { MODS_MARK, writeModsFolder } from "../../patcher/install/modsFolder.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

/** Files of one byte. */
const filesNamed = (...paths: readonly string[]): ReadonlyMap<string, Uint8Array> => new Map(paths.map((path) => [path, new Uint8Array(1)]));

test("a path that leads out of the folder is refused, and nothing is written", (context) => {
  const folder = temporaryFolder(context);
  for (const path of ["../../out.zs", "a/../../../out.zs", "/out.zs", "C:/out.zs", "a\\..\\out.zs", "NUL", "Pack/x.zs."]) {
    assert.throws(() => writeModsFolder(join(folder, "game", "mods"), filesNamed("Pack/good.zs", path)), /cannot be written in the mods folder/, path);
  }
  assert.deepEqual(readdirSync(folder), []);
});

test("only the data of the game is written: never a program, a script or a shader", (context) => {
  const mods = join(temporaryFolder(context), "mods");
  for (const path of ["Pack/run.exe", "dinput8.dll", "Pack/x.bat", "Lua/boot.zs", "Shader/x.zs", "Event/x.bin", "Pack/no-ending"]) {
    assert.throws(() => writeModsFolder(mods, filesNamed(path)), /not one of the game's data files/, path);
  }
  assert.equal(existsSync(mods), false);
  const allowed = ["Pack/Actor/a.pack.zs", "Stage/StageParam/a.bgyml", "ClusteredRendering/a.byml", "Voxel/Const/a/vhead.bin", "BananamondInfoList.alsarc.zs"];
  writeModsFolder(mods, filesNamed(...allowed));
  assert.ok(allowed.every((path) => existsSync(join(mods, path))));
});

test("the folder of the user is renamed, never deleted", (context) => {
  const mods = join(temporaryFolder(context), "mods");
  mkdirSync(mods);
  writeFileSync(join(mods, "mine.txt"), "a file of the user");
  const setAside = writeModsFolder(mods, filesNamed("Pack/a.zs"));
  assert.equal(setAside, `${mods} (before Kongrade Patcher)`);
  assert.equal(readFileSync(join(setAside, "mine.txt"), "utf-8"), "a file of the user");
  assert.deepEqual(readdirSync(mods).sort(), [MODS_MARK, "Pack"]);

  // Without its mark, the folder is the one of the user again. The first name is taken, so this one has the date.
  rmSync(join(mods, MODS_MARK));
  assert.equal(writeModsFolder(mods, filesNamed("Pack/b.zs"), new Date("2026-12-05T03:30:00Z")), `${setAside} 2026-12-05T03-30-00`);
});

test("the folder that the patcher wrote is replaced", (context) => {
  const folder = temporaryFolder(context);
  const mods = join(folder, "mods");
  writeModsFolder(mods, filesNamed("Pack/a.zs"));
  assert.equal(writeModsFolder(mods, filesNamed("Pack/b.zs")), null);
  assert.deepEqual(readdirSync(join(mods, "Pack")), ["b.zs"]);
  assert.deepEqual(readdirSync(folder), ["mods"]);
});
