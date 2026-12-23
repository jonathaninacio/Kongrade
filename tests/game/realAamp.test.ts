/**
 * AAMP files (core/formats/aamp.ts) on the real game: every AAMP file of two levels' environment files is read, written
 * and read again to the same values; a profile added to the Rhinodrome's list is read back with the others kept.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readAamp, withAampValues, writeAamp } from "../../core/formats/aamp.ts";
import { environmentProfileNames, withEnvironmentProfile } from "../../core/formats/environmentProfiles.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
const skip = "skipReason" in configured ? configured.skipReason : false;

test("the AAMP files of the Rhinodrome's and the forest's environments are written again to the same values", { skip }, () => {
  if ("skipReason" in configured) {
    return;
  }
  let count = 0;
  for (const level of ["RaceLevel", "ForestLevel"]) {
    for (const [name, bytes] of readSarc(configured.romfs.readFile(`Env/${level}.Nin_Ounce_NVN2.genvb.zs`)).files) {
      if (new TextDecoder().decode(bytes.subarray(0, 4)) !== "AAMP") {
        continue;
      }
      const document = readAamp(bytes);
      assert.deepEqual(readAamp(writeAamp(document)), document, `${level}: ${name}`);
      count++;
    }
  }
  assert.ok(count > 50, `${count} files`);
});

test("a profile added to the Rhinodrome's list: Default's files, the chosen kinds its own, the other profiles kept", { skip }, () => {
  if ("skipReason" in configured) {
    return;
  }
  const list = readSarc(configured.romfs.readFile("Env/RaceLevel.Nin_Ounce_NVN2.genvb.zs")).files.get("racelevel.bgenv");
  assert.ok(list !== undefined);
  const before = readAamp(list);
  const after = readAamp(writeAamp(withEnvironmentProfile(before, "KgFloor1101", ["baglccr", "baglblm"], (kind) => `kgfloor1101.${kind}`)));
  assert.deepEqual(environmentProfileNames(after), ["Default", "LevelStart", "KgFloor1101"]);
  const text = new TextDecoder("latin1").decode(writeAamp(after));
  for (const file of ["kgfloor1101.baglccr", "kgfloor1101.baglblm", "./kgfloor1101.aglccr", "./kgfloor1101.aglblm", "default.bprojgfxbase"]) {
    assert.ok(text.includes(file), file);
  }
  assert.deepEqual(after.root.lists[1]?.lists.slice(0, 2), before.root.lists[1]?.lists, "Default and LevelStart are kept");
  assert.throws(() => withEnvironmentProfile(before, "Default", ["baglccr"], (kind) => kind), /already has a profile/);
  assert.throws(() => withEnvironmentProfile(before, "KgFloor1", ["bnothing"], (kind) => kind), /no "\.bnothing" file/);
});

test("a mood's settings are set by their hash, with the value their type takes", { skip }, () => {
  if ("skipReason" in configured) {
    return;
  }
  const bytes = readSarc(configured.romfs.readFile("Env/DesertLevel.Nin_Ounce_NVN2.genvb.zs")).files.get("desertlevel01black.bprojgfxbase");
  assert.ok(bytes !== undefined);
  const before = readAamp(bytes);
  const after = readAamp(writeAamp(withAampValues(before, new Map<number, number | boolean | number[]>([[0x63aadc70, 2500], [0x2905bec0, [0.1, 0.8, 0.1, 1]], [0xa66fc390, true]]))));
  const value = (hash: number): Uint8Array | string | undefined => after.root.objects[0]?.parameters.find((parameter) => parameter.hash === hash)?.value;
  const floats = (hash: number): number[] => {
    const bytes = value(hash);
    assert.ok(bytes instanceof Uint8Array);
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return Array.from({ length: bytes.length / 4 }, (_, index) => Math.round(data.getFloat32(index * 4, true) * 1000) / 1000);
  };
  assert.deepEqual(floats(0x63aadc70), [2500]);
  assert.deepEqual(floats(0x2905bec0), [0.1, 0.8, 0.1, 1]);
  assert.deepEqual(value(0xa66fc390), new Uint8Array([1, 0, 0, 0]));
  // The others kept.
  assert.equal(after.root.objects[0]?.parameters.length, before.root.objects[0]?.parameters.length);
  assert.throws(() => withAampValues(before, new Map([[0x12345678, 1]])), /no setting 12345678/);
  assert.throws(() => withAampValues(before, new Map([[0x2905bec0, 1]])), /takes 4 numbers/);
  assert.throws(() => withAampValues(before, new Map([[0xa66fc390, 2]])), /takes true or false/);
});
