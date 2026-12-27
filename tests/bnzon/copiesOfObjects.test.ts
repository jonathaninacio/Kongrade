/** Objects copied from one map to another by a patch, with what they are linked to. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { decodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { isJsonObject, type JsonValue } from "../../core/formats/json.ts";
import { writeSarc } from "../../core/formats/sarc.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { jsonAt, objectAt } from "../support/jsonQuery.ts";
import { bymlFrom, copyFromLake, lakeAndRace, madeDocument, patchOfRace } from "../support/lakeAndRace.ts";

test("an object linked at several places of a copy stays one object: the same identifiers, one camera ticket", () => {
  // This is how Cranky is made in the game. His banana turns a switch on ("Write", in SwitchDeadOn), and his dialogue
  // reads it ("Read", in SwitchEventChange). / Here, the object with two links is "camera", which has a ticket for a
  // camera.
  const base = lakeAndRace();
  const lakePath = "StageData/Lake.alsarc.zs";
  const shared = { Id: "camera", Guid: "camera-guid", PreviousIds: ["camera-guid"], PlacementFileName: "Lake" };
  const lake: JsonValue = [
    {
      ObjectList: [
        {
          Id: "giver",
          Guid: "giver-guid",
          PlacementFileName: "Lake",
          Links: {
            BananamondSub: [
              {
                Id: "held",
                Guid: "held-guid",
                PlacementFileName: "Lake",
                LinkType: "Normal",
                Links: { SwitchDeadOn: [{ ...shared, LinkType: "Write" }] },
              },
            ],
            SwitchEventChange: [{ ...shared, LinkType: "Read" }],
          },
        },
      ],
      AreaList: [],
    },
  ];
  const lakeFile = writeSarc(new Map([["Lake.byml", writeByml(bymlFrom(lake))]]));
  const source: GameFileSource = {
    has: (path) => path === lakePath || base.has(path),
    readFile: (path) => (path === lakePath ? lakeFile : base.readFile(path)),
  };
  const result = applyBnzonPatch(patchOfRace([copyFromLake("giver", "ObjectList", "my-giver")]), source);
  const race = madeDocument(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const written = objectAt(valueAt(race, "0.ObjectList.0.Links.BananamondSub.0.Links.SwitchDeadOn.0"));
  const read = objectAt(valueAt(race, "0.ObjectList.0.Links.SwitchEventChange.0"));
  assert.notEqual(written["Id"], "camera", "the copy has new identifiers");
  for (const field of ["Id", "Guid", "PreviousIds"]) {
    assert.deepEqual(read[field], written[field], `one object, the same ${field} at both places`);
  }
  assert.deepEqual([written["LinkType"], read["LinkType"]], ["Write", "Read"], "each place keeps how it links");
  assert.notEqual(valueAt(race, "0.ObjectList.0.Links.BananamondSub.0.Id"), written["Id"], "the other linked objects keep their own");
  const tickets = valueAt(madeDocument(result.files, "Stage/Component/Camera/Race.CameraParam.byml"), "Tickets");
  assert.ok(Array.isArray(tickets));
  const ticketObject = (ticket: JsonValue): JsonValue | undefined => (isJsonObject(ticket) && isJsonObject(ticket["Id"]) ? ticket["Id"]["ObjId"] : undefined);
  assert.equal(tickets.filter((ticket) => ticketObject(ticket) === written["Id"]).length, 1, "its camera ticket is copied once");
});

test("a copy from another map moves with its links, drops removed links, and takes its camera tickets", () => {
  const result = applyBnzonPatch(
    patchOfRace([
      copyFromLake("intro", "ObjectList", "my-intro", {
        remove: [["Links", "Mission"]],
        moveTo: [100, -295, 50],
        linkIdSeeds: new Map([["Links.Camera.0", "my-camera"]]),
      }),
    ]),
    lakeAndRace(),
  );
  const race = madeDocument(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const intro = "0.ObjectList.0";
  assert.deepEqual(valueAt(race, `${intro}.Translate`), { X: { $f32: 100 }, Y: { $f32: -295 }, Z: { $f32: 50 } });
  assert.deepEqual(valueAt(race, `${intro}.Links.Camera.0.Translate`), { X: { $f32: 100 }, Y: { $f32: -290 }, Z: { $f32: 50 } });
  assert.deepEqual(valueAt(race, `${intro}.Links.SwitchAppear.0.Translate`), { X: { $f32: 110 }, Y: { $f32: -295 }, Z: { $f32: 50 } });
  assert.equal(getAtPath(race, [0, "ObjectList", 0, "Links", "Mission"]), undefined, "the removed link must be gone");
  assert.equal(valueAt(race, `${intro}.Links.Camera.0.PlacementFileName`), "Race");
  assert.deepEqual(valueAt(race, "1.ObjectList.0"), valueAt(race, intro), "both scenarios get the copy");

  const camera = madeDocument(result.files, "Stage/Component/Camera/Race.CameraParam.byml");
  assert.equal(valueAt(camera, "Tickets.0.Id.ObjId"), "race-object", "the map's own tickets stay first");
  assert.equal(valueAt(camera, "Tickets.1.Id.ObjId"), valueAt(race, `${intro}.Id`));
  assert.equal(valueAt(camera, "Tickets.2.Id.ObjId"), valueAt(race, `${intro}.Links.Camera.0.Id`));
  // The intro moves by (100, −295, 50), and so does the place in its ticket. The other values stay.
  assert.deepEqual(valueAt(camera, "Tickets.1.Param.Position.Value"), { X: { $f32: 200 }, Y: { $f32: -294 }, Z: { $f32: 52 } });
  assert.deepEqual(valueAt(camera, "Tickets.1.Param.Speed"), { $f32: 3 });
  assert.equal(result.files.has("Stage/Component/Camera/Lake.CameraParam.byml"), false, "the source camera file is not rewritten");
});

test("a later copy links to the earlier copy of the same object, so copied objects stay connected", () => {
  const result = applyBnzonPatch(
    patchOfRace([
      copyFromLake("intro", "ObjectList", "my-intro", { moveTo: [100, -295, 50] }),
      copyFromLake("ground", "AreaList", "my-ground"),
    ]),
    lakeAndRace(),
  );
  const race = madeDocument(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  assert.deepEqual(valueAt(race, "0.AreaList.0.Links.SwitchAreaOn.0"), valueAt(race, "0.ObjectList.0.Links.SwitchAppear.0"));
  assert.notEqual(valueAt(race, "0.AreaList.0.Links.SwitchAreaOn.0.Id"), "switch");
});

test("a copy that takes an object of the patch holds it in its link; it leaves the map's list and keeps its own turn", () => {
  const patch = (takes: readonly string[]): BnzonPatch =>
    patchOfRace([
      copyFromLake("piece", "ObjectList", "foe", { moveTo: [5, 6, 7] }),
      copyFromLake("intro", "ObjectList", "watcher", {
        remove: [["Links", "Camera"], ["Links", "SwitchAppear"], ["Links", "Mission"]],
        moveTo: [1, 1, 1],
        turnY: 90,
        takes,
        set: [{ field: ["Links", "Watched"], value: decodeTaggedValue([{ $node: "foe", LinkType: "Normal" }], "test") }],
      }),
    ]);
  const race = madeDocument(applyBnzonPatch(patch(["foe"]), lakeAndRace()).files, "StageData/Race.alsarc.zs", "Race.byml");
  for (const scenario of [0, 1]) {
    const list = valueAt(race, `${scenario}.ObjectList`);
    assert.ok(Array.isArray(list));
    assert.equal(list.length, 1, "only the watcher is in the map's list");
    assert.deepEqual(valueAt(race, `${scenario}.ObjectList.0.Links.Watched.0.Translate`), { X: { $f32: 5 }, Y: { $f32: 6 }, Z: { $f32: 7 } });
    assert.equal(valueAt(race, `${scenario}.ObjectList.0.Links.Watched.0.LinkType`), "Normal");
  }
  // The first one is not taken away, so both are in the list, as before.
  const both = valueAt(madeDocument(applyBnzonPatch(patch([]), lakeAndRace()).files, "StageData/Race.alsarc.zs", "Race.byml"), "0.ObjectList");
  assert.ok(Array.isArray(both) && both.length === 2);
  assert.throws(() => applyBnzonPatch(patch(["other"]), lakeAndRace()), /"takes" names "other"/);
});

test("two copies of one object, each naming its linked object's seed, get a linked object each (two Barrels of one cannon)", () => {
  // ⚠️ The second copy must have a camera of its own. Linked to the camera of the first copy, its seed would name no
  // new object, and the patch would be refused.
  const result = applyBnzonPatch(
    patchOfRace([
      copyFromLake("intro", "ObjectList", "barrel-a", { moveTo: [100, 0, 0], linkIdSeeds: new Map([["Links.Camera.0", "barrel-a/camera"]]) }),
      copyFromLake("intro", "ObjectList", "barrel-b", { moveTo: [-100, 0, 0], linkIdSeeds: new Map([["Links.Camera.0", "barrel-b/camera"]]) }),
    ]),
    lakeAndRace(),
  );
  const race = madeDocument(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const first = objectAt(valueAt(race, "0.ObjectList.0.Links.Camera.0"));
  const second = objectAt(valueAt(race, "0.ObjectList.1.Links.Camera.0"));
  assert.notEqual(first["Id"], second["Id"], "a camera each");
  assert.deepEqual(first["Translate"], { X: { $f32: 100 }, Y: { $f32: 5 }, Z: { $f32: 0 } });
  assert.deepEqual(second["Translate"], { X: { $f32: -100 }, Y: { $f32: 5 }, Z: { $f32: 0 } }, "each where its own copy is");
  // When the patch gives no seed for a link, the copy keeps the object of the copy before it. So the two stay
  // connected.
  assert.deepEqual(valueAt(race, "0.ObjectList.1.Links.SwitchAppear.0.Id"), valueAt(race, "0.ObjectList.0.Links.SwitchAppear.0.Id"));
});

test("each copy gets a GuidUInt64 of its own (the key of a map piece's baked collision); a row without one gets none", () => {
  // ⚠️ The game gives no collision to a copy that keeps the "GuidUInt64" of its model.
  const result = applyBnzonPatch(
    patchOfRace([copyFromLake("piece", "ObjectList", "piece-a"), copyFromLake("piece", "ObjectList", "piece-b"), copyFromLake("intro", "ObjectList", "intro")]),
    lakeAndRace(),
  );
  const race = madeDocument(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const [first, second] = [0, 1].map((place) => jsonAt(valueAt(race, `0.ObjectList.${place}.GuidUInt64`), "$u64"));
  assert.match(String(first), /^\d+$/);
  assert.notEqual(first, "11079250963593979777", "not the model's");
  assert.notEqual(first, second, "two copies of one model differ");
  assert.equal(getAtPath(race, [0, "ObjectList", 2, "GuidUInt64"]), undefined, "a row without one gets none");
  // The value comes from the seed, so the same patch always writes the same one.
  const again = madeDocument(
    applyBnzonPatch(patchOfRace([copyFromLake("piece", "ObjectList", "piece-a")]), lakeAndRace()).files,
    "StageData/Race.alsarc.zs",
    "Race.byml",
  );
  assert.deepEqual(valueAt(again, "0.ObjectList.0.GuidUInt64"), { $u64: first });
});

test("a link seed for a link that the copy does not have is refused", () => {
  assert.throws(
    () =>
      applyBnzonPatch(
        patchOfRace([copyFromLake("intro", "ObjectList", "x", { linkIdSeeds: new Map([["Links.Nothing.0", "seed"]]) })]),
        lakeAndRace(),
      ),
    /linkIdSeeds names "Links\.Nothing\.0"/,
  );
});

test("a copied switch can be shared by two objects through $node, with a change for one use", () => {
  const result = applyBnzonPatch(
    patchOfRace([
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
      copyFromLake("ground", "AreaList", "writer", {
        set: [{ field: ["Links", "SwitchAreaOn"], value: decodeTaggedValue([{ $node: "shared-switch" }], "v") }],
      }),
      copyFromLake("intro", "ObjectList", "reader", {
        set: [{ field: ["Links", "SwitchAppear"], value: decodeTaggedValue([{ $node: "shared-switch", LinkType: "Read" }], "v") }],
      }),
    ]),
    lakeAndRace(),
  );
  const race = madeDocument(result.files, "StageData/Race.alsarc.zs", "Race.byml");
  const written = valueAt(race, "0.AreaList.0.Links.SwitchAreaOn.0");
  const read = valueAt(race, "0.ObjectList.0.Links.SwitchAppear.0");
  assert.ok(isJsonObject(written));
  assert.ok(isJsonObject(read));
  assert.equal(written["Id"], read["Id"], "one switch, used twice");
  assert.notEqual(written["Id"], "switch", "a new identifier");
  assert.equal(read["LinkType"], "Read");
  assert.equal(written["LinkType"], undefined, "the change is for one use only");
  assert.equal(written["PlacementFileName"], "Race");
  assert.throws(
    () =>
      applyBnzonPatch(
        patchOfRace([copyFromLake("ground", "AreaList", "w", { set: [{ field: ["Links", "X"], value: decodeTaggedValue([{ $node: "nothing" }], "v") }] })]),
        lakeAndRace(),
      ),
    /no earlier operation of this patch created an object with the seed "nothing"/,
  );
});
