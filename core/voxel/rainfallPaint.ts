/**
 * Shape rains ("VoxelObjectProcedureRainfall2", mode 3) painted on a game piece at install, as the game paints them on
 * its precomputed terrain: a piece created on the fly is never painted by the game,
 * so the patcher makes a derived piece whose voxel data already holds the paint.
 *
 * How a rain paints (calibrated on the rhinodrome's island 8184ff94 and its rain 54997366, precomputed; the game's own
 * algorithm is not known):
 *   - the rain's area is a box centred on its Translate, 10 × Scale on each axis (model AreaCubeCenter; or an upright
 *     cylinder standing on it, AreaCylinderBase, which rains less towards its edge), turned by its
 *     Rotate; drops fall straight down from the top of the box, every `interval` metres across it (each drop moved by up
 *     to half an interval, from a random series fixed by the seed), over the box's height;
 *   - a drop hits the first surface of the piece below it; there, the cells of the `target` material within a flat
 *     ellipsoid become the rain's `material`: `shapeWidth` across, `shapeHeight` along the surface's normal
 *     ("IsUseHitNormal"), each size moved by up to half its random range. Measured in the game's result: the tops are
 *     painted, and slopes up to about 75° (the rain's `EditThresholdDegree`, 30, is not the limit: not used here); the
 *     undersides are not (no drop reaches them); the paint goes about 1 to 2 m deep;
 *   - the piece keeps its grid; the painted part of the target material moves to the material's own grid (a piece
 *     holds one grid per material slot), the rest stays.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";
import { cellsFromSignedDistance, decodeVgeob, EMPTY_CELL, FULL_CELL, type VoxelCells } from "../formats/vgeob.ts";
import { murmur3Text } from "../identity/murmur3.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { affineOf, applyAffine, invertAffine, type Affine, type Placement } from "./carve.ts";
import type { ShapedPiece } from "./shapes.ts";
import { cellCountOf, checkGridSize, gameOrigin, makeGridAround, samplePosition, type Vector3, type VoxelGrid } from "./voxelGrid.ts";

import { ANY_MATERIAL, RAINFALL_AREA_MODELS, type RainfallAreaModel, type RainfallPaint, rainGrowthCells } from "./rainfallAreas.ts";

export { RAINFALL_AREA_MODELS, type RainfallAreaModel, type RainfallPaint };


/** The signed distance (map metres) from a point to a flat ellipsoid turned to `normal`, centred at `center`. */
function ellipsoidDistance(point: Vector3, center: Vector3, normal: Vector3, across: number, along: number): number {
  const dx = point[0] - center[0];
  const dy = point[1] - center[1];
  const dz = point[2] - center[2];
  const normalPart = dx * normal[0] + dy * normal[1] + dz * normal[2];
  const sidePart = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - normalPart * normalPart));
  const q = Math.hypot(normalPart / along, sidePart / across);
  return (q - 1) * Math.min(along, across);
}

/** The cells' value of a material, in metres (negative inside), from its grid. */
function metresOf(value: number, cellSize: number): number {
  return value === FULL_CELL ? -cellSize : value === EMPTY_CELL ? cellSize : (value / 127) * cellSize;
}

/** The same, to be written again: full and empty cells stay full and empty (one cell would make them explicit). */
function storedMetresOf(value: number, cellSize: number): number {
  return value === FULL_CELL ? -2 * cellSize : value === EMPTY_CELL ? 2 * cellSize : (value / 127) * cellSize;
}

function vector(value: BymlValue | undefined, typeCode: number, where: string): Vector3 {
  if (!isBymlHash(value)) {
    throw new Error(`${where} is not an object { X, Y, Z }.`);
  }
  const read = (axis: string): number => {
    const item = value.entries.get(axis);
    if (item === undefined || typeof item === "string" || item.kind !== "scalar" || item.typeCode !== typeCode) {
      throw new Error(`${where}.${axis} is missing or has the wrong type.`);
    }
    const view = new DataView(item.bytes.buffer, item.bytes.byteOffset, 4);
    return typeCode === BymlTypeCode.float32 ? view.getFloat32(0, true) : view.getInt32(0, true);
  };
  return [read("X"), read("Y"), read("Z")];
}

/**
 * A game piece's voxels, read from the player's game: its grid (its box as the game wrote it, its samples placed from the
 * box's centre: core/voxel/voxelGrid.ts) and one grid of cells per material slot.
 */
export function readGamePieceVoxels(source: GameFileSource, piece: string): ShapedPiece {
  const geometryPath = `Voxel/Geometry/${piece}.alsarc.zs`;
  const voxelPath = `ObjectData/Voxel/${piece}.alsarc.zs`;
  if (!source.has(geometryPath) || !source.has(voxelPath)) {
    throw new Error(`the game has no voxel piece "${piece}".`);
  }
  const descriptionData = readSarc(source.readFile(geometryPath)).files.get(`${piece}.al__gen__VoxelGeometry.bgyml`);
  const description = descriptionData === undefined ? undefined : (readByml(descriptionData).root ?? undefined);
  if (!isBymlHash(description)) {
    throw new Error(`the piece "${piece}" has no geometry description.`);
  }
  const cellSizeValue = description.entries.get("CellSize");
  if (cellSizeValue === undefined || typeof cellSizeValue === "string" || cellSizeValue.kind !== "scalar") {
    throw new Error(`the piece "${piece}" has no CellSize.`);
  }
  const cellSize = new DataView(cellSizeValue.bytes.buffer, cellSizeValue.bytes.byteOffset, 4).getFloat32(0, true);
  const aabbMin = vector(description.entries.get("AABBMin"), BymlTypeCode.float32, `${piece} AABBMin`);
  const aabbMax = vector(description.entries.get("AABBMax"), BymlTypeCode.float32, `${piece} AABBMax`);
  const size = vector(description.entries.get("GridNum"), BymlTypeCode.int32, `${piece} GridNum`);
  const grid: VoxelGrid = { cellSize, aabbMin, aabbMax, size, origin: gameOrigin(aabbMin, aabbMax, size, cellSize) };
  const materials = description.entries.get("MaterialList");
  const voxelFiles = readSarc(source.readFile(voxelPath)).files;
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const item of isBymlArray(materials) ? materials.items : []) {
    const name = isBymlHash(item) ? item.entries.get("Name") : undefined;
    if (typeof name !== "string") {
      continue;
    }
    const data = voxelFiles.get(`${name}.vgeob`);
    if (data === undefined) {
      throw new Error(`the piece "${piece}" lists the material ${name}, but has no ${name}.vgeob.`);
    }
    cellsByMaterial.set(name, decodeVgeob(data, cellCountOf(grid)));
  }
  if (cellsByMaterial.size === 0) {
    throw new Error(`the piece "${piece}" has no material.`);
  }
  return { grid, cellsByMaterial };
}

/**
 * The same piece with some of its material slots changed (`materials`: slot → slot; a slot absent keeps its material).
 * Two slots that become the same one are joined: inside where either is.
 */
