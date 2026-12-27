/**
 * Reads the points of the surface of a field, and puts them in the blocks of a smaller grid. The sharp edges of the
 * ground stay sharp with them.
 */

import { decompressZstd } from "../../formats/zstd.ts";
import { AXIS_INDEXES, type Vector3 } from "../../geometry/vector3.ts";
import { SurfacePlanes } from "../mesh/SurfacePlanes.ts";
import { CHUNK_CELLS, chunkCountOf, type ChunkFiles, type FieldShape, firstCellOf, storedChunks } from "./fieldFiles.ts";
import { EDGE_CELL_SIZE, NO_CROSSING, placeOnEdge, readDirection } from "./surfaceEdges.ts";

/** `blocks` is how many blocks the grid has along each axis, and `step` is the size of a block in metres. */
export function readSurfacePlanes(files: ChunkFiles, field: FieldShape, blocks: Vector3, step: number): SurfacePlanes {
  const planes = new SurfacePlanes();
  for (const { index, bytes } of storedChunks(files, chunkCountOf(field))) {
    const chunk = decompressZstd(bytes);
    const first = firstCellOf(index, field);
    for (let cell = 0; cell < CHUNK_CELLS; cell++) {
      const at: Vector3 = [first[0] + (cell & 7), first[1] + ((cell >> 3) & 7), first[2] + (cell >> 6)];
      if (at[0] < field.cells[0] && at[1] < field.cells[1] && at[2] < field.cells[2]) {
        addPlanesOfCell(planes, chunk, cell * EDGE_CELL_SIZE, { at, cellSize: field.cellSize, blocks, step });
      }
    }
  }
  return planes;
}

/** A cell of the field, and the blocks that its points go to. */
interface CellInBlocks {
  readonly at: Vector3;
  readonly cellSize: number;
  readonly blocks: Vector3;
  readonly step: number;
}

function addPlanesOfCell(planes: SurfacePlanes, chunk: Uint8Array, cellAt: number, { at, cellSize, blocks, step }: CellInBlocks): void {
  for (const axis of AXIS_INDEXES) {
    const crossing = chunk[cellAt + axis] ?? NO_CROSSING;
    if (crossing !== NO_CROSSING) {
      // An edge starts at the middle of its cell.
      const place = placeOnEdge(crossing);
      const point: Vector3 = [
        (at[0] + 0.5 + (axis === 0 ? place : 0)) * cellSize,
        (at[1] + 0.5 + (axis === 1 ? place : 0)) * cellSize,
        (at[2] + 0.5 + (axis === 2 ? place : 0)) * cellSize,
      ];
      const block = blockAt(point, blocks, step);
      if (block !== undefined) {
        planes.addPlane(block, point, readDirection(chunk, cellAt, axis));
      }
    }
  }
}

/** The block that has a point of the field. The first block starts half a block before the field. */
function blockAt(point: Vector3, blocks: Vector3, step: number): number | undefined {
  const x = Math.floor((point[0] + step / 2) / step);
  const y = Math.floor((point[1] + step / 2) / step);
  const z = Math.floor((point[2] + step / 2) / step);
  const isInside = x >= 0 && y >= 0 && z >= 0 && x < blocks[0] && y < blocks[1] && z < blocks[2];
  return isInside ? x + blocks[0] * (y + blocks[1] * z) : undefined;
}
