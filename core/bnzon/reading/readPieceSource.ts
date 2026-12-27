/**
 * Reads what a piece made of voxels is made of: shapes, files, a piece of the game, 3D models, or blocks.
 */

import type { JsonObject, JsonValue } from "../../formats/json.ts";
import { requireJsonList, requireJsonObject } from "../../formats/readJson.ts";
import type { RainfallPaint } from "../../voxel/rain/rainfallAreas.ts";
import type { Shape } from "../../voxel/shapes.ts";
import type { AssetSource, DerivedSource, ModelSource, ShapesSource, SolidsSource, VoxelPieceSource } from "../voxelPieceTypes.ts";
import { CELL_SIZE_LIMITS } from "./patchLimits.ts";
import { ifGiven, requireNumber, requirePositive, requirePositiveVector, requireSafePath, requireStageName, requireText, requireVector } from "./readField.ts";
import { readMaterialChanges, requireMaterialSlot } from "./readMaterial.ts";
import { readModelFiles } from "./readModelFile.ts";
import { readRainfalls } from "./readRainfall.ts";
import { readSolids } from "./readSolids.ts";

type ReadSource = (json: JsonValue, where: string, idSeed: string) => VoxelPieceSource;

/** The fields that say what a piece is made of. A piece has exactly one of them. */
const SOURCES: readonly { readonly key: string; readonly read: ReadSource }[] = [
  { key: "shapes", read: readShapes },
  { key: "asset", read: readAsset },
  { key: "derived", read: readDerived },
  { key: "model", read: readModel },
  { key: "solids", read: readSolidsSource },
];

export function readPieceSource(json: JsonObject, where: string, idSeed: string): VoxelPieceSource {
  const given = SOURCES.flatMap(({ key, read }) => {
    const value = json[key];
    return value === undefined ? [] : [{ at: `${where}.${key}`, read, value }];
  });
  const [source, ...others] = given;
  if (source === undefined || others.length > 0) {
    throw new Error(`${where} needs one of ${SOURCES.map(({ key }) => `"${key}"`).join(", ")}.`);
  }
  return source.read(source.value, source.at, idSeed);
}

/** A list with at least one shape. `readMaterial` reads the material of a shape. */
export function readShapeList(json: JsonValue | undefined, where: string, readMaterial: typeof requireMaterialSlot): Shape[] {
  const shapes = requireJsonList(json, where, "a list with at least one shape");
  if (shapes.length === 0) {
    throw new Error(`${where} must be a list with at least one shape.`);
  }
  return shapes.map((shape, index) => readShape(shape, `${where}[${index}]`, readMaterial));
}

function readShape(json: JsonValue, where: string, readMaterial: typeof requireMaterialSlot): Shape {
  const shape = requireJsonObject(json, where, "an object");
  const material = readMaterial(shape, "material", where);
  const kind = requireText(shape, "shape", where);
  switch (kind) {
    case "box":
      return readBox(shape, where, material);
    case "cylinder":
      return readCylinder(shape, where, material);
    default:
      throw new Error(`${where}.shape "${kind}" is unknown. Known shapes: box, cylinder.`);
  }
}

function readBox(box: JsonObject, where: string, material: string): Shape {
  const minimum = requireVector(box, "minimum", where);
  const maximum = requireVector(box, "maximum", where);
  if (minimum.some((value, axis) => value >= (maximum[axis] ?? value))) {
    throw new Error(`${where}: each coordinate of "minimum" must be smaller than the one of "maximum".`);
  }
  return { shape: "box", minimum, maximum, material };
}

function readCylinder(cylinder: JsonObject, where: string, material: string): Shape {
  const radius = requirePositive(cylinder, "radius", where);
  const innerRadius = ifGiven(cylinder, "innerRadius", () => requireNumber(cylinder, "innerRadius", where)) ?? 0;
  if (innerRadius < 0 || innerRadius >= radius) {
    throw new Error(`${where}.innerRadius must be from 0 (a solid cylinder) to less than the radius.`);
  }
  return {
    shape: "cylinder",
    centerX: requireNumber(cylinder, "centerX", where),
    centerZ: requireNumber(cylinder, "centerZ", where),
    baseY: requireNumber(cylinder, "baseY", where),
    height: requirePositive(cylinder, "height", where),
    radius,
    innerRadius,
    material,
  };
}

function readShapes(json: JsonValue, where: string): ShapesSource {
  return { kind: "shapes", shapes: readShapeList(json, where, requireMaterialSlot) };
}

function readAsset(json: JsonValue, where: string): AssetSource {
  const asset = requireJsonObject(json, where, 'an object { "geometry": ..., "voxelData": ... }');
  return { kind: "asset", geometry: requireSafePath(asset, "geometry", where), voxelData: requireSafePath(asset, "voxelData", where) };
}

function readDerived(json: JsonValue, where: string, idSeed: string): DerivedSource {
  const derived = requireJsonObject(json, where, 'an object { "piece", "rotation", "scale", "rainfalls" } (and "cellSize", "materials")');
  return {
    kind: "derived",
    piece: requireStageName(derived, "piece", where),
    ...readPlacement(derived, where),
    cellSize: ifGiven(derived, "cellSize", () => requireCellSize(derived, where)) ?? null,
    materials: readMaterialChanges(
      requireJsonObject(derived["materials"] ?? {}, `${where}.materials`, "an object (material slot → material slot)"),
      `${where}.materials`,
    ),
    rainfalls: readRainfalls(requireJsonList(derived["rainfalls"], `${where}.rainfalls`, "a list (it can be empty)"), `${where}.rainfalls`, idSeed),
  };
}

function readModel(json: JsonValue, where: string, idSeed: string): ModelSource {
  const model = requireJsonObject(json, where, 'an object { "elements", "rotation", "scale", "cellSize", "rainfalls" }');
  return {
    kind: "model",
    elements: readModelFiles(model["elements"], `${where}.elements`),
    ...readPlacement(model, where),
    cellSize: requireCellSize(model, where),
    rainfalls: readOptionalRainfalls(model, where, idSeed),
  };
}

function readSolidsSource(json: JsonValue, where: string, idSeed: string): SolidsSource {
  const source = requireJsonObject(json, where, 'an object { "solids", "rotation", "scale", "cellSize", "rainfalls" }');
  return {
    kind: "solids",
    solids: readSolids(source["solids"], `${where}.solids`),
    ...readPlacement(source, where),
    cellSize: requireCellSize(source, where),
    rainfalls: readOptionalRainfalls(source, where, idSeed),
  };
}

function readPlacement(json: JsonObject, where: string): Pick<ModelSource, "rotation" | "scale"> {
  return { rotation: requireVector(json, "rotation", where), scale: requirePositiveVector(json, "scale", where) };
}

function readOptionalRainfalls(json: JsonObject, where: string, idSeed: string): RainfallPaint[] {
  return readRainfalls(requireJsonList(json["rainfalls"] ?? [], `${where}.rainfalls`, "a list (it can be empty)"), `${where}.rainfalls`, idSeed);
}

function requireCellSize(json: JsonObject, where: string): number {
  const [smallest, largest] = CELL_SIZE_LIMITS;
  const cellSize = requireNumber(json, "cellSize", where);
  if (cellSize < smallest || cellSize > largest) {
    throw new Error(`${where}.cellSize must be between ${smallest} and ${largest} metres.`);
  }
  return cellSize;
}