export function withPieceMaterials(piece: ShapedPiece, materials: Readonly<Record<string, string>>): ShapedPiece {
  const groups = new Map<string, VoxelCells[]>();
  for (const [slot, cells] of piece.cellsByMaterial) {
    const into = materials[slot] ?? slot;
    groups.set(into, [...(groups.get(into) ?? []), cells]);
  }
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const [slot, all] of groups) {
    const [first] = all;
    if (all.length === 1 && first !== undefined) {
      cellsByMaterial.set(slot, first);
      continue;
    }
    const joined = new Float64Array(first?.length ?? 0).fill(Number.POSITIVE_INFINITY);
    for (const cells of all) {
      for (let index = 0; index < joined.length; index++) {
        joined[index] = Math.min(joined[index] ?? Number.POSITIVE_INFINITY, storedMetresOf(cells[index] ?? EMPTY_CELL, piece.grid.cellSize));
      }
    }
    cellsByMaterial.set(slot, cellsFromSignedDistance(joined, piece.grid.cellSize));
  }
  return { grid: piece.grid, cellsByMaterial };
}

/**
 * The same piece on a grid of another cell size (a coarser grid makes a much lighter piece). Each new sample
 * is inside where the nearest old sample is; its distance to the surface is the smallest "distance to an old sample
 * near the surface + that sample's own distance" (an estimate, exact enough within a cell); farther than a new cell
 * from any surface, it is full or empty.
 */
export function resamplePiece(piece: ShapedPiece, cellSize: number): ShapedPiece {
  const old = piece.grid;
  if (cellSize === old.cellSize) {
    return piece;
  }
  const grid = makeGridAround(old.aabbMin, old.aabbMax, cellSize);
  checkGridSize(grid, piece.cellsByMaterial.size);
  const count = cellCountOf(grid);
  const [newX, newY, newZ] = grid.size;
  const [oldX, oldY, oldZ] = old.size;
  const reach = cellSize + old.cellSize;
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const [material, cells] of piece.cellsByMaterial) {
    const distance = new Float64Array(count).fill(2 * cellSize);
    // The distance: spread from each old sample near the surface to the new samples around it.
    for (let z = 0; z < oldZ; z++) {
      for (let y = 0; y < oldY; y++) {
        for (let x = 0; x < oldX; x++) {
          const value = cells[x + oldX * (y + oldY * z)] ?? EMPTY_CELL;
          if (value === FULL_CELL || value === EMPTY_CELL) {
            continue;
          }
          const own = Math.abs(value / 127) * old.cellSize;
          const point = samplePosition(old, x, y, z);
          const first = point.map((v, axis) => Math.max(0, Math.ceil((v - reach - grid.origin[axis as 0 | 1 | 2]) / cellSize)));
          const last = point.map((v, axis) =>
            Math.min(grid.size[axis as 0 | 1 | 2] - 1, Math.floor((v + reach - grid.origin[axis as 0 | 1 | 2]) / cellSize)),
          );
          for (let k = first[2]!; k <= last[2]!; k++) {
            for (let j = first[1]!; j <= last[1]!; j++) {
              for (let i = first[0]!; i <= last[0]!; i++) {
                const sample = samplePosition(grid, i, j, k);
                const candidate = Math.hypot(sample[0] - point[0], sample[1] - point[1], sample[2] - point[2]) + own;
                const index = i + newX * (j + newY * k);
                if (candidate < (distance[index] ?? Infinity)) {
                  distance[index] = candidate;
                }
              }
            }
          }
        }
      }
    }
    // The side: the nearest old sample's.
    for (let k = 0; k < newZ; k++) {
      for (let j = 0; j < newY; j++) {
        for (let i = 0; i < newX; i++) {
          const sample = samplePosition(grid, i, j, k);
          const nearest = sample.map((v, axis) => Math.round((v - old.origin[axis as 0 | 1 | 2]) / old.cellSize));
          const [x, y, z] = nearest as [number, number, number];
          const inGrid = x >= 0 && y >= 0 && z >= 0 && x < oldX && y < oldY && z < oldZ;
          const value = inGrid ? (cells[x + oldX * (y + oldY * z)] ?? EMPTY_CELL) : EMPTY_CELL;
          if (value === FULL_CELL || (value !== EMPTY_CELL && value < 0)) {
            const index = i + newX * (j + newY * k);
            distance[index] = -(distance[index] ?? 0);
          }
        }
      }
    }
    cellsByMaterial.set(material, cellsFromSignedDistance(distance, cellSize));
  }
  return { grid, cellsByMaterial };
}

/** A small random series (mulberry32), started from a text. */
function randomSeries(seed: string): () => number {
  let state = murmur3Text(seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Samples a material's grid at a point of the piece's frame, in metres (trilinear; outside the grid: outside). */
function sampleMetres(grid: VoxelGrid, cells: VoxelCells, point: Vector3): number {
  const [sizeX, sizeY, sizeZ] = grid.size;
  const fx = (point[0] - grid.origin[0]) / grid.cellSize;
  const fy = (point[1] - grid.origin[1]) / grid.cellSize;
  const fz = (point[2] - grid.origin[2]) / grid.cellSize;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const z0 = Math.floor(fz);
  if (x0 < 0 || y0 < 0 || z0 < 0 || x0 + 1 >= sizeX || y0 + 1 >= sizeY || z0 + 1 >= sizeZ) {
    return grid.cellSize;
  }
  const tx = fx - x0;
  const ty = fy - y0;
  const tz = fz - z0;
  let sum = 0;
  for (let dz = 0; dz < 2; dz++) {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const weight = (dx === 1 ? tx : 1 - tx) * (dy === 1 ? ty : 1 - ty) * (dz === 1 ? tz : 1 - tz);
        const value = cells[x0 + dx + sizeX * (y0 + dy + sizeY * (z0 + dz))] ?? EMPTY_CELL;
        sum += weight * metresOf(value, grid.cellSize);
      }
    }
  }
  return sum;
}

/** Where a drop meets the piece, and the surface's outward normal there (map frame), or null. */
interface Hit {
  readonly point: Vector3;
  readonly normal: Vector3;
}

const STEP = 0.25;

/** A box of the map, along its axes. */
interface MapBox {
  readonly low: Vector3;
  readonly high: Vector3;
}

/** The box of the map that holds all the samples of a piece: a drop outside it meets nothing (`sampleMetres`). */
function sampledBoxOf(grid: VoxelGrid, toMap: Affine): MapBox {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const margin = 0.01; // more than what the calculations round
  for (const corner of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const point = applyAffine(toMap, [
      grid.origin[0] + (corner & 1 ? grid.size[0] * grid.cellSize : 0),
      grid.origin[1] + (corner & 2 ? grid.size[1] * grid.cellSize : 0),
      grid.origin[2] + (corner & 4 ? grid.size[2] * grid.cellSize : 0),
    ]);
    for (const axis of [0, 1, 2] as const) {
      low[axis] = Math.min(low[axis], point[axis] - margin);
      high[axis] = Math.max(high[axis], point[axis] + margin);
    }
  }
  return { low, high };
}

