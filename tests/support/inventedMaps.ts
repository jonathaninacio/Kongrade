/**
 * Small invented maps for the patcher's tests (no game files): a source of game files built in memory, a patch around
 * a list of operations, and the reading back of a map the patcher wrote.
 */

import assert from "node:assert/strict";
import type { BnzonOperation, BnzonPatch } from "../../core/bnzon/bnzonTypes.ts";
import { decodeTaggedValue, type TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { isBymlHash, type BymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";

export function hashFrom(json: TaggedJson): BymlHash {
  const value = decodeTaggedValue(json, "test");
  if (!isBymlHash(value)) {
    throw new Error("test data must be an object");
  }
  return value;
}

/** An invented map with two scenarios; both hold the same death area, the second also holds a lamp. */
export function inventedMapJson(): TaggedJson {
  const deathArea = { Id: "death", Translate: { X: { $f32: 0 }, Y: { $f32: -342.8 }, Z: { $f32: 0 } } };
  return [
    { AreaList: [deathArea], ObjectList: [] },
    { AreaList: [deathArea], ObjectList: [{ Id: "lamp", Name: "Lamp" }] },
  ];
}

/** A source of game files that holds invented maps, built in memory. */
export function inventedSource(maps: Record<string, TaggedJson>): GameFileSource & { reads: string[] } {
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
    remix: null,
    version: null,
    description: null,
    contact: null,
    website: null,
    operations,
  };
}

/** Reads back the root (the list of scenarios) of a map written by the patcher. */
export function scenariosOf(files: ReadonlyMap<string, Uint8Array>, stageName: string): BymlValue {
  const stored = files.get(`StageData/${stageName}.alsarc.zs`);
  assert.ok(stored !== undefined, `the patcher must output ${stageName}`);
  const document = readSarc(decompressZstd(stored)).files.get(`${stageName}.byml`);
  assert.ok(document !== undefined);
  const root = readByml(document).root;
  assert.ok(root !== null);
  return root;
}
