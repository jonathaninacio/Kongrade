/**
 * The operations added for the rhinodrome sub-floor, on small invented files (no game files):
 *   - copies from another map: moving with linked objects, removing links, chosen link seeds, camera tickets, and
 *     copies that link to an earlier copy;
 *   - data files: changing or adding a value, appending a copied entry, refusing what does not match;
 *   - preload entries.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import type { BnzonOperation, BnzonPatch, CopyObjectOperation } from "../../core/bnzon/bnzonTypes.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { decodeTaggedValue, encodeTaggedValue, type TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { BymlArray, BymlHash, BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { valueAt } from "../support/bymlQuery.ts";

function rootFrom(json: TaggedJson): BymlArray | BymlHash {
  const value = decodeTaggedValue(json, "test");
  if (typeof value === "string" || (value.kind !== "array" && value.kind !== "hash")) {
    throw new Error("test data must be a list or an object");
  }
  return value;
}

const PRESET_ARCHIVE = "Voxel/Preset.alsarc.zs";
const PRESET_MEMBER = "Race.preset.bgyml";

/**
 * Invented files: a source map "Lake" with a camera intro linked to a switch and an area that turns the same switch
 * on, a target map "Race", their camera files, an archive of data documents, and a preload list.
 */
function inventedSource(): GameFileSource {
  const at = (x: number, y: number, z: number): TaggedJson => ({ X: { $f32: x }, Y: { $f32: y }, Z: { $f32: z } });
  const node = (id: string, extra: { [key: string]: TaggedJson } = {}): { [key: string]: TaggedJson } => ({
    Id: id,
    Guid: `${id}-guid`,
    PreviousIds: [`${id}-guid`],
    PlacementFileName: "Lake",
    ...extra,
  });
  const lakeSwitch = node("switch", { UnitConfigName: "StageSwitch", Translate: at(10, 0, 0) });
  const lake: TaggedJson = [
    {
      ObjectList: [
        node("intro", {
          Translate: at(0, 0, 0),
          Links: {
            Camera: [node("camera", { Translate: at(0, 5, 0) })],
            SwitchAppear: [lakeSwitch],
            Mission: [node("mission")],
          },
        }),
        node("piece", { UnitConfigName: "RaceLevelModel02", GuidUInt64: { $u64: "11079250963593979777" }, Translate: at(3, 0, 0) }),
      ],
      AreaList: [node("ground", { Translate: at(0, 0, 0), Links: { SwitchAreaOn: [lakeSwitch] } })],
    },
  ];
  const race: TaggedJson = [{ ObjectList: [], AreaList: [] }, { ObjectList: [], AreaList: [] }];
  const ticket = (objectId: string, x: number): TaggedJson => ({
    Id: { ObjId: objectId },
    Param: { Position: { Type: "MultVec", Value: at(x, 1, 2) }, Speed: { $f32: 3 } },
  });
  const files = new Map<string, Uint8Array>();
  for (const [name, json] of [["Lake", lake], ["Race", race]] as const) {
    files.set(`StageData/${name}.alsarc.zs`, writeSarc(new Map([[`${name}.byml`, writeByml(rootFrom(json))]])));
  }
  const cameraFile = (tickets: TaggedJson[]): Uint8Array => writeByml(rootFrom({ Tickets: tickets }), { endianness: "big" });
  files.set("Stage/Component/Camera/Lake.CameraParam.byml", cameraFile([ticket("intro", 100), ticket("camera", 200)]));
  files.set("Stage/Component/Camera/Race.CameraParam.byml", cameraFile([ticket("race-object", 1)]));
  const preset = writeByml(rootFrom({ Rock: "rock-list", Floors: [{ InfoType: "Floor", FloorNum: { $i32: 1100 } }, { InfoType: "Item" }] }));
  files.set(PRESET_ARCHIVE, writeSarc(new Map([[PRESET_MEMBER, preset], ["Other.bgyml", writeByml(rootFrom({ A: "b" }))]])));
  for (const scenario of [1, 2]) {
    files.set(`SystemData/PreLoadList/Race_${scenario}.byml.zs`, writeByml(rootFrom(["Pack/Actor/Old.pack"]), { endianness: "big", version: 4 }));
  }
  files.set("Pack/Actor/Cannon.pack.zs", new Uint8Array([1]));
  return {
    has: (gamePath) => files.has(gamePath),
    readFile(gamePath) {
      const data = files.get(gamePath);
      if (data === undefined) {
        throw new Error(`no file ${gamePath}`);
      }
      return data;
    },
  };
}

