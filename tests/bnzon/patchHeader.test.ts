/**
 * Changing the details of a mod in the text of its patch. Only the values of the header change. The rest stays as its
 * author wrote it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { withPatchDetails } from "../../core/bnzon/patchHeader.ts";

const original = `{
  "format": "bnzon",
  "formatVersion": 1,
  "recompVersion": "0.5.1+44ba6b1",
  "game": "Donkey Kong Bananza",
  "gameVersion": "3.2.0",
  "tool": "Kongrade Editor",
  "name": "Old name",
  "author": "Someone",
  "idNamespace": "test/details",
  "map": "RaceLevelStage",
  "scenario": 1,
  "operations": [
    { "operation": "removeObject", "map": "RaceLevelStage", "list": "ObjectList", "objectId": "x" }
  ]
}
`;

const operationsText = original.slice(original.indexOf('"operations"'));

test("new details are written in the header, after the scenario, and the operations stay as written", () => {
  const changed = withPatchDetails(original, {
    name: "Tube \"climb\"",
    layerCount: 2,
    sublayerNames: [],
    author: "Me",
    version: "1.0",
    description: "A tube to climb.\nTwo lines.",
    contact: "me@example.com",
    website: "https://example.com",
    releaseNotes: "Two new caves.",
  });
  const patch = parseBnzon(changed);
  assert.equal(patch.releaseNotes, "Two new caves.");
  assert.equal(patch.contact, "me@example.com");
  assert.equal(patch.website, "https://example.com");
  assert.match(
    changed,
    /"description": .*,\n  "contact": "me@example.com",\n  "website": "https:\/\/example.com",\n  "releaseNotes": "Two new caves.",\n  "operations"/,
  );
  assert.equal(patch.name, 'Tube "climb"');
  assert.equal(patch.author, "Me");
  assert.equal(patch.layerCount, 2);
  assert.equal(patch.version, "1.0");
  assert.equal(patch.description, "A tube to climb.\nTwo lines.");
  assert.ok(changed.endsWith(operationsText), changed);
  assert.match(changed, /"scenario": 1,\n  "layerCount": 2,\n  "version": "1.0",\n  "description": /);
});

test("details already there are replaced in place, and an empty version, description, contact or website is taken out", () => {
  const withAll = withPatchDetails(original, {
    name: "A",
    layerCount: 1,
    sublayerNames: [],
    author: "B",
    version: "1",
    description: "C",
    contact: "me@example.com",
    website: "https://example.com",
    releaseNotes: null,
  });
  const emptied = withPatchDetails(withAll, {
    name: "A",
    layerCount: 3,
    sublayerNames: [],
    author: "B",
    version: "",
    description: null,
    contact: null,
    website: "",
    releaseNotes: "",
  });
  const patch = parseBnzon(emptied);
  assert.equal(patch.layerCount, 3);
  assert.equal(patch.version, null);
  assert.equal(patch.description, null);
  assert.ok(!emptied.includes('"version"') && !emptied.includes('"description"') && !emptied.includes('"website"'));
  assert.equal(patch.contact, null);
  assert.ok(emptied.endsWith(operationsText));
  assert.match(emptied, /"layerCount": 3,\n  "operations"/);
});

test("a detail that would break the patch is refused", () => {
  assert.throws(
    () => withPatchDetails(original, {
      name: "A",
      layerCount: 0,
      sublayerNames: [],
      author: "B",
      version: null,
      description: null,
      contact: null,
      website: null,
      releaseNotes: null,
    }),
    /layerCount/,
  );
});

test("the layers' names are written after the number of layers (the first layerCount of them), and taken out when none", () => {
  const details = {
    name: "A",
    layerCount: 2,
    sublayerNames: [" Cave ", "Grotto", "Extra"],
    author: "B",
    version: null,
    description: null,
    contact: null,
    website: null,
    releaseNotes: null,
  };
  const named = withPatchDetails(original, details);
  assert.match(named, /"layerCount": 2,\n  "sublayerNames": \["Cave","Grotto"\],/);
  assert.deepEqual(parseBnzon(named).sublayerNames, ["Cave", "Grotto"]);
  const unnamed = withPatchDetails(named, { ...details, sublayerNames: ["", " "] });
  assert.equal(unnamed.includes("sublayerNames"), false);
});
