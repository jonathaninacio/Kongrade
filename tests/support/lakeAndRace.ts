/** An invented game with two maps, "Lake" and "Race", and a patch that copies from the first one to the second one. */

import assert from "node:assert/strict";
import type { BnzonOperation, CopyObjectOperation } from "../../core/bnzon/bnzonTypes.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { decodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import type { BymlArray, BymlHash, BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { readRoot } from "./bymlQuery.ts";

export function bymlFrom(json: JsonValue): BymlArray | BymlHash {
  const value = decodeTaggedValue(json, "test");
  if (typeof value === "string" || (value.kind !== "array" && value.kind !== "hash")) {
    throw new Error("test data must be a list or an object");
  }
  return value;
}

export const PRESET_ARCHIVE = "Voxel/Preset.alsarc.zs";
export const PRESET_MEMBER = "Race.preset.bgyml";

/**
 * The invented game has:
 * - a map "Lake", with a camera linked to a switch, and an area that turns this switch on;
 * - a map "Race", which gets the copies;
 * - the cameras of both maps, an archive of data and a list of files to load.
 */
export function lakeAndRace(): GameFileSource {
  const at = (x: number, y: number, z: number): JsonValue => ({ X: { $f32: x }, Y: { $f32: y }, Z: { $f32: z } });
  const node = (id: string, extra: { [key: string]: JsonValue } = {}): { [key: string]: JsonValue } => ({
    Id: id,
    Guid: `${id}-guid`,
    PreviousIds: [`${id}-guid`],
    PlacementFileName: "Lake",
    ...extra,
  });
  const lakeSwitch = node("switch", { UnitConfigName: "StageSwitch", Translate: at(10, 0, 0) });
  const lake: JsonValue = [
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
  const race: JsonValue = [{ ObjectList: [], AreaList: [] }, { ObjectList: [], AreaList: [] }];
  const ticket = (objectId: string, x: number): JsonValue => ({
    Id: { ObjId: objectId },
    Param: { Position: { Type: "MultVec", Value: at(x, 1, 2) }, Speed: { $f32: 3 } },
  });
  const files = new Map<string, Uint8Array>();
  for (const [name, json] of [["Lake", lake], ["Race", race]] as const) {
    files.set(`StageData/${name}.alsarc.zs`, writeSarc(new Map([[`${name}.byml`, writeByml(bymlFrom(json))]])));
  }
  const cameraFile = (tickets: JsonValue[]): Uint8Array => writeByml(bymlFrom({ Tickets: tickets }), { endianness: "big" });
  files.set("Stage/Component/Camera/Lake.CameraParam.byml", cameraFile([ticket("intro", 100), ticket("camera", 200)]));
  files.set("Stage/Component/Camera/Race.CameraParam.byml", cameraFile([ticket("race-object", 1)]));
  const preset = writeByml(bymlFrom({ Rock: "rock-list", Floors: [{ InfoType: "Floor", FloorNum: { $i32: 1100 } }, { InfoType: "Item" }] }));
  files.set(PRESET_ARCHIVE, writeSarc(new Map([[PRESET_MEMBER, preset], ["Other.bgyml", writeByml(bymlFrom({ A: "b" }))]])));
  for (const scenario of [1, 2]) {
    files.set(`SystemData/PreLoadList/Race_${scenario}.byml.zs`, writeByml(bymlFrom(["Pack/Actor/Old.pack"]), { endianness: "big", version: 4 }));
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

export function patchOfRace(operations: BnzonOperation[]): BnzonPatch {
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
    version: null,
    description: null,
    contact: null,
    website: null,
    operations,
  };
}

export function copyFromLake(objectId: string, fromList: string, idSeed: string, extra: Partial<CopyObjectOperation> = {}): CopyObjectOperation {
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

export function madeDocument(files: ReadonlyMap<string, Uint8Array>, gamePath: string, member: string | null = null): BymlValue {
  const stored = files.get(gamePath);
  assert.ok(stored !== undefined, `the patcher must output ${gamePath}`);
  const data = gamePath.endsWith(".zs") ? decompressZstd(stored) : stored;
  const document = member === null ? data : readSarc(data).files.get(member);
  assert.ok(document !== undefined, `${gamePath} must hold ${member ?? ""}`);
  const root = readRoot(document);
  return root;
}
