/**
 * Opens and saves the map of a level. It is the document "<name>.byml" in the archive "StageData/<name>.alsarc.zs".
 * A map has one or more scenarios, which are its versions for the steps of the story. The document is then a list of
 * them. A map with one scenario can have it without a list. The rest of the code always gets a list.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../formats/byml/bymlTypes.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";

/** The files in the archive of a map start at a multiple of this number. */
const MAP_ARCHIVE_ALIGNMENT = 0x80;

/** What gives the files of the game, already decompressed. `RomfsReader` is one. */
export interface GameFileSource {
  readFile(gamePath: string): Uint8Array;
  /** True when the game has this file. */
  has(gamePath: string): boolean;
  /** The path of every file of the game, when the source can say it. The operation "addVoxelNpcShape" needs it. */
  listPaths?(): string[];
}

export interface StageMap {
  readonly stageName: string;
  readonly gamePath: string;
  /** False when the map has a single scenario, written without a list. */
  readonly hasScenarioList: boolean;
  readonly scenarios: readonly BymlHash[];
  readonly bymlVersion: number;
  readonly endianness: "little" | "big";
  /** The other files of the archive. They do not change. */
  readonly archiveFiles: ReadonlyMap<string, Uint8Array>;
  readonly hashMultiplier: number;
}

export function stageMapGamePath(stageName: string): string {
  return `StageData/${stageName}.alsarc.zs`;
}

function documentName(stageName: string): string {
  return `${stageName}.byml`;
}

export function openStageMap(source: GameFileSource, stageName: string): StageMap {
  const gamePath = stageMapGamePath(stageName);
  const archive = readSarc(source.readFile(gamePath));
  const data = archive.files.get(documentName(stageName));
  if (data === undefined) {
    throw new Error(`"${gamePath}" has no "${documentName(stageName)}" inside.`);
  }
  const { root, version, endianness } = readByml(data);
  if (root === null) {
    throw new Error(`The map "${stageName}" is empty.`);
  }
  return {
    stageName,
    gamePath,
    hasScenarioList: root.kind === "array",
    scenarios: root.kind === "array" ? root.items.map((item, index) => requireScenario(item, index, stageName)) : [root],
    bymlVersion: version,
    endianness,
    archiveFiles: archive.files,
    hashMultiplier: archive.hashMultiplier,
  };
}

function requireScenario(item: BymlValue, index: number, stageName: string): BymlHash {
  if (!isBymlHash(item)) {
    throw new Error(`Scenario ${index} of map "${stageName}" is not an object.`);
  }
  return item;
}

/** The archive of the map, before it is compressed. */
export function serializeStageMap(stageMap: StageMap): Uint8Array {
  const root = stageMap.hasScenarioList ? { kind: "array" as const, items: stageMap.scenarios } : stageMap.scenarios[0];
  if (root === undefined) {
    throw new Error(`The map "${stageMap.stageName}" has no scenario to save.`);
  }
  const document = writeByml(root, {
    version: stageMap.bymlVersion,
    endianness: stageMap.endianness,
    shareIdenticalNodes: true,
  });
  const files = new Map(stageMap.archiveFiles);
  files.set(documentName(stageMap.stageName), document);
  return writeSarc(files, stageMap.hashMultiplier, MAP_ARCHIVE_ALIGNMENT);
}