/**
 * The first surface of the piece (all its materials) below `from`, within `length` metres, in the map's frame.
 *
 * `box` (`sampledBoxOf`): the empty air around the piece is skipped, as most drops of a wide rain fall beside a small
 * piece (a 6 m bow under a 290 m rain: 60 900 drops, 50 on it). The drop falls by the same steps, from the same place,
 * so it meets the same surface at the same point. Null: every step of every drop, as before 2026-12-22.
 */
function castDown(piece: ShapedPiece, toPiece: Affine, from: Vector3, length: number, box: MapBox | null): Hit | null {
  let start = 0;
  let end = length;
  if (box !== null) {
    const { low, high } = box;
    if (from[0] < low[0] || from[0] > high[0] || from[2] < low[2] || from[2] > high[2] || from[1] < low[1]) {
      return null;
    }
    // The last step above the box, and the first one below it: a surface is found between two steps.
    start = Math.max(0, Math.floor((from[1] - high[1]) / STEP) - 1) * STEP;
    end = Math.min(length, from[1] - low[1] + STEP);
  }
  const grids = [...piece.cellsByMaterial.values()];
  const inside = (point: Vector3): number => {
    const local = applyAffine(toPiece, point);
    let best = Number.POSITIVE_INFINITY;
    for (const cells of grids) {
      best = Math.min(best, sampleMetres(piece.grid, cells, local));
    }
    return best;
  };
  let previous = inside([from[0], from[1] - start, from[2]]);
  if (previous < 0) {
    return null;
  }
  for (let travelled = start + STEP; travelled <= end; travelled += STEP) {
    const point: Vector3 = [from[0], from[1] - travelled, from[2]];
    const value = inside(point);
    if (value < 0) {
      // Between the last point outside and this one: the straight line of the values.
      const t = previous / (previous - value);
      const hit: Vector3 = [from[0], from[1] - travelled + STEP * (1 - t), from[2]];
      const e = 0.25;
      const gradient = [0, 1, 2].map((axis) => {
        const ahead: Vector3 = [hit[0] + (axis === 0 ? e : 0), hit[1] + (axis === 1 ? e : 0), hit[2] + (axis === 2 ? e : 0)];
        const behind: Vector3 = [hit[0] - (axis === 0 ? e : 0), hit[1] - (axis === 1 ? e : 0), hit[2] - (axis === 2 ? e : 0)];
        return inside(ahead) - inside(behind);
      });
      const norm = Math.hypot(...gradient);
      const normal: Vector3 = norm > 0 ? [gradient[0]! / norm, gradient[1]! / norm, gradient[2]! / norm] : [0, 1, 0];
      return { point: hit, normal };
    }
    previous = value;
  }
  return null;
}

/**
 * The steepest surface a rain paints, in degrees from the horizontal ground (0: flat, 90: a wall). The
 * game's grass stops where the sides turn vertical; measured against the game's island (its visible cells), with no
 * limit 11 % of our grass is where the game has none (it runs down the sides), at 90° 9 %, at 80° 7 % with 93 % of the
 * game's grass found; steeper limits change almost nothing more. Seen in
 * game, 80° cut the grass at the cliffs' edges in jagged steps with stone showing in them ; 90° looks right: only overhangs stay stone.
 */
export const MAXIMUM_SLOPE = 90;

/**
 * Whether a cell of the material lies at a surface steeper than `maximumSlope` (in the map: the piece's placement
 * turns and stretches its surfaces). A cell near the surface takes its own slope; a full cell within two cells of the
 * surface takes the slope of the nearest one (or the paint would be less than a cell under a steep side, and show
 * through it); deeper cells are never steep.
 */
function steepCells(grid: VoxelGrid, cells: VoxelCells, toPiece: Affine, maximumSlope: number): (index: number) => boolean {
  const [sizeX, sizeY, sizeZ] = grid.size;
  const m = (index: number): number => toPiece[index] ?? 0;
  const value = (x: number, y: number, z: number): number =>
    x < 0 || y < 0 || z < 0 || x >= sizeX || y >= sizeY || z >= sizeZ
      ? grid.cellSize
      : metresOf(cells[x + sizeX * (y + sizeY * z)] ?? EMPTY_CELL, grid.cellSize);
  const limit = Math.cos((Math.min(180, Math.max(0, maximumSlope)) * Math.PI) / 180);
  const memo = new Map<number, boolean>();
  /** For a cell near the surface: its surface's normal in the map, tested against the limit. */
  const ownSteep = (x: number, y: number, z: number): boolean => {
    const g0 = value(x + 1, y, z) - value(x - 1, y, z);
    const g1 = value(x, y + 1, z) - value(x, y - 1, z);
    const g2 = value(x, y, z + 1) - value(x, y, z - 1);
    // A normal goes to the map with the transpose of the inverse placement.
    const nx = m(0) * g0 + m(4) * g1 + m(8) * g2;
    const ny = m(1) * g0 + m(5) * g1 + m(9) * g2;
    const nz = m(2) * g0 + m(6) * g1 + m(10) * g2;
    const length = Math.hypot(nx, ny, nz);
    // The normal's height over its length: 1 on flat ground, 0 on a wall, −1 under an overhang.
    return length > 0 && ny / length < limit - 1e-9;
  };
  const isNear = (cell: number): boolean => cell !== FULL_CELL && cell !== EMPTY_CELL;
  return (index) => {
    const known = memo.get(index);
    if (known !== undefined) {
      return known;
    }
    const x = index % sizeX;
    const y = Math.floor(index / sizeX) % sizeY;
    const z = Math.floor(index / (sizeX * sizeY));
    let steep = false;
    if (isNear(cells[index] ?? EMPTY_CELL)) {
      steep = ownSteep(x, y, z);
    } else {
      let best = Number.POSITIVE_INFINITY;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const [nx, ny, nz] = [x + dx, y + dy, z + dz];
            if (nx < 0 || ny < 0 || nz < 0 || nx >= sizeX || ny >= sizeY || nz >= sizeZ) {
              continue;
            }
            const distance = dx * dx + dy * dy + dz * dz;
            if (distance < best && isNear(cells[nx + sizeX * (ny + sizeY * nz)] ?? EMPTY_CELL)) {
              best = distance;
              steep = ownSteep(nx, ny, nz);
            }
          }
        }
      }
    }
    memo.set(index, steep);
    return steep;
  };
}

/** The thickness, in cells, of the skin under a piece's surface that only the surface's material may hold. */
export const SURFACE_SKIN_CELLS = 3;

/**
 * Gives each place of the surface one material down to `SURFACE_SKIN_CELLS` cells under it. The game draws a piece's
 * surface with the materials it finds within a cell or two under it: a thin coat of paint over another material shows
 * that material through it (seen in game: stone 0.6 cell under grass, bald patches; grass under soil, the soil
 * invisible; soil on stone, stained with grass where grass was within a cell under it). So, in the skin, the
 * material of the nearest place of the surface (the one most inside there) takes the whole solid, and the others move
 * under the skin.
 */
