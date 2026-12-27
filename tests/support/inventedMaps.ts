/**
 * Small invented maps for the tests of the patcher: a game in memory, a patch around some operations, and a reader for
 * the maps that the patcher writes.
 */

import assert from "node:assert/strict";
import type { BnzonOperation } from "../../core/bnzon/bnzonTypes.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { decodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { readRoot } from "./bymlQuery.ts";

export function hashFrom(json: JsonValue): BymlHash {
  const value = decodeTaggedValue(json, "test");
  if (!isBymlHash(value)) {
    throw new Error("test data must be an object");
  }
  return value;
}

/** An invented map with two scenarios. Both have the same death zone, and the second one also has a lamp. */
export function inventedMapJson(): JsonValue {
  const deathArea = { Id: "death", Translate: { X: { $f32: 0 }, Y: { $f32: -342.8 }, Z: { $f32: 0 } } };
  return [
    { AreaList: [deathArea], ObjectList: [] },
    { AreaList: [deathArea], ObjectList: [{ Id: "lamp", Name: "Lamp" }] },
  ];
}

/** The files of an invented game. Its maps are made in memory. */
export function inventedSource(maps: Record<string, JsonValue>): GameFileSource & { reads: string[] } {
  const files = new Map<string, Uint8Array>();
  for (const [stageName, json] of Object.entries(maps)) {
    const root = decodeTaggedValue(json, stageName);
    if (typeof root === "string" || (root.kind !== "array" && root.kind !== "hash")) {
      throw new Error("a map root must be a list or an object");
    }
    const document = writeByml(root, { shareIdenticalNodes: true });
    files.set(`StageData/${stageName}.alsarc.zs`, writeSarc(new Map([[`${stageName}.byml`, document]])));
  }
  const reads: string[] = [];
  return {
    reads,
    has: (gamePath: string) => files.has(gamePath),
    readFile(gamePath: string): Uint8Array {
      reads.push(gamePath);
      const data = files.get(gamePath);
      if (data === undefined) {
        throw new Error(`no file ${gamePath}`);
      }
      return data;
    },
  };
}

export function patchWith(operations: BnzonOperation[]): BnzonPatch {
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

/** Reads the scenarios of a map that the patcher wrote. */
export function scenariosOf(files: ReadonlyMap<string, Uint8Array>, stageName: string): BymlValue {
  const stored = files.get(`StageData/${stageName}.alsarc.zs`);
  assert.ok(stored !== undefined, `the patcher must output ${stageName}`);
  const document = readSarc(decompressZstd(stored)).files.get(`${stageName}.byml`);
  assert.ok(document !== undefined);
  const root = readRoot(document);
  return root;
}
