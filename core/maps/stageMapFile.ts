/**
 * Opening and saving a stage map: the SARC archive "StageData/<name>.alsarc.zs" and the BYML document
 * "<name>.byml" inside it.
 *
 * A map document is either one hash or an array of hashes, one per scenario (the versions of a map for the steps of
 * the story; RaceLevelStage has three). The rest of the code always sees a list of scenarios.
 */

import { readSarc, writeSarc } from "../formats/sarc.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { compressZstd } from "../formats/zstd.ts";
import { isBymlHash, type BymlHash } from "../formats/byml/bymlTypes.ts";

/** The data alignment of the game's map archives. */
const MAP_ARCHIVE_ALIGNMENT = 0x80;

/** Anything that gives the content of a game file, decompressed (the RomFS reader does). */
export interface GameFileSource {
  readFile(gamePath: string): Uint8Array;
  /** True when the game has this file. */
  has(gamePath: string): boolean;
  /** Every file path of the game, when the source can tell (the RomFS reader does; needed by "addVoxelNpcShape"). */
  listPaths?(): string[];
}

export interface StageMap {
  readonly stageName: string;
  readonly gamePath: string;
  /** False when the document's root is a single hash instead of a list of scenarios. */
  readonly hasScenarioList: boolean;
  readonly scenarios: readonly BymlHash[];
  readonly bymlVersion: number;
  readonly endianness: "little" | "big";
  /** The other files of the archive, kept as they are. */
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
  const document = readByml(data);
  const root = document.root;
  let scenarios: BymlHash[];
  let hasScenarioList: boolean;
  if (root !== null && root.kind === "array") {
    scenarios = root.items.map((item, index) => {
      if (!isBymlHash(item)) {
        throw new Error(`Scenario ${index} of map "${stageName}" is not an object.`);
      }
      return item;
    });
    hasScenarioList = true;
  } else if (root !== null) {
    scenarios = [root];
    hasScenarioList = false;
  } else {
    throw new Error(`The map "${stageName}" is empty.`);
  }
  return {
    stageName,
    gamePath,
    hasScenarioList,
    scenarios,
    bymlVersion: document.version,
    endianness: document.endianness,
    archiveFiles: archive.files,
    hashMultiplier: archive.hashMultiplier,
  };
}

/** Returns the map file as the game stores it: archive, compressed with Zstandard. */
export function saveStageMap(stageMap: StageMap): Uint8Array {
  return compressZstd(serializeStageMap(stageMap));
}

/** Returns the map archive, not compressed yet. */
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
