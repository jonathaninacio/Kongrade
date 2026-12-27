/**
 * The parameter file of a character that gives a banana (core/patcher/dialogues/parameterFiles.ts).
 * The first tests use an invented character. The last ones use Cranky, from the game of the user.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { type BymlHash, type BymlScalar, BymlTypeCode, type BymlValue, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { dialogueReference, makeBananaParameterFile, parameterFileListedPath, readBananaParameterModel } from "../../core/patcher/dialogues/parameterFiles.ts";
import { testsOnGame } from "../support/gameFiles.ts";

/** The version of BYML that the parameter files of the game have. */
const PARAMETER_FILE_VERSION = 7;

function booleanValue(value: boolean): BymlScalar {
  return { kind: "scalar", typeCode: BymlTypeCode.boolean, bytes: new Uint8Array([value ? 1 : 0, 0, 0, 0]) };
}

/** A character that is like Cranky: it has a dialogue, settings for its banana, and cameras. */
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

function readRoot(bytes: Uint8Array): BymlHash {
  const root = readByml(bytes).root;
  assert.ok(root !== null && isBymlHash(root));
  return root;
}

test("the parameter file names our dialogue and keeps every other setting of the model", () => {
  const model = inventedModel();
  const made = makeBananaParameterFile(model, "OurBananaDialogue");
  const madeRoot = readRoot(made);
  const modelRoot = readRoot(model);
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

testsOnGame("the parameter file made from the game's model", ({ romfs }) => {
  test("the parameter file made from the game's model has its banana settings on and names our dialogue", () => {
    const root = readRoot(makeBananaParameterFile(readBananaParameterModel(romfs), "OurBananaDialogue"));
    assert.equal(root.entries.get("EvfcPath"), dialogueReference("OurBananaDialogue"));
    for (const setting of ["IsExistGetBananamond", "IsUseBananamondEvent"]) {
      const value = root.entries.get(setting);
      assert.ok(value !== undefined && typeof value !== "string" && value.kind === "scalar" && value.bytes[0] === 1, setting);
    }
  });
});