function separateSurfaceMaterials(grid: VoxelGrid, cellsByMaterial: Map<string, VoxelCells>): Map<string, VoxelCells> {
  const materials = [...cellsByMaterial.keys()];
  if (materials.length < 2) {
    return cellsByMaterial;
  }
  const count = cellCountOf(grid);
  const [sizeX, sizeY, sizeZ] = grid.size;
  const cell = grid.cellSize;
  const skin = SURFACE_SKIN_CELLS * cell;
  const values = materials.map((material) => {
    const cells = cellsByMaterial.get(material) ?? new Int16Array(count).fill(EMPTY_CELL);
    return Float64Array.from(cells, (value) => storedMetresOf(value, cell));
  });
  // Inside: some material holds the place. The surface: the places inside next to a place outside (the minimum of the
  // materials' distances is no depth: where two materials meet inside, both are near their own surface). At each place
  // of the surface, the material most inside there.
  const inside = new Uint8Array(count);
  for (let index = 0; index < count; index++) {
    inside[index] = values.some((field) => (field[index] ?? Number.POSITIVE_INFINITY) <= 0) ? 1 : 0;
  }
  const surfaceOwner = new Int8Array(count).fill(-1);
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const index = x + sizeX * (y + sizeY * z);
        if (inside[index] !== 1) {
          continue;
        }
        const touchesOutside = [
          [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
        ].some(([dx, dy, dz]) => {
          const [nx, ny, nz] = [x + (dx ?? 0), y + (dy ?? 0), z + (dz ?? 0)];
          return nx < 0 || ny < 0 || nz < 0 || nx >= sizeX || ny >= sizeY || nz >= sizeZ || inside[nx + sizeX * (ny + sizeY * nz)] !== 1;
        });
        if (!touchesOutside) {
          continue;
        }
        let best = Number.POSITIVE_INFINITY;
        values.forEach((field, material) => {
          const value = field[index] ?? Number.POSITIVE_INFINITY;
          if (value < best) {
            best = value;
            surfaceOwner[index] = material;
          }
        });
      }
    }
  }
  const reach = SURFACE_SKIN_CELLS;
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const index = x + sizeX * (y + sizeY * z);
        if (inside[index] !== 1) {
          continue;
        }
        // The nearest place of the surface, and its material.
        let owner = -1;
        let nearest = Number.POSITIVE_INFINITY;
        for (let dz = -reach; dz <= reach; dz++) {
          for (let dy = -reach; dy <= reach; dy++) {
            for (let dx = -reach; dx <= reach; dx++) {
              const [nx, ny, nz] = [x + dx, y + dy, z + dz];
              if (nx < 0 || ny < 0 || nz < 0 || nx >= sizeX || ny >= sizeY || nz >= sizeZ) {
                continue;
              }
              const other = nx + sizeX * (ny + sizeY * nz);
              const distance = dx * dx + dy * dy + dz * dz;
              if ((surfaceOwner[other] ?? -1) >= 0 && distance < nearest) {
                nearest = distance;
                owner = surfaceOwner[other] ?? -1;
              }
            }
          }
        }
        const depth = Math.sqrt(nearest) * cell;
        if (owner < 0 || depth >= skin) {
          continue;
        }
        values.forEach((field, material) => {
          if (material === owner) {
            field[index] = Math.min(field[index] ?? Number.POSITIVE_INFINITY, -depth);
          } else {
            // Its surface moves to the bottom of the skin.
            field[index] = Math.max(field[index] ?? Number.POSITIVE_INFINITY, skin - depth);
          }
        });
      }
    }
  }
  return new Map(materials.map((material, at) => [material, cellsFromSignedDistance(values[at] ?? new Float64Array(count), cell)]));
}

/** The step (map metres) of the wear map of a digging rain, and how far its wear is smoothed. */
const WEAR_STEP = 0.25;
const WEAR_SMOOTHING = 1;

/** A box blur over `radius` steps along each axis of a `sizeX` × `sizeZ` map, twice (close to a bell). */
function smoothMap(map: Float64Array, sizeX: number, sizeZ: number, radius: number): Float64Array {
  let result = map;
  for (let pass = 0; pass < 2; pass++) {
    for (const [stride, length, lines, lineStride] of [[1, sizeX, sizeZ, sizeX], [sizeX, sizeZ, sizeX, 1]] as const) {
      const next = new Float64Array(result.length);
      for (let line = 0; line < lines; line++) {
        for (let at = 0; at < length; at++) {
          let sum = 0;
          for (let k = -radius; k <= radius; k++) {
            const q = Math.min(length - 1, Math.max(0, at + k));
            sum += result[line * lineStride + q * stride] ?? 0;
          }
          next[line * lineStride + at * stride] = sum / (2 * radius + 1);
        }
      }
      result = next;
    }
  }
  return result;
}

/**
 * A digging rain's trough, as running water would leave it rather than one pit per drop. In game, one pit per drop
 * looked "machine-gunned"; the drops' wears added up, then the same times a bowl, still pitted where
 * drops bunched or missed. The game's trough under fac77384 is a bowl: 0.74 m deep at the centre, shallower towards
 * the edge of the area's ellipse (0.62 m 3 m across, 0.16 m 6 m along), no pit; as if the rain began at the centre and
 * the later drops ran into its hollow. So the depth no longer follows the drops' places:
 * `digDepth` × `bowl` (1 at the area's centre, 0 past its edge) × where the rain's target is the top (smoothed), the
 * whole smoothed over `WEAR_SMOOTHING` m. The drops (`wear`: map X, Z, half width, half height) give the map's extent
 * and the lining's thickness. The top of the piece, found straight down from above, goes down by that depth; the new
 * ground, to the drops' half height under it, is the lining.
 */
