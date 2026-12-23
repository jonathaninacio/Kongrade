/**
 * The decor a level of the game has placed ahead of time (tall grass, flowers, pebbles…), and how much of it is inside
 * an area (a rain's), read from the user's game files (nothing is stored here).
 *
 * Where it comes from (read in the game's files, 2026-12-03 and 2026-12-04):
 * "ClusteredRendering/StageData/<stage>/<stage>Scenario<NN>.ProceduralPlacement.byml": a grid of cells
 * ("ModelClusterRegions[].ModelClusterRegion.CellList"), each with, per model ("ModelData[].ModelName"), its instances
 * ("Posture": X, Y, Z in the map, a quaternion, a scale…). They belong to the game's own pieces of that level (by GUID,
 * "UsersWithOfflinePlacementInfo").
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, isBymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { affineOf, applyAffine, invertAffine } from "./carve.ts";
import type { DecorArea } from "./rainfallAreas.ts";
import type { Vector3 } from "./voxelGrid.ts";

export type { DecorArea } from "./rainfallAreas.ts";

/** The instances of decor of a level: their models, and for each instance its model and its place in the map. */
export interface PlacedDecor {
  readonly models: readonly string[];
  /** The model of each instance (an index in `models`). */
  readonly modelOf: Uint16Array;
  /** X, Y, Z of each instance, in map metres. */
  readonly positions: Float32Array;
}

/** How many instances of each model of decor are in an area, the most first. */
export type DecorCount = readonly { readonly model: string; readonly count: number }[];

function entry(value: BymlValue | null | undefined, key: string): BymlValue | undefined {
  return value !== null && isBymlHash(value) ? value.entries.get(key) : undefined;
}

function items(value: BymlValue | undefined): readonly BymlValue[] {
  return isBymlArray(value) ? value.items : [];
}

function float(value: BymlValue | undefined): number | null {
  if (!isBymlScalar(value) || value.typeCode !== BymlTypeCode.float32) {
    return null;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getFloat32(0, true);
}

/** The game path of a level's decor placed ahead ("RaceLevelStage", 3 → …/RaceLevelStageScenario03.ProceduralPlacement.byml). */
export function placedDecorPath(stage: string, scenario: number): string {
  return `ClusteredRendering/StageData/${stage}/${stage}Scenario${String(scenario).padStart(2, "0")}.ProceduralPlacement.byml`;
}

/** The decor of a level, from its file's root. */
export function readPlacedDecor(root: BymlValue | null): PlacedDecor {
  const models: string[] = [];
  const modelOf: number[] = [];
  const positions: number[] = [];
  for (const region of items(entry(root, "ModelClusterRegions"))) {
    for (const cell of items(entry(entry(region, "ModelClusterRegion"), "CellList"))) {
      for (const data of items(entry(cell, "ModelData"))) {
        const name = entry(data, "ModelName");
        if (typeof name !== "string") {
          continue;
        }
        let index = models.indexOf(name);
        if (index < 0) {
          index = models.push(name) - 1;
        }
        for (const posture of items(entry(data, "Posture"))) {
          const [x, y, z] = [float(entry(posture, "X")), float(entry(posture, "Y")), float(entry(posture, "Z"))];
          if (x !== null && y !== null && z !== null) {
            modelOf.push(index);
            positions.push(x, y, z);
          }
        }
      }
    }
  }
  return { models, modelOf: Uint16Array.from(modelOf), positions: Float32Array.from(positions) };
}

/** The decor of a level and scenario, or null when the game has none for it. */
export function placedDecorOf(source: GameFileSource, stage: string, scenario: number): PlacedDecor | null {
  const path = placedDecorPath(stage, scenario);
  return source.has(path) ? readPlacedDecor(readByml(source.readFile(path)).root) : null;
}

/**
 * The instances inside an area, by model, the most first. A box ("AreaCubeCenter") is centred on its Translate; a
 * cylinder ("AreaCylinderBase") stands on it, an ellipse across, 10 × Scale.Y high (as the painter's drops fall).
 */
export function decorInArea(decor: PlacedDecor, area: DecorArea): DecorCount {
  const toArea = invertAffine(affineOf({ position: area.center, rotation: area.rotation, scale: [1, 1, 1] }));
  const half: Vector3 = [5 * Math.abs(area.scale[0]), 5 * Math.abs(area.scale[1]), 5 * Math.abs(area.scale[2])];
  const counts = new Map<number, number>();
  for (let index = 0; index < decor.modelOf.length; index++) {
    const at = index * 3;
    const [x, y, z] = applyAffine(toArea, [decor.positions[at] ?? 0, decor.positions[at + 1] ?? 0, decor.positions[at + 2] ?? 0]);
    const inside =
      area.model === "AreaCylinderBase"
        ? (x / half[0]) ** 2 + (z / half[2]) ** 2 <= 1 && y >= 0 && y <= 2 * half[1]
        : Math.abs(x) <= half[0] && Math.abs(y) <= half[1] && Math.abs(z) <= half[2];
    if (inside) {
      const model = decor.modelOf[index] ?? 0;
      counts.set(model, (counts.get(model) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([model, count]) => ({ model: decor.models[model] ?? "", count }))
    .sort((a, b) => b.count - a.count || a.model.localeCompare(b.model));
}
