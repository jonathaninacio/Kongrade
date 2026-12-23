/**
 * Shapes baked into a scene's precomputed terrain ("Voxel/Const/<scene>/<field Id>/", read by core/voxel/voxelConst.ts).
 *
 * Why: at the height of a game's own level, voxel pieces added by a patch are made on the fly, after the precomputed
 * terrain, and what they leave against it (a tunnel's walls through an island) is not clean.
 * Baked at install, a shape is part of the terrain the game loads, as the game's own rock is.
 *
 * How, cell by cell in the shape's box (a field's cell samples its middle, (i + 0.5) cells from the field's corner):
 *   - density = 127.5 − 230 × signed distance / cell size, clamped to 0…255 (the profile of the game's own terrain:
 *     about 230 a cell, ≥ 128 inside); the shapes are joined to the terrain: a cell changes only where the shape is
 *     denser, and then takes [density, material, material, 0, 0, 0, 0, 0] (one material, no blend);
 *   - the edges of the changed cells are measured again: a crossing where one end is inside and the other not, at the
 *     straight line between their densities (as the game's own crossings are, to ±0.1 of a cell), with the shape's
 *     outward normal there; an edge the shape does not reach (more than a cell away) keeps the game's normal;
 *   - chunks are created where needed, and dropped when nothing is left in them; the untouched chunks keep their bytes.
 * Only fields that are not turned are handled (their Rotate is 0, as every field of the game's maps).
 */

import { compressZstd, decompressZstd } from "../formats/zstd.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { boundsOf, distanceToShape, type Shape } from "./shapes.ts";
import type { Vector3 } from "./voxelGrid.ts";

/** Cells per chunk side, cells per chunk, bytes per edge cell. */
const CHUNK = 8;
const CHUNK_CELLS = 512;
const EDGE_BYTES = 9;
/** Density change per cell across the surface, and the density of the surface itself. */
const DENSITY_SLOPE = 230;
const SURFACE = 127.5;
const INSIDE = 128;
/** The level used for the chunks the bake changes (the game reads any ZSTD frame; 3 keeps the install fast). */
const CHUNK_COMPRESSION_LEVEL = 3;

/** A shape to bake, its material given as an index of the scene's MaterialTable. */
export interface BakedShape {
  readonly shape: Shape;
  readonly material: number;
}

/** The chunks of one file pair (vhead/vbody or ehead/ebody): compressed as read, decompressed once touched. */
class ChunkStore {
  private readonly compressed = new Map<number, Uint8Array>();
  private readonly decoded = new Map<number, Uint8Array>();
  private readonly headLength: number;
  readonly cellBytes: number;
  changed = false;

  constructor(head: Uint8Array, body: Uint8Array, count: number, defaultCellBytes: number, where: string) {
    this.headLength = head.length;
    const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
    let offset = 0;
    let cellBytes = 0;
    for (let index = 0; index < count; index++) {
      if ((((head[index >> 3] ?? 0) >> (7 - (index & 7))) & 1) === 0) {
        continue;
      }
      if (offset + 4 > body.length) {
        throw new Error(`${where}: the body is shorter than its map of chunks says.`);
      }
      const length = view.getUint32(offset, true);
      const bytes = body.subarray(offset + 4, offset + 4 + length);
      if (cellBytes === 0) {
        cellBytes = decompressZstd(bytes).length / CHUNK_CELLS;
      }
      this.compressed.set(index, bytes);
      offset += 4 + length;
    }
    this.cellBytes = cellBytes > 0 ? cellBytes : defaultCellBytes;
  }