function erodeTop(
  current: ShapedPiece,
  toMap: Affine,
  toPiece: Affine,
  wear: readonly (readonly [number, number, number, number])[],
  digDepth: number,
  bowl: (x: number, z: number) => number,
  targetCells: VoxelCells,
  box: MapBox | null,
): { carve: Float32Array; lining: Float32Array } {
  const { grid } = current;
  const count = cellCountOf(grid);
  const carve = new Float32Array(count).fill(Number.POSITIVE_INFINITY);
  const lining = new Float32Array(count).fill(Number.POSITIVE_INFINITY);
  if (wear.length === 0) {
    return { carve, lining };
  }
  // The wear map, over the drops' reach and the smoothing.
  const margin = Math.max(...wear.map((drop) => drop[2])) + 2 * WEAR_SMOOTHING + WEAR_STEP;
  const minX = Math.min(...wear.map((drop) => drop[0])) - margin;
  const minZ = Math.min(...wear.map((drop) => drop[1])) - margin;
  const sizeX = Math.ceil((Math.max(...wear.map((drop) => drop[0])) + margin - minX) / WEAR_STEP) + 1;
  const sizeZ = Math.ceil((Math.max(...wear.map((drop) => drop[1])) + margin - minZ) / WEAR_STEP) + 1;
  // The top under each point of the map (straight down) inside the bowl, and whether it is the target's surface.
  const tops = new Float64Array(sizeX * sizeZ).fill(Number.NaN);
  const onTarget = new Float64Array(sizeX * sizeZ);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => applyAffine(toMap, [
    corner & 1 ? grid.aabbMax[0] : grid.aabbMin[0],
    corner & 2 ? grid.aabbMax[1] : grid.aabbMin[1],
    corner & 4 ? grid.aabbMax[2] : grid.aabbMin[2],
  ]));
  const highest = Math.max(...corners.map((point) => point[1])) + 1;
  const lowest = Math.min(...corners.map((point) => point[1])) - 1;
  for (let z = 0; z < sizeZ; z++) {
    for (let x = 0; x < sizeX; x++) {
      if (bowl(minX + x * WEAR_STEP, minZ + z * WEAR_STEP) <= 0) {
        continue;
      }
      const hit = castDown(current, toPiece, [minX + x * WEAR_STEP, highest, minZ + z * WEAR_STEP], highest - lowest, box);
      if (hit !== null) {
        tops[x + sizeX * z] = hit.point[1];
        onTarget[x + sizeX * z] = sampleMetres(grid, targetCells, applyAffine(toPiece, hit.point)) <= grid.cellSize * 0.5 ? 1 : 0;
      }
    }
  }
  // How deep: `digDepth` × the bowl × where the target is on top (smoothed, so that its edge slopes), smoothed again.
  const radius = Math.max(1, Math.round(WEAR_SMOOTHING / WEAR_STEP / 2));
  const mask = smoothMap(onTarget, sizeX, sizeZ, radius);
  const deep = new Float64Array(sizeX * sizeZ);
  for (let z = 0; z < sizeZ; z++) {
    for (let x = 0; x < sizeX; x++) {
      const at = x + sizeX * z;
      deep[at] = digDepth * (mask[at] ?? 0) * bowl(minX + x * WEAR_STEP, minZ + z * WEAR_STEP);
    }
  }
  const depth = smoothMap(deep, sizeX, sizeZ, radius);
  const along = Math.max(...wear.map((drop) => drop[3]));
  for (let index = 0; index < count; index++) {
    const x0 = index % grid.size[0];
    const y0 = Math.floor(index / grid.size[0]) % grid.size[1];
    const z0 = Math.floor(index / (grid.size[0] * grid.size[1]));
    const point = applyAffine(toMap, samplePosition(grid, x0, y0, z0));
    const x = Math.round((point[0] - minX) / WEAR_STEP);
    const z = Math.round((point[2] - minZ) / WEAR_STEP);
    if (x < 0 || z < 0 || x >= sizeX || z >= sizeZ) {
      continue;
    }
    const top = tops[x + sizeX * z] ?? Number.NaN;
    const worn = depth[x + sizeX * z] ?? 0;
    if (Number.isNaN(top) || worn < 0.01 || point[1] > top + 1 || point[1] < top - worn - 2 * along) {
      continue;
    }
    const ground = top - worn;
    carve[index] = ground - point[1];
    // The lining: down to `along` under the new ground (above it, `digAndLine` keeps nothing: it is carved away).
    lining[index] = ground - point[1] - along;
  }
  return { carve, lining };
}

/**
 * A digging rain's edit: every material loses the hollows (`carve`, map metres), then the lining (`paint`) of what is
 * left becomes `material`, whatever material it was.
 */
function digAndLine(
  grid: VoxelGrid,
  cellsByMaterial: ReadonlyMap<string, VoxelCells>,
  carve: Float32Array,
  paint: Float32Array,
  material: string,
  smallestScale: number,
): Map<string, VoxelCells> {
  const count = cellCountOf(grid);
  const cell = grid.cellSize;
  const toPiece = (value: number | undefined) => Math.max(-1e3, Math.min(1e3, (value ?? Number.POSITIVE_INFINITY) / smallestScale));
  const names = [...new Set([...cellsByMaterial.keys(), material])];
  const fields = names.map((name) => {
    const cells = cellsByMaterial.get(name);
    const field = new Float64Array(count);
    for (let index = 0; index < count; index++) {
      field[index] = Math.max(storedMetresOf(cells?.[index] ?? EMPTY_CELL, cell), -toPiece(carve[index]));
    }
    return field;
  });
  const own = names.indexOf(material);
  for (let index = 0; index < count; index++) {
    const lining = toPiece(paint[index]);
    if (lining >= 2 * cell) {
      continue;
    }
    let solid = Number.POSITIVE_INFINITY;
    for (const field of fields) {
      solid = Math.min(solid, field[index] ?? Number.POSITIVE_INFINITY);
    }
    fields.forEach((field, at) => {
      field[index] = at === own
        ? Math.min(field[index] ?? Number.POSITIVE_INFINITY, Math.max(solid, lining))
        : Math.max(field[index] ?? Number.POSITIVE_INFINITY, -lining);
    });
  }
  return new Map(names.map((name, at) => [name, cellsFromSignedDistance(fields[at] ?? new Float64Array(count), cell)]));
}

/** What `paintRainfalls` did, for the report. */
export interface PaintReport {
  readonly drops: number;
  readonly hits: number;
}

/**
 * Paints the rains on a piece placed at `placement` (its map entry's Translate, Rotate, Scale); returns the derived
 * piece (same grid) and what was done. `onRain` is told when each rain starts (its index), then once more with the
 * number of rains when the last one is done (Create's Bake shows how far it is).
 */
/**
 * The cells a rain lands on: its target's, or, for `ANY_MATERIAL`, every other material's joined (undefined: none).
 */
function targetCellsOf(grid: VoxelGrid, cellsByMaterial: ReadonlyMap<string, VoxelCells>, rain: RainfallPaint): VoxelCells | undefined {
  if (rain.target !== ANY_MATERIAL) {
    return cellsByMaterial.get(rain.target);
  }
  const others = [...cellsByMaterial].filter(([material]) => material !== rain.material).map(([, cells]) => cells);
  if (others.length <= 1) {
    return others[0];
  }
  const count = cellCountOf(grid);
  const joined = new Float64Array(count).fill(Number.POSITIVE_INFINITY);
  for (const cells of others) {
    for (let index = 0; index < count; index++) {
      joined[index] = Math.min(joined[index] ?? Number.POSITIVE_INFINITY, storedMetresOf(cells[index] ?? EMPTY_CELL, grid.cellSize));
    }
  }
  return cellsFromSignedDistance(joined, grid.cellSize);
}

/** The steepest surface a rain leaves its shape on: its own limit, or the painter's. */
function slopeOf(rain: RainfallPaint, maximumSlope: number): number {
  return rain.slopeLimit ?? maximumSlope;
}

/**
 * A rain whose drops leave their shape on the surface (`onTop`): each drop that lands on the target, on a surface no
 * steeper than `maximumSlope`, adds its flat ellipsoid (centred on where it landed, `shapeWidth` across,
 * `shapeHeight` along the surface's normal) to the material, only in the empty space: the half above the surface makes
 * a coat up to half the shape's height thick, and the solid under it is not changed.
 */
