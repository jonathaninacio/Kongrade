/** The header of an exported patch: the details of the mod, its Id namespace, its scenarios and what it cannot say. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { SUBLAYER_MAP } from "../../../core/bnzon/patchTypes.ts";
import { parseJson } from "../../../core/formats/json.ts";
import { newRecyclePair } from "../../../editor/viewer/blocks/recycleVoxel.ts";
import { newRegionPlacement, withRegionDescription } from "../../../editor/viewer/blocks/region/regionBlock.ts";
import { withRegionTaskAdded } from "../../../editor/viewer/blocks/region/regionTasks.ts";
import type { CatalogueAsset } from "../../../editor/viewer/catalogue/capturedAsset.ts";
import { gameLayerScenarios, withOtherScenarios } from "../../../editor/viewer/document/gameLayer.ts";
import type { ModDocument } from "../../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { withSwitch } from "../../../editor/viewer/document/modSwitches.ts";
import { newGameLayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { asSaved } from "../../support/asSaved.ts";
import { asset, assetOf, bareSublayer, elementAt, INFO, VERSIONS } from "../../support/exportedMods.ts";
import { jsonAt, objectAt, withJsonAt } from "../../support/jsonQuery.ts";
import { asSublayer } from "../../support/modElements.ts";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The text that the exported patch makes its Ids from. */
const namespaceOf = (mod: ModDocument): unknown => jsonAt(parseJson(modPatch(mod, assetOf, VERSIONS).text), "idNamespace");

test("a mod keeps its identity when it is renamed, changed, saved and read again", () => {
  for (const mod of [bareSublayer(), newGameLayer("RaceLevelStage", 3, null)]) {
    assert.match(mod.id, UUID);
    const exported = withModInfo(mod, INFO);
    assert.equal(namespaceOf(exported), `kongrade-editor/mods/${mod.id}`);
    const renamed = withModInfo(exported, { ...INFO, name: "Deep cave", author: "Someone" });
    assert.equal(namespaceOf(renamed), namespaceOf(exported));
    assert.equal(namespaceOf(readModDocument(asSaved(renamed), "mod")), namespaceOf(exported));
  }
});

test("two mods of one author with the same name are two mods", () => {
  assert.notEqual(namespaceOf(withModInfo(bareSublayer(), INFO)), namespaceOf(withModInfo(bareSublayer(), INFO)));
});

test("a session made before the UUIDs gets one, and keeps it once it is saved", () => {
  const { id: _id, ...older } = withModInfo(bareSublayer(), INFO);
  const opened = readModDocument(asSaved({ ...older, info: { ...older.info, idKey: "Me/Cave" } }), "mod");
  assert.match(opened.id, UUID);
  assert.deepEqual(opened.info, older.info, "the old identity is gone");
  assert.equal(readModDocument(asSaved(opened), "mod").id, opened.id);
});

test("an identity that is not a UUID is refused", () => {
  assert.throws(() => readModDocument(asSaved({ ...bareSublayer(), id: "Me/Cave" }), "mod"), /mod\.id must be the UUID of a mod/);
});

test("the header holds the mod's details (an empty one left out), the app's versions and the mod's Id namespace", () => {
  const mod = withModInfo(bareSublayer(), INFO);
  const header = objectAt(parseJson(modPatch(mod, assetOf, VERSIONS).text));
  assert.equal(header["name"], "Cave");
  assert.equal(header["layerCount"], 2);
  assert.equal(header["recompVersion"], "0.5.1+44ba6b1");
  assert.equal(header["idNamespace"], `kongrade-editor/mods/${mod.id}`);
  assert.equal("contact" in header, false);
  assert.equal("risky" in header, false, "a sublayer changes no game map");
  assert.deepEqual(modPatch(mod, assetOf, VERSIONS).blocker, null);
  // The user has not chosen the folder of the recomp, so its version is not known. The details have no name. The
  // patch waits for both.
  assert.deepEqual(modPatch(mod, assetOf, { recompVersion: null, gameVersion: null }).blocker, { kind: "versions" });
  assert.deepEqual(modPatch(bareSublayer(), assetOf, VERSIONS).blocker, { kind: "details" });
});

test("a sublayer is a sublayer patch: no map, its tunnels, every place relative to the arrival tunnel; read back", () => {
  const empty = asSublayer(withModInfo(bareSublayer(), INFO));
  const arrival = empty.arrival.position;
  const mod = withPlacement(empty, {
    assetKey: "rock",
    label: "Rock",
    position: [arrival[0] + 5, arrival[1] - 2, arrival[2] + 1],
    rotation: [0, 90, 0],
    scale: [2, 2, 2],
  });
  const made = modPatch(mod, assetOf, VERSIONS);
  const patch = parseBnzon(made.text);
  assert.equal(patch.kind, "sublayer");
  assert.equal(patch.map, SUBLAYER_MAP);
  assert.deepEqual(patch.tunnels.arrival?.position, [0, 0, 0]);
  const exit = empty.exit.position;
  assert.deepEqual(patch.tunnels.exit?.position, [exit[0] - arrival[0], exit[1] - arrival[1], exit[2] - arrival[2]]);
  const copy = patch.operations[0];
  assert.ok(copy?.operation === "copyObject");
  assert.deepEqual([copy.fromMap, copy.fromScenario, copy.objectId, copy.toMap], ["RaceLevelStage", 3, "rock", SUBLAYER_MAP]);
  assert.deepEqual(copy.moveTo, [5, -2, 1]);
  assert.equal(copy.scenarios, "all");
  assert.deepEqual(
    copy.set.map(({ field }) => field.join(".")),
    ["Rotate.X", "Rotate.Y", "Rotate.Z", "Scale.X", "Scale.Y", "Scale.Z"],
    "turned and stretched as Create shows it",
  );
  const preload = patch.operations[1];
  assert.ok(preload?.operation === "addPreloadEntries");
  assert.deepEqual(preload.entries, ["Pack/Actor/Rock.pack"]);
  assert.deepEqual(made.pending, [], "the tunnels are the patch's header");
});

