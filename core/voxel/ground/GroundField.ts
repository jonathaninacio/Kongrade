/**
 * A field of the ground (see `fieldFiles.ts`) that can be changed, cell by cell. A cell is given by its position in the
 * field along X, Y and Z.
 */

import type { AxisIndex, Vector3 } from "../../geometry/vector3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { ChunkStore } from "./ChunkStore.ts";
import {
  CELL,
  CELL_FILES,
  CHUNK_SIDE,
  chunkCountOf,
  chunkFilePaths,
  type ChunkFilesKind,
  type FieldShape,
  readChunkFiles,
  readFieldShape,
  SURFACE_FILES,
} from "./fieldFiles.ts";
import { EDGE_CELL_SIZE, moveCrossing, NO_CROSSING, removeCrossing, writeCrossing } from "./surfaceEdges.ts";

export class GroundField {
  readonly shape: FieldShape;
  readonly #folder: string;
  readonly #cells: ChunkStore;
  readonly #edges: ChunkStore;
  #isChanged = false;

  /** `folder` is the folder of the field in the game. */
  constructor(source: GameFileSource, folder: string) {
    this.#folder = folder;
    this.shape = readFieldShape(source, folder);
    const paths = [CELL_FILES, SURFACE_FILES] as const;
    const missing = paths.flatMap((kind) => Object.values(chunkFilePaths(folder, kind))).find((path) => !source.has(path));
    if (missing !== undefined) {
      throw new Error(`the game has no ${missing}.`);
    }
    this.#cells = this.#readStore(source, CELL_FILES, CELL.usualSize);
    this.#edges = this.#readStore(source, SURFACE_FILES, EDGE_CELL_SIZE);
    if (this.#edges.cellSize !== EDGE_CELL_SIZE) {
      throw new Error(`${folder}ebody.bin holds ${this.#edges.cellSize} bytes a cell, not ${EDGE_CELL_SIZE}.`);
    }
    if (this.#cells.cellSize < CELL.smallestSize) {
      throw new Error(`${folder}vbody.bin holds ${this.#cells.cellSize} bytes a cell, too few for a density and a material.`);
    }
  }

  /** How full a cell is, from 0 to 255. */
  densityOf(cell: Vector3): number {
    return this.#valueOf(cell, CELL.density);
  }

  /** The position of the material of a cell, in the list of the materials of the scene. */
  materialOf(cell: Vector3): number {
    return this.#valueOf(cell, CELL.material);
  }

  /** The byte of the edge that goes from a cell to the next one (see `surfaceEdges.ts`). */
  crossingOf(cell: Vector3, axis: AxisIndex): number {
    return this.#edges.read(this.#chunkOf(cell))?.[placeInChunk(cell) * EDGE_CELL_SIZE + axis] ?? NO_CROSSING;
  }

  /** Gives a cell a density and one material. */
  fillCell(cell: Vector3, density: number, material: number): void {
    const { cellSize } = this.#cells;
    const chunk = this.#cells.open(this.#chunkOf(cell));
    const at = placeInChunk(cell) * cellSize;
    chunk.fill(0, at, at + cellSize);
    chunk[at + CELL.density] = density;
    chunk[at + CELL.material] = material;
    chunk[at + CELL.secondMaterial] = material;
    this.#isChanged = true;
  }

  /** The surface crosses an edge, `place` along it (from 0 to 1), and looks to `direction`. */
  setCrossing(cell: Vector3, axis: AxisIndex, place: number, direction: Vector3): void {
    writeCrossing(this.#edges.open(this.#chunkOf(cell)), placeInChunk(cell) * EDGE_CELL_SIZE, axis, place, direction);
  }

  /** Moves the crossing of an edge. The surface keeps its direction. */
  moveCrossing(cell: Vector3, axis: AxisIndex, place: number): void {
    moveCrossing(this.#edges.open(this.#chunkOf(cell)), placeInChunk(cell) * EDGE_CELL_SIZE, axis, place);
  }

  removeCrossing(cell: Vector3, axis: AxisIndex): void {
    const chunk = this.#edges.read(this.#chunkOf(cell));
    if (chunk !== undefined) {
      removeCrossing(chunk, placeInChunk(cell) * EDGE_CELL_SIZE, axis);
    }
  }

  /** The new files of the field, by path in the game. There are none when no cell was changed. */
  files(): Map<string, Uint8Array> {
    const files = new Map<string, Uint8Array>();
    if (this.#isChanged) {
      for (const [kind, store] of [[CELL_FILES, this.#cells], [SURFACE_FILES, this.#edges]] as const) {
        const paths = chunkFilePaths(this.#folder, kind);
        const { head, body } = store.toFiles();
        files.set(paths.head, head);
        files.set(paths.body, body);
      }
    }
    return files;
  }

  #readStore(source: GameFileSource, kind: ChunkFilesKind, usualCellSize: number): ChunkStore {
    return new ChunkStore(readChunkFiles(source, this.#folder, kind), chunkCountOf(this.shape), usualCellSize);
  }

  #valueOf(cell: Vector3, value: number): number {
    return this.#cells.read(this.#chunkOf(cell))?.[placeInChunk(cell) * this.#cells.cellSize + value] ?? 0;
  }

  #chunkOf([x, y, z]: Vector3): number {
    const { chunks } = this.shape;
    return (x >> 3) + chunks[0] * ((y >> 3) + chunks[1] * (z >> 3));
  }
}

/** The position of a cell in its chunk. */
function placeInChunk([x, y, z]: Vector3): number {
  return (x & 7) + CHUNK_SIDE * ((y & 7) + CHUNK_SIDE * (z & 7));
}