function layOnTop(
  piece: ShapedPiece,
  toMap: Affine,
  toPiece: Affine,
  rain: RainfallPaint,
  maximumSlope: number,
  smallestScale: number,
  box: MapBox | null,
): { cellsByMaterial: Map<string, VoxelCells>; drops: number; hits: number } {
  const { grid } = piece;
  const count = cellCountOf(grid);
  const [sizeX, sizeY] = grid.size;
  const targetCells = targetCellsOf(grid, piece.cellsByMaterial, rain);
  if (targetCells === undefined) {
    return { cellsByMaterial: new Map(piece.cellsByMaterial), drops: 0, hits: 0 };
  }
  // Where the piece is solid now (any material), in metres: the coat goes only outside it.
  const solid = new Float64Array(count).fill(Number.POSITIVE_INFINITY);
  for (const cells of piece.cellsByMaterial.values()) {
    for (let index = 0; index < count; index++) {
      solid[index] = Math.min(solid[index] ?? Number.POSITIVE_INFINITY, storedMetresOf(cells[index] ?? EMPTY_CELL, grid.cellSize));
    }
  }
  const coat = new Float32Array(count).fill(Number.POSITIVE_INFINITY);
  const random = randomSeries(rain.seed);
  const areaToMap = affineOf({ position: rain.center, rotation: rain.rotation, scale: [1, 1, 1] });
  const half: Vector3 = [5 * rain.scale[0], 5 * rain.scale[1], 5 * rain.scale[2]];
  const cylinder = rain.model === "AreaCylinderBase";
  const top = cylinder ? 2 * half[1] : half[1];
  const interval = Math.max(0.1, rain.interval);
  const flattest = Math.cos((Math.min(180, Math.max(0, maximumSlope)) * Math.PI) / 180);
  let drops = 0;
  let hits = 0;
  for (let ax = -half[0] + interval / 2; ax < half[0]; ax += interval) {
    for (let az = -half[2] + interval / 2; az < half[2]; az += interval) {
      drops++;
      const jitterX = (random() - 0.5) * rain.intervalRandomRange;
      const jitterZ = (random() - 0.5) * rain.intervalRandomRange;
      const width = Math.max(0.1, rain.shapeWidth + (random() - 0.5) * rain.shapeWidthRandomRange);
      const height = Math.max(0.1, rain.shapeHeight + (random() - 0.5) * rain.shapeHeightRandomRange);
      const [dropX, dropZ] = [ax + jitterX, az + jitterZ];
      const rho2 = (dropX / half[0]) ** 2 + (dropZ / half[2]) ** 2;
      const chance = cylinder ? random() : 0;
      if (cylinder && (rho2 > 1 || chance > 1 - rho2)) {
        continue;
      }
      const hit = castDown(piece, toPiece, applyAffine(areaToMap, [dropX, top, dropZ]), 2 * half[1], box);
      if (hit === null || hit.normal[1] < flattest - 1e-9) {
        continue;
      }
      if (sampleMetres(grid, targetCells, applyAffine(toPiece, hit.point)) > grid.cellSize * 0.5) {
        continue; // the surface hit is another material
      }
      hits++;
      const across = width / 2;
      const along = height / 2;
      const reach = across + 1;
      let low: Vector3 = [Infinity, Infinity, Infinity];
      let high: Vector3 = [-Infinity, -Infinity, -Infinity];
      for (const corner of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const point = applyAffine(toPiece, [
          hit.point[0] + (corner & 1 ? reach : -reach),
          hit.point[1] + (corner & 2 ? reach : -reach),
          hit.point[2] + (corner & 4 ? reach : -reach),
        ]);
        low = [Math.min(low[0], point[0]), Math.min(low[1], point[1]), Math.min(low[2], point[2])];
        high = [Math.max(high[0], point[0]), Math.max(high[1], point[1]), Math.max(high[2], point[2])];
      }
      const first = low.map((value, axis) => Math.max(0, Math.floor((value - grid.origin[axis as 0 | 1 | 2]) / grid.cellSize)));
      const last = high.map((value, axis) => Math.min(grid.size[axis as 0 | 1 | 2] - 1, Math.ceil((value - grid.origin[axis as 0 | 1 | 2]) / grid.cellSize)));
      const normal: Vector3 = [hit.normal[0], hit.normal[1], hit.normal[2]];
      for (let z = first[2]!; z <= last[2]!; z++) {
        for (let y = first[1]!; y <= last[1]!; y++) {
          for (let x = first[0]!; x <= last[0]!; x++) {
            const index = x + sizeX * (y + sizeY * z);
            const distance = ellipsoidDistance(applyAffine(toMap, samplePosition(grid, x, y, z)), hit.point, normal, across, along);
            if (distance < (coat[index] ?? Number.POSITIVE_INFINITY)) {
              coat[index] = distance;
            }
          }
        }
      }
    }
  }
  // The coat: inside a drop's shape and outside the solid; joined to what the material had.
  const own = piece.cellsByMaterial.get(rain.material);
  const laid = new Float64Array(count);
  for (let index = 0; index < count; index++) {
    const inShape = Math.max(-1e3, Math.min(1e3, (coat[index] ?? Number.POSITIVE_INFINITY) / smallestScale));
    const value = Math.max(inShape, -(solid[index] ?? Number.POSITIVE_INFINITY));
    laid[index] = own === undefined ? value : Math.min(value, storedMetresOf(own[index] ?? EMPTY_CELL, grid.cellSize));
  }
  const cellsByMaterial = new Map(piece.cellsByMaterial);
  cellsByMaterial.set(rain.material, cellsFromSignedDistance(laid, grid.cellSize));
  return { cellsByMaterial, drops, hits };
}

/**
 * The same piece in a box grown by `cells` cells on every side (the same cell size; the new cells empty): room for the
 * coats laid on top, which would otherwise lie in the box's margin, where the game may not draw them. On every side,
 * as the piece may be turned upside down in the map.
 */
export function growPiece(piece: ShapedPiece, cells: number): ShapedPiece {
  if (cells <= 0) {
    return piece;
  }
  const old = piece.grid;
  const step = cells * old.cellSize;
  const grid: VoxelGrid = {
    cellSize: old.cellSize,
    aabbMin: [old.aabbMin[0] - step, old.aabbMin[1] - step, old.aabbMin[2] - step],
    aabbMax: [old.aabbMax[0] + step, old.aabbMax[1] + step, old.aabbMax[2] + step],
    size: [old.size[0] + 2 * cells, old.size[1] + 2 * cells, old.size[2] + 2 * cells],
    origin: [old.origin[0] - step, old.origin[1] - step, old.origin[2] - step],
  };
  checkGridSize(grid, piece.cellsByMaterial.size);
  const [oldX, oldY, oldZ] = old.size;
  const [newX, newY] = grid.size;
  const cellsByMaterial = new Map<string, VoxelCells>();
  for (const [material, values] of piece.cellsByMaterial) {
    const grown = new Int16Array(cellCountOf(grid)).fill(EMPTY_CELL);
    for (let z = 0; z < oldZ; z++) {
      for (let y = 0; y < oldY; y++) {
        for (let x = 0; x < oldX; x++) {
          grown[x + cells + newX * (y + cells + newY * (z + cells))] = values[x + oldX * (y + oldY * z)] ?? EMPTY_CELL;
        }
      }
    }
    cellsByMaterial.set(material, grown);
  }
  return { grid, cellsByMaterial };
}