test("a game layer can be in several scenarios: kept in its session, written once in its patch, the one it was opened from first", () => {
  const layer = withPlacement(withModInfo(newGameLayer("RaceLevelStage", 3, null), INFO), {
    assetKey: "rock",
    label: "Rock",
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  });
  assert.ok(layer.kind === "gameLayer");
  const everywhere = withOtherScenarios(layer, [2, 3, 1, 2]);
  assert.deepEqual(gameLayerScenarios(everywhere), [3, 1, 2]);
  assert.deepEqual(readModDocument(asSaved(everywhere), "session"), everywhere);
  assert.throws(() => readModDocument(withJsonAt(asSaved(layer), ["alsoIn"], [0]), "session"), /alsoIn\[0\] must be a whole number from 1/);
  const text = modPatch(everywhere, assetOf, VERSIONS).text;
  assert.deepEqual(jsonAt(parseJson(text), "scenario"), [3, 1, 2]);
  const patch = parseBnzon(text);
  assert.deepEqual([patch.scenario, patch.scenarios], [3, [1, 2, 3]]);
  assert.ok(patch.operations.every((operation) => "scenarios" in operation && String(operation.scenarios) === "1,2,3"));
  assert.deepEqual(withOtherScenarios(everywhere, []), layer, "back to its own alone");
});

test("what the patch cannot say yet: a second tunnel of a kind, lost assets (a RecycleVoxel pair, an unused switch are said)", () => {
  let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], priority: 3 });
  mod = withPlacement(mod, { assetKey: "gone", label: "Gone", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, { assetKey: "builtin:TunnelOut", label: "Tunnel OUT", position: [9, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  mod = withPlacement(mod, newRecyclePair([0, 0, 0]));
  mod = withSwitch(mod, "Open").document;
  assert.deepEqual(modPatch(mod, assetOf, VERSIONS).pending, [
    { part: "tunnels", count: 1 },
    { part: "missing", count: 1 },
  ]);
});

test("a region is left out of the export: the same patch as without it, nothing of its name or notes, no lost asset", () => {
  let mod = withModInfo(bareSublayer(), INFO);
  mod = withPlacement(mod, { assetKey: "rock", label: "Rock", position: [100, 50, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const without = modPatch(mod, assetOf, VERSIONS);
  let regions = withPlacement(mod, { ...newRegionPlacement(mod, [100, 50, 0]), label: "Secret village" });
  const id = regions.placements.at(-1)?.id ?? "";
  const described = withRegionDescription(regions, id, "Snowmen live here.");
  assert.ok(typeof described !== "string");
  const noted = withRegionTaskAdded(described, id, "Add a lamp");
  assert.ok(typeof noted !== "string");
  regions = noted;
  const made = modPatch(regions, assetOf, VERSIONS);
  assert.equal(made.text, without.text);
  assert.deepEqual(made.pending, without.pending);
  assert.ok(!/Secret village|Snowmen|Add a lamp|Region/.test(made.text));
});

test("no name or dialogue typed in the editor reaches the patch as anything but its text", () => {
  // The name of an element can look like a code, or have hidden characters. Its name in the game is its simple text.
  const banana = { ...elementAt("banana", [5, 0, 5]), className: "Bananamond", unitName: "BananamondSub" };
  const npc = { ...elementAt("npc", [5, 0, 5]), className: "NpcSimple", unitName: "NpcMonkey" };
  const assets = new Map<string, CatalogueAsset>([["banana", asset("banana", banana)], ["npc", asset("npc", npc)]]);
  const made = (document: Parameters<typeof modPatch>[0]): ReturnType<typeof modPatch> => modPatch(
    document,
    (placement) => assets.get(placement.assetKey),
    VERSIONS,
  );
  const placed = { position: [8, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1] } as const;
  const named = made(withPlacement(
    withModInfo(bareSublayer(), { ...INFO, name: "Ca\u202eve\u200b", author: "Me\u0007" }),
    { assetKey: "banana", label: 'Gold[[999.7:ffff]]\u202e "}],"x":1', ...placed },
  ));
  const patch = parseBnzon(named.text);
  assert.deepEqual([patch.name, patch.author], ["Cave", "Me"]);
  const added = patch.operations.find((operation) => operation.operation === "addBanana");
  assert.ok(added?.operation === "addBanana");
  assert.equal(added.name, 'Gold "}],"x":1', "quotes and brackets stay a text");
  assert.equal(
    patch.operations.length,
    parseBnzon(
      made(withPlacement(withModInfo(bareSublayer(), INFO), { assetKey: "banana", label: "Gold", ...placed })).text,
    ).operations.length,
    "nothing added",
  );
  // A mark that is not a code of the game stops the export. The message says which character has this dialogue.
  const says = (text: string): ReturnType<typeof modPatch>["blocker"] =>
    made(withPlacement(withModInfo(bareSublayer(), INFO), {
      assetKey: "npc",
      label: "Monkey",
      ...placed,
      dialogue: {
        kind: "balloon",
        lines: [{ key: "TalkBalloon", texts: { USen: "Hi", EUfr: text }, switch: null }],
      },
    })).blocker;
  assert.deepEqual(says("Salut [[999.7:ffffffff]]"), { kind: "unknownCodes", labels: ["Monkey"] });
  assert.equal(says("Salut [[0.3:0001]]toi[[0.3:ffff]] [ok]"), null);
});
