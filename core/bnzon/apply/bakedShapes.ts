/**
 * Bakes the shapes of a mod into the ground that the game computed in advance.
 */

import { objectsOf } from "../../formats/byml/bymlEdits.ts";
import { vectorOf } from "../../formats/byml/bymlNumbers.ts";
import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import { mapVector } from "../../geometry/vector3.ts";
import { type BakedShape, bakeShapes } from "../../voxel/ground/bakeShapes.ts";
import { fieldFolder } from "../../voxel/ground/fieldFiles.ts";
import { GroundField } from "../../voxel/ground/GroundField.ts";
import { readMaterialTable } from "../../voxel/ground/materialTable.ts";
import { sceneOf } from "../../voxel/materials/palettes.ts";
import type { BakeVoxelShapesOperation } from "../voxelPieceTypes.ts";
import { selectedPositions, stageMapOf } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";

/**
 * Bakes the shapes into the ground of the scenarios that the operation names. Scenarios can share the same ground: it
 * is baked once.
 */
export function bakeVoxelShapes(run: PatchRun, operation: BakeVoxelShapesOperation): void {
  if (operation.map !== run.patchMap) {
    throw new Error(`this patch only changes the map "${run.patchMap}"; it cannot change "${operation.map}".`);
  }
  const stageMap = stageMapOf(run, operation.map);
  const lines: string[] = [];
  const bakedFolders = new Set<string>();
  for (const position of [...selectedPositions(run, operation.map, operation.scenarios)].sort((a, b) => a - b)) {
    const scenario = position + 1;
    const scene = sceneOf(run.source, operation.map, scenario);
    if (scene === null) {
      throw new Error(`scenario ${scenario} of "${operation.map}" names no scene: it has no precomputed terrain.`);
    }
    const shapes = shapesInScene(run, operation, scene);
    for (const item of objectsOf(stageMap.scenarios[position]?.entries.get("VoxelField"))) {
      const id = item.entries.get("Id");
      if (typeof id === "string" && !bakedFolders.has(fieldFolder(scene, id))) {
        bakedFolders.add(fieldFolder(scene, id));
        const changed = bakeField(run, item, fieldFolder(scene, id), shapes, `the field ${id} of scenario ${scenario}`);
        if (changed > 0) {
          lines.push(`${changed} cells of field ${id} (scene ${scene})`);
        }
      }
    }
  }
  if (lines.length === 0) {
    throw new Error("no precomputed field of the selected scenarios holds the shapes: nothing was baked.");
  }
  run.report.push(`${operation.map}: shapes baked into the precomputed terrain: ${lines.join("; ")}.`);
}

/** The shapes, with the position of their materials in the list of the scene. */
function shapesInScene(run: PatchRun, { shapes }: BakeVoxelShapesOperation, scene: string): BakedShape[] {
  const table = readMaterialTable(run.source, scene);
  return shapes.map((shape) => {
    const material = table.indexOf(shape.material);
    if (material < 0) {
      throw new Error(`the terrain of scene "${scene}" has no material "${shape.material}". It has: ${table.join(", ")}.`);
    }
    return { shape, material };
  });
}

/**
 * Bakes the shapes into a field of a map. The result is how many cells changed. `name` names the field in the messages.
 */
function bakeField(run: PatchRun, item: BymlHash, folder: string, shapes: readonly BakedShape[], name: string): number {
  const center = vectorOf(item.entries.get("Translate"));
  const size = vectorOf(item.entries.get("Scale"));
  const rotation = vectorOf(item.entries.get("Rotate")) ?? [0, 0, 0];
  if (center === undefined || size === undefined) {
    throw new Error(`${name} has no Translate or Scale.`);
  }
  if (rotation.some((angle) => angle !== 0)) {
    throw new Error(`${name} is turned; only fields that are not can be baked.`);
  }
  const field = run.bakedFields.get(folder) ?? new GroundField(run.source, folder);
  run.bakedFields.set(folder, field);
  return bakeShapes(field, shapes, mapVector(center, (value, axis) => value - size[axis] / 2));
}
