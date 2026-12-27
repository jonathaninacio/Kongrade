/**
 * The decor that is already placed when a level of the game loads, and how much of it is inside an area.
 *
 * Each level has a file with this decor. It is cut into regions, and each region into cells. A cell has a list of
 * places for each model.
 */

import { fieldOf, itemsOf } from "../../formats/byml/bymlEdits.ts";
import { vectorOf } from "../../formats/byml/bymlNumbers.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import type { BymlValue } from "../../formats/byml/bymlTypes.ts";
import { affineOf, applyAffine, invertAffine } from "../../geometry/affine.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { areaBounds, type DecorArea } from "../rain/rainfallAreas.ts";
import type { DecorCount } from "./decorTypes.ts";

/** A level can have hundreds of thousands of plants and stones, so they are kept as lists of numbers. */
export interface PlacedDecor {
  readonly models: readonly string[];
  /** For each plant or stone, the place of its model in `models`. */
  readonly modelOf: Uint16Array;
  /** X, Y and Z of each plant or stone, in metres. */
  readonly positions: Float32Array;
}

export function placedDecorPath(stage: string, scenario: number): string {
  return `ClusteredRendering/StageData/${stage}/${stage}Scenario${String(scenario).padStart(2, "0")}.ProceduralPlacement.byml`;
}

/** The decor of a scenario of a map. Null: the game has none for it. */
export function placedDecorOf(source: GameFileSource, stage: string, scenario: number): PlacedDecor | null {
  const path = placedDecorPath(stage, scenario);
  return source.has(path) ? readPlacedDecor(readByml(source.readFile(path)).root ?? undefined) : null;
}

function readPlacedDecor(root: BymlValue | undefined): PlacedDecor {
  const models = new Map<string, number>();
  const modelOf: number[] = [];
  const positions: number[] = [];
  const cells = itemsOf(fieldOf(root, "ModelClusterRegions")).flatMap((region) => itemsOf(fieldOf(fieldOf(region, "ModelClusterRegion"), "CellList")));
  for (const group of cells.flatMap((cell) => itemsOf(fieldOf(cell, "ModelData")))) {
    const name = fieldOf(group, "ModelName");
    if (typeof name === "string") {
      const model = models.get(name) ?? models.size;
      models.set(name, model);
      for (const posture of itemsOf(fieldOf(group, "Posture"))) {
        const position = vectorOf(posture);
        if (position !== undefined) {
          modelOf.push(model);
          positions.push(...position);
        }
      }
    }
  }
  return { models: [...models.keys()], modelOf: Uint16Array.from(modelOf), positions: Float32Array.from(positions) };
}

/** Counts the decor that is inside an area. */
export function decorInArea({ models, modelOf, positions }: PlacedDecor, area: DecorArea): DecorCount {
  const toArea = invertAffine(affineOf({ position: area.center, rotation: area.rotation, scale: [1, 1, 1] }));
  const isInside = insideTest(area);
  const counts = new Array<number>(models.length).fill(0);
  modelOf.forEach((model, index) => {
    const position: Vector3 = [positions[index * 3] ?? 0, positions[index * 3 + 1] ?? 0, positions[index * 3 + 2] ?? 0];
    if (isInside(applyAffine(toArea, position))) {
      counts[model] = (counts[model] ?? 0) + 1;
    }
  });
  return models
    .map((model, index) => ({ model, count: counts[index] ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count || a.model.localeCompare(b.model));
}

/** Makes the function that says whether a point is in an area. The point is in the frame of the area. */
function insideTest(area: DecorArea): (point: Vector3) => boolean {
  const { low, high } = areaBounds(area);
  const isInWidth =
    area.model === "AreaCylinderBase"
      ? (x: number, z: number): boolean => (x / high[0]) ** 2 + (z / high[2]) ** 2 <= 1
      : (x: number, z: number): boolean => Math.abs(x) <= high[0] && Math.abs(z) <= high[2];
  return ([x, y, z]) => y >= low[1] && y <= high[1] && isInWidth(x, z);
}
