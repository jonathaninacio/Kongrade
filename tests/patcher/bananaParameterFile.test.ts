/**
 * The parameter file of an NPC that gives a banana (core/patcher/bananaParameterFile.ts), on an invented model, and,
 * with the user's game, on the game's own model (Cranky's).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { BymlTypeCode, isBymlHash, type BymlHash, type BymlScalar, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import {
  dialogueReference,
  makeBananaParameterFile,
  parameterFileListedPath,
  readBananaParameterModel,
} from "../../core/patcher/bananaParameterFile.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

/** The BYML version of the game's parameter files. */
const PARAMETER_FILE_VERSION = 7;

function booleanValue(value: boolean): BymlScalar {
  return { kind: "scalar", typeCode: BymlTypeCode.boolean, bytes: new Uint8Array([value ? 1 : 0, 0, 0, 0]) };
}

/** A model like Cranky's: a dialogue, its banana settings, its cameras. */
function inventedModel(settings: Readonly<Record<string, boolean>> = { IsExistGetBananamond: true, IsUseBananamondEvent: true }): Uint8Array {
  const entries = new Map<string, BymlValue>([
    ["EvfcPath", "Work/Event/EventFlow/SomeGameDialogue.evfc"],
    ["IsUseDefaultTalkCamera", booleanValue(false)],
    ["ObjectCameras", { kind: "array", items: ["Look1"] }],
  ]);
  for (const [name, value] of Object.entries(settings)) {
    entries.set(name, booleanValue(value));
  }
  return writeByml({ kind: "hash", entries }, { version: PARAMETER_FILE_VERSION });
}

function rootOf(bytes: Uint8Array): BymlHash {
  const root = readByml(bytes).root;
  assert.ok(root !== null && isBymlHash(root));
  return root;
}

test("the parameter file names our dialogue and keeps every other setting of the model", () => {
  const model = inventedModel();
  const made = makeBananaParameterFile(model, "OurBananaDialogue");
  const madeRoot = rootOf(made);
  const modelRoot = rootOf(model);
  assert.equal(madeRoot.entries.get("EvfcPath"), dialogueReference("OurBananaDialogue"));
  assert.deepEqual([...madeRoot.entries.keys()].sort(), [...modelRoot.entries.keys()].sort());
  for (const [name, value] of modelRoot.entries) {
    if (name !== "EvfcPath") {
      assert.deepEqual(madeRoot.entries.get(name), value, name);
    }
  }
  assert.equal(readByml(made).version, PARAMETER_FILE_VERSION);
});

test("the dialogue reference and the list path name the files by their own names", () => {
  assert.match(dialogueReference("OurBananaDialogue"), /\/OurBananaDialogue\.evfc$/);
  assert.match(parameterFileListedPath("OurSettings"), /^Work\/Event\/EvfcParam\/SimpleNpc\/OurSettings\..*\.gyml$/);
});

test("a model whose banana settings are not on is refused", () => {
  assert.throws(() => makeBananaParameterFile(inventedModel({ IsExistGetBananamond: true }), "Banana"), /IsUseBananamondEvent/);
  assert.throws(() => makeBananaParameterFile(inventedModel({ IsExistGetBananamond: false, IsUseBananamondEvent: true }), "Banana"), /IsExistGetBananamond/);
});

test("a model that names no dialogue is refused", () => {
  const model = writeByml({ kind: "hash", entries: new Map([["IsExistGetBananamond", booleanValue(true)]]) }, { version: PARAMETER_FILE_VERSION });
  assert.throws(() => makeBananaParameterFile(model, "Banana"), /names no dialogue/);
});

const configured = openConfiguredRomfs();

if ("skipReason" in configured) {
  test("the parameter file made from the game's model", { skip: configured.skipReason }, () => {});
} else {
  test("the parameter file made from the game's model has its banana settings on and names our dialogue", () => {
    const root = rootOf(makeBananaParameterFile(readBananaParameterModel(configured.romfs), "OurBananaDialogue"));
    assert.equal(root.entries.get("EvfcPath"), dialogueReference("OurBananaDialogue"));
    for (const setting of ["IsExistGetBananamond", "IsUseBananamondEvent"]) {
      const value = root.entries.get(setting);
      assert.ok(value !== undefined && typeof value !== "string" && value.kind === "scalar" && value.bytes[0] === 1, setting);
    }
  });
}