/**
 * How many drops a rain lets fall, when none can touch the piece: its area (and how far its drops wander) misses the
 * piece's box on the map, seen straight down, as the drops fall. Null when it may touch it. A large map has dozens of
 * rains and of pieces, most of them far apart: without this, each rain was tried, drop by drop, on every piece.
 */
export function dropsOfRainElsewhere(grid: VoxelGrid, placement: Placement, rain: RainfallPaint): number | null {
  const boxOf = (points: readonly Vector3[]): [Vector3, Vector3] => {
    const low: [number, number, number] = [Infinity, Infinity, Infinity];
    const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const point of points) {
      for (const axis of [0, 1, 2] as const) {
        low[axis] = Math.min(low[axis], point[axis]);
        high[axis] = Math.max(high[axis], point[axis]);
      }
    }
    return [low, high];
  };
  const corners = (low: Vector3, high: Vector3, toMap: Affine): Vector3[] =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => applyAffine(toMap, [corner & 1 ? high[0] : low[0], corner & 2 ? high[1] : low[1], corner & 4 ? high[2] : low[2]]));
  const margin = 3 * grid.cellSize; // the samples around the box
  const [pieceLow, pieceHigh] = boxOf(
    corners(
      [grid.aabbMin[0] - margin, grid.aabbMin[1] - margin, grid.aabbMin[2] - margin],
      [grid.aabbMax[0] + margin, grid.aabbMax[1] + margin, grid.aabbMax[2] + margin],
      affineOf(placement),
    ),
  );
  const half: Vector3 = [5 * rain.scale[0], 5 * rain.scale[1], 5 * rain.scale[2]];
  const top = rain.model === "AreaCylinderBase" ? 2 * half[1] : half[1];
  const wander = Math.abs(rain.intervalRandomRange) / 2 + 1;
  // Where the drops start: the top of the area. They fall straight down from there, by the area's height.
  const [from, to] = boxOf(
    corners([-half[0] - wander, top, -half[2] - wander], [half[0] + wander, top, half[2] + wander], affineOf({ position: rain.center, rotation: rain.rotation, scale: [1, 1, 1] })),
  );
  const misses = to[0] < pieceLow[0] || from[0] > pieceHigh[0] || to[2] < pieceLow[2] || from[2] > pieceHigh[2] || to[1] < pieceLow[1] || from[1] - 2 * half[1] - 1 > pieceHigh[1];
  if (!misses) {
    return null;
  }
  const interval = Math.max(0.1, rain.interval);
  let drops = 0;
  for (let ax = -half[0] + interval / 2; ax < half[0]; ax += interval) {
    for (let az = -half[2] + interval / 2; az < half[2]; az += interval) {
      drops++;
    }
  }
  return drops;
}

/**
 * The piece painted by the rains, in their order. `skipEmptyAir` false: the drops fall through all the air around the
 * piece, as it was done at first: the same voxels, far slower on a large map
 * (tests/voxel/rainfallPaint.test.ts compares the two).
 */