function patchWith(operations: BnzonOperation[]): BnzonPatch {
  return {
    formatVersion: 1,
    kind: "map",
    tunnels: { arrival: null, exit: null },
    sublayerNames: [],
    releaseNotes: null,
    floorBoxes: null,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "test",
    name: "test",
    author: "test",
    idNamespace: "test/namespace",
    map: "Race",
    scenario: 1, scenarios: [1],
    layerCount: 1,
    risky: false,
    remix: null,
    version: null,
    description: null,
    contact: null,
    website: null,
    operations,
  };
}

function copy(objectId: string, fromList: string, idSeed: string, extra: Partial<CopyObjectOperation> = {}): CopyObjectOperation {
  return {
    operation: "copyObject",
    fromMap: "Lake",
    fromScenario: null,
    fromList,
    objectId,
    toMap: "Race",
    scenarios: "all",
    toList: fromList,
    idSeed,
    remove: [],
    linkIdSeeds: new Map(),
    moveTo: null,
    set: [],
    ...extra,
  };
}

function documentOf(files: ReadonlyMap<string, Uint8Array>, gamePath: string, member: string | null = null): BymlValue {
  const stored = files.get(gamePath);
  assert.ok(stored !== undefined, `the patcher must output ${gamePath}`);
  const data = gamePath.endsWith(".zs") ? decompressZstd(stored) : stored;
  const document = member === null ? data : readSarc(data).files.get(member);
  assert.ok(document !== undefined, `${gamePath} must hold ${member ?? ""}`);
  const root = readByml(document).root;
  assert.ok(root !== null);
  return root;
}

