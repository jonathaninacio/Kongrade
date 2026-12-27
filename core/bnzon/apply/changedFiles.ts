/**
 * Gathers the files that a patch changes, once all its operations are applied.
 */

import { compressZstd } from "../../formats/zstd.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { serializeStageMap } from "../../maps/stageMapFile.ts";
import { raiseCapacities } from "../../patcher/resourceCapacity.ts";
import { RESOURCE_SIZE_TABLE_PATH, updateResourceSizes } from "../../patcher/resourceSizes.ts";
import { useBananaCollectedCase } from "../../patcher/saveData/saveCases.ts";
import { extendMaterialTable, materialTablePath } from "../../voxel/ground/materialTable.ts";
import { stageMapOf } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";
import { extendPreloadList } from "./preloads.ts";

/** The changed files, by their path in the game. */
type ChangedFiles = Map<string, Uint8Array>;

/** Gives all the files, compressed as the game has them when `compress` is true. */
export function changedFiles(run: PatchRun, compress: boolean): ReadonlyMap<string, Uint8Array> {
  const files = mapFiles(run);
  const addedLines = addPreloadLists(run, files);
  addNewFiles(run, files);
  if (!run.forPreview) {
    addDataFiles(run, files, addedLines);
  }
  return compress ? new Map([...files].map(([path, data]) => [path, path.endsWith(".zs") ? compressZstd(data) : data])) : files;
}

function mapFiles(run: PatchRun): ChangedFiles {
  return new Map(
    [...run.changedMaps].map((name) => {
      const stageMap = stageMapOf(run, name);
      return [stageMap.gamePath, serializeStageMap(stageMap)];
    }),
  );
}

/**
 * Adds the preload lists. Gives the most lines that a list of each map gets: the game loads one of its lists at a time.
 */
function addPreloadLists(run: PatchRun, files: ChangedFiles): Map<string, number> {
  const addedLines = new Map<string, number>();
  for (const [listName, additions] of run.preloadAdditions) {
    const path = `SystemData/PreLoadList/${listName}.byml.zs`;
    const list = extendPreloadList(run, path, additions);
    files.set(path, list.data);
    const map = listName.replace(/_\d+$/, "");
    addedLines.set(map, Math.max(addedLines.get(map) ?? 0, list.added));
  }
  return addedLines;
}

function addNewFiles(run: PatchRun, files: ChangedFiles): void {
  run.newFiles.forEach((data, path) => files.set(path, data));
  for (const field of run.bakedFields.values()) {
    field.files().forEach((data, path) => files.set(path, data));
  }
  for (const [scene, added] of run.addedMaterials) {
    const path = materialTablePath(scene);
    files.set(path, extendMaterialTable(run.source.readFile(path), added));
  }
}

/**
 * Adds the data files of the game. The tables that give room to the files come last, because they need the other files.
 */
function addDataFiles(run: PatchRun, files: ChangedFiles, addedLines: ReadonlyMap<string, number>): void {
  for (const { modelGuid, switchGuid, bananaSeed } of run.switchesOnBananas) {
    const bananaGuid = computeUuid5(run.idNamespace, `${bananaSeed}/guid`);
    run.report.push(useBananaCollectedCase(run.dataFiles, run.source, { modelGuid, switchGuid, bananaGuid }));
  }
  run.dataFiles.serializeChanged().forEach((data, path) => files.set(path, data));
  // The patch itself may have changed this table.
  const withChanges = { has: (path: string) => run.source.has(path), readFile: (path: string) => files.get(path) ?? run.source.readFile(path) };
  const capacities = raiseCapacities(withChanges, addedLines);
  if (capacities !== null) {
    files.set(capacities.gamePath, capacities.data);
    run.report.push(...capacities.report);
  }
  if (files.size > 0 && run.source.has(RESOURCE_SIZE_TABLE_PATH)) {
    const { sizeTemplates, packMemberTemplates } = run;
    const sizes = updateResourceSizes(run.source, { files, sizeTemplates, packMemberTemplates });
    files.set(RESOURCE_SIZE_TABLE_PATH, sizes.table);
    run.report.push(...sizes.report.map((line) => `size table: ${line}`));
  }
}