export function paintRainfalls(
  gamePiece: ShapedPiece,
  placement: Placement,
  rains: readonly RainfallPaint[],
  maximumSlope = MAXIMUM_SLOPE,
  onRain?: (index: number) => void,
  skipEmptyAir = true,
): { piece: ShapedPiece; report: PaintReport } {
  const toMap = affineOf(placement);
  const toPiece = invertAffine(toMap);
  // Room for the coats laid on top: each one's thickest (half a shape's greatest height), added up (a coat may be laid
  // on another one's), in the piece's cells.
  const piece = growPiece(gamePiece, rainGrowthCells(rains, gamePiece.grid.cellSize, placement.scale));
  const { grid } = piece;
  const box = skipEmptyAir ? sampledBoxOf(grid, toMap) : null;
  const count = cellCountOf(grid);
  const [sizeX, sizeY, sizeZ] = grid.size;
  // Map distances into the piece's frame: a map metre is 1 / scale metres of the piece along each axis. The smallest
  // scale gives the largest distances: the paint's surface stays where it is, and the cells of the target under the
  // paint are sure to be farther than a cell from it (multiplied by the scale instead, the stone stayed
  // 0.6 m under the grass, less than a cell of 1 m, and showed through it in bald patches).
  const smallestScale = Math.min(...placement.scale.map(Math.abs)) || 1;
  let cellsByMaterial = new Map(piece.cellsByMaterial);
  let drops = 0;
  let hits = 0;
  for (const [index, rain] of rains.entries()) {
    onRain?.(index);
    if (rain.onTop === true) {
      continue; // laid on top after the painting (below)
    }
    if (rain.target !== ANY_MATERIAL && !cellsByMaterial.has(rain.target)) {
      continue;
    }
    const elsewhere = dropsOfRainElsewhere(grid, placement, rain);
    if (elsewhere !== null) {
      drops += elsewhere;
      continue;
    }
    const targetCells = targetCellsOf(grid, cellsByMaterial, rain);
    if (targetCells === undefined) {
      continue;
    }
    // The signed distance (map metres) to the paint: the smallest over the drops' ellipsoids.
    const paint = new Float32Array(count).fill(Number.POSITIVE_INFINITY);
    const digDepth = Math.max(0, rain.digDepth ?? 0);
    // A digging rain: where its drops hit (map X, Z, half width, half height), for its trough (`erodeTop`).
    const wear: [number, number, number, number][] = [];
    const hitsBefore = hits;
    const random = randomSeries(rain.seed);
    const areaToMap = affineOf({ position: rain.center, rotation: rain.rotation, scale: [1, 1, 1] });
    const half: Vector3 = [5 * rain.scale[0], 5 * rain.scale[1], 5 * rain.scale[2]];
    const cylinder = rain.model === "AreaCylinderBase";
    // The drops start at the top of the area and fall through all its height.
    const top = cylinder ? 2 * half[1] : half[1];
    const interval = Math.max(0.1, rain.interval);
    for (let ax = -half[0] + interval / 2; ax < half[0]; ax += interval) {
      for (let az = -half[2] + interval / 2; az < half[2]; az += interval) {
        drops++;
        const jitterX = (random() - 0.5) * rain.intervalRandomRange;
        const jitterZ = (random() - 0.5) * rain.intervalRandomRange;
        const width = Math.max(0.1, rain.shapeWidth + (random() - 0.5) * rain.shapeWidthRandomRange);
        const height = Math.max(0.1, rain.shapeHeight + (random() - 0.5) * rain.shapeHeightRandomRange);
        const [dropX, dropZ] = [ax + jitterX, az + jitterZ];
        // A cylinder rains hardest at its centre and less towards its edge (a drop falls with the chance 1 − ρ², ρ its
        // place over the ellipse): an oval rain leaves an oval patch, not one spread to the edge (seen in game;
        // simulated on the game's soil patch under fac77384, as close as an even rain, which spreads too wide).
        const rho2 = (dropX / half[0]) ** 2 + (dropZ / half[2]) ** 2;
        const chance = cylinder ? random() : 0;
        if (cylinder && (rho2 > 1 || chance > 1 - rho2)) {
          continue;
        }
        const from = applyAffine(areaToMap, [dropX, top, dropZ]);
        const hit = castDown(piece, toPiece, from, 2 * half[1], box);
        if (hit === null) {
          continue;
        }
        const local = applyAffine(toPiece, hit.point);
        if (sampleMetres(grid, targetCells, local) > grid.cellSize * 0.5) {
          continue; // the surface hit is another material
        }
        hits++;
        const across = width / 2;
        const along = height / 2;
        if (digDepth > 0) {
          wear.push([hit.point[0], hit.point[2], across, along]);
          continue;
        }
        // The samples of the piece that the ellipsoid can reach: its box in the map, brought into the piece's frame.
        const reach = across + 1;
        let low: Vector3 = [Infinity, Infinity, Infinity];
        let high: Vector3 = [-Infinity, -Infinity, -Infinity];
        for (const corner of [0, 1, 2, 3, 4, 5, 6, 7]) {
          const point = applyAffine(toPiece, [
            hit.point[0] + (corner & 1 ? reach : -reach),
            hit.point[1] + (corner & 2 ? reach : -reach),
            hit.point[2] + (corner & 4 ? reach : -reach),
          ]);
          low = [Math.min(low[0], point[0]), Math.min(low[1], point[1]), Math.min(low[2], point[2])];
          high = [Math.max(high[0], point[0]), Math.max(high[1], point[1]), Math.max(high[2], point[2])];
        }
        const first = low.map((value, axis) => Math.max(0, Math.floor((value - grid.origin[axis as 0 | 1 | 2]) / grid.cellSize)));
        const last = high.map((value, axis) =>
          Math.min(grid.size[axis as 0 | 1 | 2] - 1, Math.ceil((value - grid.origin[axis as 0 | 1 | 2]) / grid.cellSize)),
        );
        const normal: Vector3 = [hit.normal[0], hit.normal[1], hit.normal[2]];
        for (let z = first[2]!; z <= last[2]!; z++) {
          for (let y = first[1]!; y <= last[1]!; y++) {
            for (let x = first[0]!; x <= last[0]!; x++) {
              const index = x + sizeX * (y + sizeY * z);
              if ((targetCells[index] ?? EMPTY_CELL) === EMPTY_CELL) {
                continue;
              }
              const point = applyAffine(toMap, samplePosition(grid, x, y, z));
              const distance = ellipsoidDistance(point, hit.point, normal, across, along);
              if (distance < (paint[index] ?? Number.POSITIVE_INFINITY)) {
                paint[index] = distance;
              }
            }
          }
        }
      }
    }
    if (hits === hitsBefore) {
      continue; // no drop on this piece: nothing to paint
    }
    if (digDepth > 0) {
      // The bowl: deepest at the area's centre, nothing past its edge widened by the drops' mean half width.
      const mapToArea = invertAffine(areaToMap);
      const reachOut = wear.reduce((sum, drop) => sum + drop[2], 0) / Math.max(1, wear.length);
      const bowl = (x: number, z: number): number => {
        const [areaX, , areaZ] = applyAffine(mapToArea, [x, rain.center[1], z]);
        return Math.max(0, 1 - (areaX / (half[0] + reachOut)) ** 2 - (areaZ / (half[2] + reachOut)) ** 2);
      };
      const { carve, lining } = erodeTop({ grid, cellsByMaterial }, toMap, toPiece, wear, digDepth, bowl, targetCells, box);
      cellsByMaterial = digAndLine(grid, cellsByMaterial, carve, lining, rain.material, smallestScale);
      continue;
    }
    // No paint where the surface is steeper than `maximumSlope` (the shapes stop at the cliffs' edges).
    const tooSteep = steepCells(grid, targetCells, toPiece, slopeOf(rain, maximumSlope));
    for (let index = 0; index < count; index++) {
      if ((paint[index] ?? Number.POSITIVE_INFINITY) < Number.POSITIVE_INFINITY && tooSteep(index)) {
        paint[index] = Number.POSITIVE_INFINITY;
      }
    }
    // Each target keeps what is outside the paint; the paint's material gets what is inside (joined to what it had).
    const targets = rain.target === ANY_MATERIAL ? [...cellsByMaterial.keys()].filter((material) => material !== rain.material) : [rain.target];
    const outputCells = cellsByMaterial.get(rain.material);
    const painted = new Float64Array(count);
    for (let index = 0; index < count; index++) {
      painted[index] = outputCells === undefined ? Number.POSITIVE_INFINITY : storedMetresOf(outputCells[index] ?? EMPTY_CELL, grid.cellSize);
    }
    const changed = new Map(cellsByMaterial);
    for (const target of targets) {
      const cells = cellsByMaterial.get(target);
      if (cells === undefined) {
        continue;
      }
      const kept = new Float64Array(count);
      for (let index = 0; index < count; index++) {
        const solid = storedMetresOf(cells[index] ?? EMPTY_CELL, grid.cellSize);
        const toPaint = Math.max(-1e3, Math.min(1e3, (paint[index] ?? Number.POSITIVE_INFINITY) / smallestScale));
        kept[index] = Math.max(solid, -toPaint);
        painted[index] = Math.min(painted[index] ?? Number.POSITIVE_INFINITY, Math.max(solid, toPaint));
      }
      changed.set(target, cellsFromSignedDistance(kept, grid.cellSize));
    }
    changed.set(rain.material, cellsFromSignedDistance(painted, grid.cellSize));
    cellsByMaterial = changed;
  }
  onRain?.(rains.length);
  // Only when a rain painted this piece: one that no drop reached stays as it was, as in a mod without rains.
  if (hits > 0) {
    cellsByMaterial = separateSurfaceMaterials(grid, cellsByMaterial);
  }
  // The coats laid on top: after the skin of the surface is made, so that they take nothing from what is under them.
  for (const rain of rains) {
    if (rain.onTop === true) {
      if (rain.target !== ANY_MATERIAL && !cellsByMaterial.has(rain.target)) {
        continue;
      }
      const elsewhere = dropsOfRainElsewhere(grid, placement, rain);
      if (elsewhere !== null) {
        drops += elsewhere;
        continue;
      }
      const laid = layOnTop({ grid, cellsByMaterial }, toMap, toPiece, rain, slopeOf(rain, maximumSlope), smallestScale, box);
      cellsByMaterial = laid.cellsByMaterial;
      drops += laid.drops;
      hits += laid.hits;
    }
  }
  // A material left without any cell inside is dropped (the game's pieces list only the materials they hold).
  for (const [material, cells] of cellsByMaterial) {
    if (!cells.some((cell) => cell !== EMPTY_CELL && (cell === FULL_CELL || cell < 0))) {
      cellsByMaterial.delete(material);
    }
  }
  void sizeZ;
  return { piece: { grid, cellsByMaterial }, report: { drops, hits } };
}