  /** The chunk's cells (decompressed), or null when it has none and `create` is false. */
  chunk(index: number, create: boolean): Uint8Array | null {
    const known = this.decoded.get(index);
    if (known !== undefined) {
      return known;
    }
    const bytes = this.compressed.get(index);
    if (bytes !== undefined) {
      const chunk = decompressZstd(bytes);
      if (chunk.length !== CHUNK_CELLS * this.cellBytes) {
        throw new Error(`a chunk holds ${chunk.length} bytes, not ${CHUNK_CELLS * this.cellBytes} as the others.`);
      }
      this.decoded.set(index, chunk);
      return chunk;
    }
    if (!create) {
      return null;
    }
    const chunk = new Uint8Array(CHUNK_CELLS * this.cellBytes);
    this.decoded.set(index, chunk);
    return chunk;
  }

  /** The map of chunks and the body, the touched chunks compressed again, the empty ones left out. */
  serialize(): { head: Uint8Array; body: Uint8Array } {
    const indices = [...new Set([...this.compressed.keys(), ...this.decoded.keys()])].sort((a, b) => a - b);
    const head = new Uint8Array(this.headLength);
    const parts: Uint8Array[] = [];
    let total = 0;
    for (const index of indices) {
      const decoded = this.decoded.get(index);
      let bytes = this.compressed.get(index);
      if (decoded !== undefined) {
        if (decoded.every((byte) => byte === 0)) {
          continue;
        }
        bytes = compressZstd(decoded, CHUNK_COMPRESSION_LEVEL);
      }
      if (bytes === undefined) {
        continue;
      }
      head[index >> 3] = (head[index >> 3] ?? 0) | (0x80 >> (index & 7));
      const length = new Uint8Array(4);
      new DataView(length.buffer).setUint32(0, bytes.length, true);
      parts.push(length, bytes);
      total += 4 + bytes.length;
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      body.set(part, offset);
      offset += part.length;
    }
    return { head, body };
  }
}

/** Signed byte of −1…1. */
function signedByte(value: number): number {
  return Math.round(Math.max(-1, Math.min(1, value)) * 127) & 0xff;
}

/** One precomputed field, read from the game, changed by `bake`, written by `files`. */
export class ConstField {
  readonly folder: string;
  readonly cells: Vector3;
  readonly cellSize: number;
  private readonly chunks: Vector3;
  private readonly voxels: ChunkStore;
  private readonly edges: ChunkStore;

  constructor(source: GameFileSource, folder: string) {
    this.folder = folder;
    const info = source.readFile(`${folder}Info.bin`);
    const view = new DataView(info.buffer, info.byteOffset, info.byteLength);
    if (info.length < 36 || view.getUint32(0, true) !== 0x5856) {
      throw new Error(`${folder}Info.bin is not a voxel field description.`);
    }
    this.cells = [view.getUint32(12, true), view.getUint32(16, true), view.getUint32(20, true)];
    this.cellSize = view.getFloat32(24, true);
    this.chunks = [Math.ceil(this.cells[0] / CHUNK), Math.ceil(this.cells[1] / CHUNK), Math.ceil(this.cells[2] / CHUNK)];
    const count = this.chunks[0] * this.chunks[1] * this.chunks[2];
    for (const name of ["vhead.bin", "vbody.bin", "ehead.bin", "ebody.bin"]) {
      if (!source.has(`${folder}${name}`)) {
        throw new Error(`the game has no ${folder}${name}.`);
      }
    }
    this.voxels = new ChunkStore(source.readFile(`${folder}vhead.bin`), source.readFile(`${folder}vbody.bin`), count, 8, `${folder}vbody.bin`);
    this.edges = new ChunkStore(source.readFile(`${folder}ehead.bin`), source.readFile(`${folder}ebody.bin`), count, EDGE_BYTES, `${folder}ebody.bin`);
    if (this.edges.cellBytes !== EDGE_BYTES) {
      throw new Error(`${folder}ebody.bin holds ${this.edges.cellBytes} bytes a cell, not ${EDGE_BYTES}.`);
    }
    if (this.voxels.cellBytes < 3) {
      throw new Error(`${folder}vbody.bin holds ${this.voxels.cellBytes} bytes a cell, too few for a density and a material.`);
    }
  }

