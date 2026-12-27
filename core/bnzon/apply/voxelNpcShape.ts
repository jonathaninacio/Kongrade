/**
 * Makes one more voxel body available in every map: the body of a character that only DK Island has, such as DodgeBoy.
 */

import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { makeVoxelNpcShapeFiles, preloadListsWithoutShape } from "../../patcher/voxelNpcShapes.ts";
import type { AddVoxelNpcShapeOperation } from "../moodTypes.ts";
import type { PatchRun } from "./patchRun.ts";
import { addPreloadLines } from "./preloads.ts";

export function addVoxelNpcShape(run: PatchRun, { shape }: AddVoxelNpcShapeOperation): void {
  // A preview does not show the characters.
  if (run.forPreview) {
    return;
  }
  const withNewFiles: GameFileSource = {
    has: (path) => run.newFiles.has(path) || run.source.has(path),
    readFile: (path) => run.newFiles.get(path) ?? run.source.readFile(path),
  };
  const made = makeVoxelNpcShapeFiles(withNewFiles, shape);
  if (made.pack === null) {
    run.report.push(`${made.packPath}: ${shape} is already there.`);
    return;
  }
  run.newFiles.set(made.packPath, made.pack);
  run.packMemberTemplates.set(made.member, made.roomTemplate);
  const lists = preloadListsWithoutShape(run.source, made.preloadLine);
  lists.forEach((list) => addPreloadLines(run, list, [made.preloadLine]));
  run.report.push(`${made.packPath}: shape ${shape} added (geometry added to ${lists.length} preload list(s)).`);
}