test("an object linked at several places of a copy stays one object: the same identifiers, one camera ticket", () => {
  // As the game's Cranky: his banana turns a switch on (SwitchDeadOn, "Write") that his dialogue reads
  // (SwitchEventChange, "Read"). Here the object linked twice is "camera", which has a camera ticket.
  const base = inventedSource();
  const lakePath = "StageData/Lake.alsarc.zs";
  const shared = { Id: "camera", Guid: "camera-guid", PreviousIds: ["camera-guid"], PlacementFileName: "Lake" };
  const lake: TaggedJson = [
    {
      ObjectList: [
        {
          Id: "giver",
          Guid: "giver-guid",
          PlacementFileName: "Lake",
          Links: {
            BananamondSub: [{ Id: "held", Guid: "held-guid", PlacementFileName: "Lake", LinkType: "Normal", Links: { SwitchDeadOn: [{ ...shared, LinkType: "Write" }] } }],
            SwitchEventChange: [{ ...shared, LinkType: "Read" }],
          },
        },
      ],
      AreaList: [],
    },
  ];
  const lakeFile = writeSarc(new Map([["Lake.byml", writeByml(rootFrom(lake))]]));
  const source: GameFileSource = { has: (path) => path === lakePath || base.has(path), readFile: (path) => (path === lakePath ? lakeFile : base.readFile(path)) };
  const result = applyBnzonPatch(patchWith([copy("giver", "ObjectList", "my-giver")]), source);
  const race = documentOf(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const written = valueAt(race, "0.ObjectList.0.Links.BananamondSub.0.Links.SwitchDeadOn.0") as Record<string, TaggedJson>;
  const read = valueAt(race, "0.ObjectList.0.Links.SwitchEventChange.0") as Record<string, TaggedJson>;
  assert.notEqual(written["Id"], "camera", "the copy has new identifiers");
  for (const field of ["Id", "Guid", "PreviousIds"]) {
    assert.deepEqual(read[field], written[field], `one object, the same ${field} at both places`);
  }
  assert.deepEqual([written["LinkType"], read["LinkType"]], ["Write", "Read"], "each place keeps how it links");
  assert.notEqual(valueAt(race, "0.ObjectList.0.Links.BananamondSub.0.Id"), written["Id"], "the other linked objects keep their own");
  const tickets = valueAt(documentOf(result.files, "Stage/Component/Camera/Race.CameraParam.byml"), "Tickets");
  assert.ok(Array.isArray(tickets));
  const ticketObject = (ticket: TaggedJson): unknown => (typeof ticket === "object" && ticket !== null && !Array.isArray(ticket) ? (ticket["Id"] as Record<string, TaggedJson> | undefined)?.["ObjId"] : undefined);
  assert.equal(tickets.filter((ticket) => ticketObject(ticket) === written["Id"]).length, 1, "its camera ticket is copied once");
});

test("a copy from another map moves with its links, drops removed links, and takes its camera tickets", () => {
  const result = applyBnzonPatch(
    patchWith([
      copy("intro", "ObjectList", "my-intro", {
        remove: [["Links", "Mission"]],
        moveTo: [100, -295, 50],
        linkIdSeeds: new Map([["Links.Camera.0", "my-camera"]]),
      }),
    ]),
    inventedSource(),
  );
  const race = documentOf(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const intro = "0.ObjectList.0";
  assert.deepEqual(valueAt(race, `${intro}.Translate`), { X: { $f32: 100 }, Y: { $f32: -295 }, Z: { $f32: 50 } });
  assert.deepEqual(valueAt(race, `${intro}.Links.Camera.0.Translate`), { X: { $f32: 100 }, Y: { $f32: -290 }, Z: { $f32: 50 } });
  assert.deepEqual(valueAt(race, `${intro}.Links.SwitchAppear.0.Translate`), { X: { $f32: 110 }, Y: { $f32: -295 }, Z: { $f32: 50 } });
  assert.equal(getAtPath(race, [0, "ObjectList", 0, "Links", "Mission"]), undefined, "the removed link must be gone");
  assert.equal(valueAt(race, `${intro}.Links.Camera.0.PlacementFileName`), "Race");
  assert.deepEqual(valueAt(race, "1.ObjectList.0"), valueAt(race, intro), "both scenarios get the copy");

  const camera = documentOf(result.files, "Stage/Component/Camera/Race.CameraParam.byml");
  assert.equal(valueAt(camera, "Tickets.0.Id.ObjId"), "race-object", "the map's own tickets stay first");
  assert.equal(valueAt(camera, "Tickets.1.Id.ObjId"), valueAt(race, `${intro}.Id`));
  assert.equal(valueAt(camera, "Tickets.2.Id.ObjId"), valueAt(race, `${intro}.Links.Camera.0.Id`));
  // The intro moved by (100, -295, 50): its ticket's position (100, 1, 2) moves the same way; other values stay.
  assert.deepEqual(valueAt(camera, "Tickets.1.Param.Position.Value"), { X: { $f32: 200 }, Y: { $f32: -294 }, Z: { $f32: 52 } });
  assert.deepEqual(valueAt(camera, "Tickets.1.Param.Speed"), { $f32: 3 });
  assert.equal(result.files.has("Stage/Component/Camera/Lake.CameraParam.byml"), false, "the source camera file is not rewritten");
});

test("a later copy links to the earlier copy of the same object, so copied objects stay connected", () => {
  const result = applyBnzonPatch(
    patchWith([
      copy("intro", "ObjectList", "my-intro", { moveTo: [100, -295, 50] }),
      copy("ground", "AreaList", "my-ground"),
    ]),
    inventedSource(),
  );
  const race = documentOf(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  assert.deepEqual(valueAt(race, "0.AreaList.0.Links.SwitchAreaOn.0"), valueAt(race, "0.ObjectList.0.Links.SwitchAppear.0"));
  assert.notEqual(valueAt(race, "0.AreaList.0.Links.SwitchAreaOn.0.Id"), "switch");
});

test("a copy that takes an object of the patch holds it in its link; it leaves the map's list and keeps its own turn", () => {
  const patch = (takes: readonly string[]): BnzonPatch =>
    patchWith([
      copy("piece", "ObjectList", "foe", { moveTo: [5, 6, 7] }),
      copy("intro", "ObjectList", "watcher", {
        remove: [["Links", "Camera"], ["Links", "SwitchAppear"], ["Links", "Mission"]],
        moveTo: [1, 1, 1],
        turnY: 90,
        takes,
        set: [{ field: ["Links", "Watched"], value: decodeTaggedValue([{ $node: "foe", LinkType: "Normal" }], "test") }],
      }),
    ]);
  const race = documentOf(applyBnzonPatch(patch(["foe"]), inventedSource()).files, "StageData/Race.alsarc.zs", "Race.byml");
  for (const scenario of [0, 1]) {
    const list = valueAt(race, `${scenario}.ObjectList`);
    assert.ok(Array.isArray(list));
    assert.equal(list.length, 1, "only the watcher is in the map's list");
    assert.deepEqual(valueAt(race, `${scenario}.ObjectList.0.Links.Watched.0.Translate`), { X: { $f32: 5 }, Y: { $f32: 6 }, Z: { $f32: 7 } });
    assert.equal(valueAt(race, `${scenario}.ObjectList.0.Links.Watched.0.LinkType`), "Normal");
  }
  // Not taken: both are in the list, as before.
  const both = valueAt(documentOf(applyBnzonPatch(patch([]), inventedSource()).files, "StageData/Race.alsarc.zs", "Race.byml"), "0.ObjectList");
  assert.ok(Array.isArray(both) && both.length === 2);
  assert.throws(() => applyBnzonPatch(patch(["other"]), inventedSource()), /"takes" names "other"/);
});

test("two copies of one object, each naming its linked object's seed, get a linked object each (two Barrels of one cannon)", () => {
  // 2026-12-21: the second copy linked the first copy's camera again (its seed then named no new object, and was refused).
  const result = applyBnzonPatch(
    patchWith([
      copy("intro", "ObjectList", "barrel-a", { moveTo: [100, 0, 0], linkIdSeeds: new Map([["Links.Camera.0", "barrel-a/camera"]]) }),
      copy("intro", "ObjectList", "barrel-b", { moveTo: [-100, 0, 0], linkIdSeeds: new Map([["Links.Camera.0", "barrel-b/camera"]]) }),
    ]),
    inventedSource(),
  );
  const race = documentOf(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const first = valueAt(race, "0.ObjectList.0.Links.Camera.0") as Record<string, TaggedJson>;
  const second = valueAt(race, "0.ObjectList.1.Links.Camera.0") as Record<string, TaggedJson>;
  assert.notEqual(first["Id"], second["Id"], "a camera each");
  assert.deepEqual(first["Translate"], { X: { $f32: 100 }, Y: { $f32: 5 }, Z: { $f32: 0 } });
  assert.deepEqual(second["Translate"], { X: { $f32: -100 }, Y: { $f32: 5 }, Z: { $f32: 0 } }, "each where its own copy is");
  // A link it names no seed for is still shared with the earlier copy (the copied objects stay connected).
  assert.deepEqual(valueAt(race, "0.ObjectList.1.Links.SwitchAppear.0.Id"), valueAt(race, "0.ObjectList.0.Links.SwitchAppear.0.Id"));
});

test("each copy gets a GuidUInt64 of its own (the key of a map piece's baked collision); a row without one gets none", () => {
  // 2026-12-04 (test 30): copies that kept their model's GuidUInt64 had no collision in the game.
  const result = applyBnzonPatch(
    patchWith([copy("piece", "ObjectList", "piece-a"), copy("piece", "ObjectList", "piece-b"), copy("intro", "ObjectList", "intro")]),
    inventedSource(),
  );
  const race = documentOf(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const first = valueAt(race, "0.ObjectList.0.GuidUInt64") as { $u64: string };
  const second = valueAt(race, "0.ObjectList.1.GuidUInt64") as { $u64: string };
  assert.match(first.$u64, /^\d+$/);
  assert.notEqual(first.$u64, "11079250963593979777", "not the model's");
  assert.notEqual(first.$u64, second.$u64, "two copies of one model differ");
  assert.equal(getAtPath(race, [0, "ObjectList", 2, "GuidUInt64"]), undefined, "a row without one gets none");
  // The same patch writes the same values (the value comes from the seed).
  const again = documentOf(applyBnzonPatch(patchWith([copy("piece", "ObjectList", "piece-a")]), inventedSource()).files, "StageData/Race.alsarc.zs", "Race.byml");
  assert.deepEqual(valueAt(again, "0.ObjectList.0.GuidUInt64"), first);
});

test("a link seed for a link that the copy does not have is refused", () => {
  assert.throws(
    () =>
      applyBnzonPatch(
        patchWith([copy("intro", "ObjectList", "x", { linkIdSeeds: new Map([["Links.Nothing.0", "seed"]]) })]),
        inventedSource(),
      ),
    /linkIdSeeds names "Links\.Nothing\.0"/,
  );
});

test("data values: a new key is added, an existing one is changed only when it has the expected value", () => {
  const value = decodeTaggedValue("seal-list", "test");
  const result = applyBnzonPatch(
    patchWith([
      { operation: "setDataValue", file: PRESET_ARCHIVE, member: PRESET_MEMBER, field: ["Seal"], expected: null, value },
      {
        operation: "setDataValue",
        file: PRESET_ARCHIVE,
        member: PRESET_MEMBER,
        field: ["Rock"],
        expected: decodeTaggedValue("rock-list", "test"),
        value: decodeTaggedValue("new-rock", "test"),
      },
    ]),
    inventedSource(),
  );
  const preset = documentOf(result.files, PRESET_ARCHIVE, PRESET_MEMBER);
  assert.equal(valueAt(preset, "Seal"), "seal-list");
  assert.equal(valueAt(preset, "Rock"), "new-rock");
  assert.deepEqual(encodeTaggedValue(documentOf(result.files, PRESET_ARCHIVE, "Other.bgyml")), { A: "b" }, "other members are kept");

  const addAgain = (): unknown =>
    applyBnzonPatch(
      patchWith([{ operation: "setDataValue", file: PRESET_ARCHIVE, member: PRESET_MEMBER, field: ["Rock"], expected: null, value }]),
      inventedSource(),
    );
  assert.throws(addAgain, /already exists/);
  const wrongExpected = (): unknown =>
    applyBnzonPatch(
      patchWith([{ operation: "setDataValue", file: PRESET_ARCHIVE, member: PRESET_MEMBER, field: ["Rock"], expected: value, value }]),
      inventedSource(),
    );
  assert.throws(wrongExpected, /the patch expected/);
});

test("an appended entry is a copy of the one matching entry, with its changes", () => {
  const append = (where: TaggedJson): BnzonPatch =>
    patchWith([
      {
        operation: "appendDataEntry",
        file: PRESET_ARCHIVE,
        member: PRESET_MEMBER,
        list: ["Floors"],
        copyWhere: new Map(Object.entries(typeof where === "object" && where !== null && !Array.isArray(where) ? where : {}).map(([key, item]) => [key, decodeTaggedValue(item, key)])),
        set: [{ field: ["FloorNum"], value: decodeTaggedValue({ $i32: 1101 }, "test") }],
      },
    ]);
  const result = applyBnzonPatch(append({ InfoType: "Floor" }), inventedSource());
  const preset = documentOf(result.files, PRESET_ARCHIVE, PRESET_MEMBER);
  assert.deepEqual(valueAt(preset, "Floors.2"), { InfoType: "Floor", FloorNum: { $i32: 1101 } });
  assert.deepEqual(valueAt(preset, "Floors.0.FloorNum"), { $i32: 1100 }, "the model entry is kept");
  assert.throws(() => applyBnzonPatch(append({ InfoType: "None" }), inventedSource()), /0 entries matching/);
});

test("preload entries go to every scenario's list, and an unknown file is refused", () => {
  const add = (entries: string[]): BnzonPatch => patchWith([{ operation: "addPreloadEntries", map: "Race", scenarios: "all", entries }]);
  const result = applyBnzonPatch(add(["Pack/Actor/Cannon.pack"]), inventedSource());
  for (const scenario of [1, 2]) {
    assert.deepEqual(encodeTaggedValue(documentOf(result.files, `SystemData/PreLoadList/Race_${scenario}.byml.zs`)), [
      "Pack/Actor/Old.pack",
      "Pack/Actor/Cannon.pack",
    ]);
  }
  assert.throws(() => applyBnzonPatch(add(["Pack/Actor/Missing.pack"]), inventedSource()), /not a file of the game/);
});

test("the patch reader refuses data operations on files the patcher writes itself, and unsafe paths", () => {
  const patchText = (operation: TaggedJson): string =>
    JSON.stringify({
      format: "bnzon",
      formatVersion: 1,
      recompVersion: "0.5.1+44ba6b1",
      game: "Donkey Kong Bananza",
      gameVersion: "3.2.0",
      tool: "test",
      name: "test",
      author: "test",
      idNamespace: "test",
      map: "Race",
      scenario: 1, scenarios: [1],
      operations: [operation],
    });
  const setValue = (file: string): string =>
    patchText({ operation: "setDataValue", file, field: "A", isNew: true, value: "x" });
  assert.throws(() => parseBnzon(setValue("StageData/RaceLevelStage.alsarc.zs")), /written by the patcher itself/);
  assert.throws(() => parseBnzon(setValue("../outside.byml")), /not a safe path/);
  assert.throws(() => parseBnzon(setValue("Voxel/./x.byml")), /not a safe path/);
  assert.doesNotThrow(() => parseBnzon(setValue("Voxel/VoxelMaterialPreset.alsarc.zs")));
  assert.throws(
    () => parseBnzon(patchText({ operation: "setDataValue", file: "a.byml", field: "A", value: "x" })),
    /either "expected"/,
  );
});

test("a copied switch can be shared by two objects through $node, with a change for one use", () => {
  const result = applyBnzonPatch(
    patchWith([
      {
        operation: "copySwitch",
        map: "Race",
        fromMap: "Lake",
        fromList: "ObjectList",
        objectId: "intro",
        link: ["Links", "SwitchAppear", 0],
        idSeed: "shared-switch",
        saveData: false,
        saveKept: false,
        savedAsBananaCollected: null,
        set: [],
      },
      copy("ground", "AreaList", "writer", {
        set: [{ field: ["Links", "SwitchAreaOn"], value: decodeTaggedValue([{ $node: "shared-switch" }], "v") }],
      }),
      copy("intro", "ObjectList", "reader", {
        set: [{ field: ["Links", "SwitchAppear"], value: decodeTaggedValue([{ $node: "shared-switch", LinkType: "Read" }], "v") }],
      }),
    ]),
    inventedSource(),
  );
  const race = documentOf(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const written = valueAt(race, "0.AreaList.0.Links.SwitchAreaOn.0");
  const read = valueAt(race, "0.ObjectList.0.Links.SwitchAppear.0");
  assert.ok(typeof written === "object" && written !== null && !Array.isArray(written));
  assert.ok(typeof read === "object" && read !== null && !Array.isArray(read));
  assert.equal(written["Id"], read["Id"], "one switch, used twice");
  assert.notEqual(written["Id"], "switch", "a new identifier");
  assert.equal(read["LinkType"], "Read");
  assert.equal(written["LinkType"], undefined, "the change is for one use only");
  assert.equal(written["PlacementFileName"], "Race");
  assert.throws(
    () =>
      applyBnzonPatch(
        patchWith([copy("ground", "AreaList", "w", { set: [{ field: ["Links", "X"], value: decodeTaggedValue([{ $node: "nothing" }], "v") }] })]),
        inventedSource(),
      ),
    /no earlier operation of this patch created an object with the seed "nothing"/,
  );
});