  /** The chunk index and the cell's place in it. */
  private locate(x: number, y: number, z: number): { chunk: number; cell: number } {
    const chunk = (x >> 3) + this.chunks[0] * ((y >> 3) + this.chunks[1] * (z >> 3));
    return { chunk, cell: (x & 7) + CHUNK * ((y & 7) + CHUNK * (z & 7)) };
  }

  /** A cell's density (0 where no chunk is). */
  density(x: number, y: number, z: number): number {
    const { chunk, cell } = this.locate(x, y, z);
    return this.voxels.chunk(chunk, false)?.[cell * this.voxels.cellBytes] ?? 0;
  }

  /** A cell's first material index. */
  material(x: number, y: number, z: number): number {
    const { chunk, cell } = this.locate(x, y, z);
    return this.voxels.chunk(chunk, false)?.[cell * this.voxels.cellBytes + 1] ?? 0;
  }

  /** The crossing byte of a cell's edge towards +axis (0: no crossing). */
  crossing(x: number, y: number, z: number, axis: 0 | 1 | 2): number {
    const { chunk, cell } = this.locate(x, y, z);
    return this.edges.chunk(chunk, false)?.[cell * EDGE_BYTES + axis] ?? 0;
  }

  /**
   * Joins the shapes to the field, whose corner (its cell (0, 0, 0)'s outer corner) is at `corner` in the map; returns
   * how many cells changed. Parts of a shape outside the field are left out.
   */
  bake(shapes: readonly BakedShape[], corner: Vector3): number {
    if (shapes.length === 0) {
      return 0;
    }
    const size = this.cellSize;
    const margin = 2 * size;
    const low: number[] = [];
    const high: number[] = [];
    for (let axis = 0; axis < 3; axis++) {
      const minimum = Math.min(...shapes.map(({ shape }) => boundsOf(shape).minimum[axis] ?? 0)) - margin;
      const maximum = Math.max(...shapes.map(({ shape }) => boundsOf(shape).maximum[axis] ?? 0)) + margin;
      low.push(Math.max(0, Math.floor((minimum - (corner[axis] ?? 0)) / size - 0.5)));
      high.push(Math.min((this.cells[axis] ?? 0) - 1, Math.ceil((maximum - (corner[axis] ?? 0)) / size - 0.5)));
    }
    const [x0, y0, z0] = low as [number, number, number];
    const [x1, y1, z1] = high as [number, number, number];
    if (x0 > x1 || y0 > y1 || z0 > z1) {
      return 0;
    }
    const spanX = x1 - x0 + 1;
    const spanY = y1 - y0 + 1;
    const changed = new Uint8Array(spanX * spanY * (z1 - z0 + 1));
    const isChanged = (x: number, y: number, z: number): boolean =>
      x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1 && changed[x - x0 + spanX * (y - y0 + spanY * (z - z0))] === 1;
    const positionOf = (x: number, y: number, z: number): Vector3 => [
      corner[0] + (x + 0.5) * size,
      corner[1] + (y + 0.5) * size,
      corner[2] + (z + 0.5) * size,
    ];
    const nearest = (point: Vector3): { distance: number; shape: BakedShape } => {
      let best = { distance: Number.POSITIVE_INFINITY, shape: shapes[0] as BakedShape };
      for (const shape of shapes) {
        const distance = distanceToShape(point, shape.shape);
        if (distance < best.distance) {
          best = { distance, shape };
        }
      }
      return best;
    };
    const stride = this.voxels.cellBytes;
    let count = 0;
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const { distance, shape } = nearest(positionOf(x, y, z));
          const density = Math.max(0, Math.min(255, Math.round(SURFACE - (DENSITY_SLOPE * distance) / size)));
          if (density === 0 || density <= this.density(x, y, z)) {
            continue;
          }
          const { chunk, cell } = this.locate(x, y, z);
          const cells = this.voxels.chunk(chunk, true) as Uint8Array;
          cells.fill(0, cell * stride, (cell + 1) * stride);
          cells[cell * stride] = density;
          cells[cell * stride + 1] = shape.material;
          cells[cell * stride + 2] = shape.material;
          changed[x - x0 + spanX * (y - y0 + spanY * (z - z0))] = 1;
          count++;
        }
      }
    }
    if (count === 0) {
      return 0;
    }
    this.voxels.changed = true;
    this.edges.changed = true;
    // The edges that touch a changed cell: from it towards +axis, and from the cell before it.
    const step = size / 100;
    for (let z = Math.max(0, z0 - 1); z <= z1; z++) {
      for (let y = Math.max(0, y0 - 1); y <= y1; y++) {
        for (let x = Math.max(0, x0 - 1); x <= x1; x++) {
          for (const axis of [0, 1, 2] as const) {
            const next: Vector3 = [x + (axis === 0 ? 1 : 0), y + (axis === 1 ? 1 : 0), z + (axis === 2 ? 1 : 0)];
            if (next[axis] >= this.cells[axis] || (!isChanged(x, y, z) && !isChanged(...next))) {
              continue;
            }
            const first = this.density(x, y, z);
            const second = this.density(...next);
            const { chunk, cell } = this.locate(x, y, z);
            const at = cell * EDGE_BYTES;
            if (first >= INSIDE === second >= INSIDE) {
              const edges = this.edges.chunk(chunk, false);
              if (edges !== null) {
                edges[at + axis] = 0;
                edges[at + 3 + axis * 2] = 0;
                edges[at + 4 + axis * 2] = 0;
              }
              continue;
            }
            const t = Math.max(0, Math.min(1, (SURFACE - first) / (second - first)));
            const where = Math.max(1, Math.min(127, Math.round(t * 127)));
            const edges = this.edges.chunk(chunk, true) as Uint8Array;
            const start = positionOf(x, y, z);
            const point: Vector3 = [
              start[0] + (axis === 0 ? t * size : 0),
              start[1] + (axis === 1 ? t * size : 0),
              start[2] + (axis === 2 ? t * size : 0),
            ];
            const { distance, shape } = nearest(point);
            if (Math.abs(distance) > size && edges[at + axis] !== 0) {
              // Not the shape's surface: the game's own normal stays, the crossing moves to the new densities.
              edges[at + axis] = (where << 1) | ((edges[at + axis] ?? 0) & 1);
              continue;
            }
            const gradient = [0, 1, 2].map((k) => {
              const shifted = (by: number): Vector3 => [point[0] + (k === 0 ? by : 0), point[1] + (k === 1 ? by : 0), point[2] + (k === 2 ? by : 0)];
              return distanceToShape(shifted(step), shape.shape) - distanceToShape(shifted(-step), shape.shape);
            });
            const length = Math.hypot(...gradient) || 1;
            const [nx, ny, nz] = gradient.map((value) => value / length) as [number, number, number];
            edges[at + axis] = (where << 1) | (ny < 0 ? 1 : 0);
            edges[at + 3 + axis * 2] = signedByte(nx);
            edges[at + 4 + axis * 2] = signedByte(nz);
          }
        }
      }
    }
    return count;
  }

  /** The field's changed files (game path → bytes), none when nothing was baked. */
  files(): Map<string, Uint8Array> {
    const files = new Map<string, Uint8Array>();
    if (this.voxels.changed) {
      const { head, body } = this.voxels.serialize();
      files.set(`${this.folder}vhead.bin`, head);
      files.set(`${this.folder}vbody.bin`, body);
    }
    if (this.edges.changed) {
      const { head, body } = this.edges.serialize();
      files.set(`${this.folder}ehead.bin`, head);
      files.set(`${this.folder}ebody.bin`, body);
    }
    return files;
  }
}
