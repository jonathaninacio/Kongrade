/**
 * The precomputed terrain of a scene ("Voxel/Const/<scene>/"), read from the user's game: a map lists its fields in
 * "VoxelField" (Translate, Rotate, Scale = size in metres); each field's cells are in the folder named by its Id:
 *
 *   - Info.bin (36 bytes): "VX\0\0", two u32 (unknown), u32 × 3 = cells along X, Y, Z, f32 × 3 = cell size;
 *   - vhead.bin: one bit per chunk of 8 × 8 × 8 cells (most significant bit first; chunk x + y·bx + z·bx·by);
 *   - vbody.bin: for each chunk whose bit is set, in that order: u32 length, then the chunk compressed with ZSTD;
 *   - a chunk: 512 cells in the order x + 8y + 64z, each 5 or 8 bytes: density (≥ 128 inside), material 1, material 2,
 *     blend… (only the density and material 1 are used here; a block takes the material most of its surface cells have);
 *   - ehead.bin / ebody.bin: the same map and chunks (only where the surface passes), 9 bytes per cell, the surface
 *     crossings of its three edges towards +X, +Y, +Z: bytes 0–2 = where the edge crosses (bits 1–7: 0 to 127 from the
 *     cell to the next; 0 for the byte: no crossing; bit 0 = the sign of the normal's Y, 1 for down), then for each edge
 *     two signed bytes = the outward normal's X and Z (÷ 127; Y = ±√(1 − X² − Z²));
 *   - MaterialTable.bin (per scene): u16 version, u16 count, names of 40 bytes.
 *
 * With the edges, the vertices are placed by dual contouring (core/voxel/dualContouring.ts): sharp edges, as the
 * game's materials ask ("DualContouringType: EnableForce").
 * Chunks without a bit are taken as empty. Big fields are averaged into blocks of k × k × k cells to stay under a
 * sample budget (as the pieces are). The mesh is in the field's own frame, from its corner (0, 0, 0) to its size.
 */

import { decompressZstd } from "../formats/zstd.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { buildSurfaceNet } from "./voxelMesh.ts";
import { HermiteBlocks } from "./dualContouring.ts";
import type { Vector3 } from "./voxelGrid.ts";

const NAME_BYTES = 40;

export type { VoxelFieldMesh, VoxelFieldPart } from "./voxelFieldTypes.ts";
import type { VoxelFieldPart } from "./voxelFieldTypes.ts";

/** The material names of a scene's precomputed terrain. */
export function readMaterialTable(source: GameFileSource, scene: string): string[] {
  const path = `Voxel/Const/${scene}/MaterialTable.bin`;
  if (!source.has(path)) {
    return [];
  }
  const data = source.readFile(path);
  const count = new DataView(data.buffer, data.byteOffset).getUint16(2, true);
  const names: string[] = [];
  for (let index = 0; index < count; index++) {
    const bytes = data.subarray(4 + index * NAME_BYTES, 4 + (index + 1) * NAME_BYTES);
    const end = bytes.indexOf(0);
    names.push(new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end)));
  }
  return names;
}

/**
 * The scene's MaterialTable with names added at its end: the materials already there keep their numbers (the precomputed
 * cells name them by number). Materials a scene does not list are not drawn with their own look (seen in game).
 */
export function extendMaterialTable(table: Uint8Array, added: readonly string[]): Uint8Array {
  const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
  const count = view.getUint16(2, true);
  if (table.length !== 4 + count * NAME_BYTES) {
    throw new Error(`a MaterialTable of ${table.length} bytes for ${count} names: not the expected layout.`);
  }
  if (count + added.length > 255) {
    throw new Error("a MaterialTable holds at most 255 materials (a cell names its material in one byte).");
  }
  const out = new Uint8Array(table.length + added.length * NAME_BYTES);
  out.set(table);
  const encoder = new TextEncoder();
  added.forEach((name, index) => {
    const bytes = encoder.encode(name);
    if (bytes.length >= NAME_BYTES) {
      throw new Error(`the material name "${name}" is too long for a MaterialTable.`);
    }
    out.set(bytes, table.length + index * NAME_BYTES);
  });
  new DataView(out.buffer).setUint16(2, count + added.length, true);
  return out;
}

/** A cell's density more than half full (densities go from 0 to 255). */
const HALF_FULL = 127;
/** The averaged amount given to a block that must stay inside (above the surface's one half). */
const KEPT_INSIDE = 0.6;

/** Meshes one field's cells (by material), averaged so that it keeps at most `maxSamples` samples. */
export function readVoxelFieldParts(
  source: GameFileSource,
  scene: string,
  id: string,
  materials: readonly string[],
  maxSamples: number,
): { parts: VoxelFieldPart[]; reduction: number; cellSize: number } {
  const folder = `Voxel/Const/${scene}/${id}/`;
  const info = source.readFile(`${folder}Info.bin`);
  const view = new DataView(info.buffer, info.byteOffset);
  if (info.length < 36 || view.getUint32(0, true) !== 0x5856) {
    throw new Error(`${folder}Info.bin is not a voxel field description.`);
  }
  const cells: Vector3 = [view.getUint32(12, true), view.getUint32(16, true), view.getUint32(20, true)];
  const cellSize = view.getFloat32(24, true);
  const chunks: Vector3 = [Math.ceil(cells[0] / 8), Math.ceil(cells[1] / 8), Math.ceil(cells[2] / 8)];
  const reduction = Math.max(1, Math.ceil(Math.cbrt((cells[0] * cells[1] * cells[2]) / maxSamples)));
  // The averaged grid, one empty sample of margin on every side so that the surface closes at the field's edges.
  const size: Vector3 = [Math.ceil(cells[0] / reduction) + 2, Math.ceil(cells[1] / reduction) + 2, Math.ceil(cells[2] / reduction) + 2];
  const sums = new Float32Array(size[0] * size[1] * size[2]);
  const best = new Uint8Array(sums.length);
  const material = new Uint8Array(sums.length);
  // The material of a block: the one most of its surface cells have (neither empty nor full: the full ones inside are
  // often the rock under a layer of grass), found by a running majority vote; a block without a winner keeps the
  // material of its densest cell.
  const candidate = new Uint8Array(sums.length);
  const votes = new Uint16Array(sums.length);
  const head = source.readFile(`${folder}vhead.bin`);
  const body = source.readFile(`${folder}vbody.bin`);
  const bodyView = new DataView(body.buffer, body.byteOffset);
  let offset = 0;
  const chunkCount = chunks[0] * chunks[1] * chunks[2];
  for (let index = 0; index < chunkCount; index++) {
    if ((((head[index >> 3] ?? 0) >> (7 - (index & 7))) & 1) === 0) {
      continue;
    }
    const length = bodyView.getUint32(offset, true);
    const chunk = decompressZstd(body.subarray(offset + 4, offset + 4 + length));
    offset += 4 + length;
    const stride = chunk.length / 512;
    const cx = (index % chunks[0]) * 8;
    const cy = (Math.floor(index / chunks[0]) % chunks[1]) * 8;
    const cz = Math.floor(index / (chunks[0] * chunks[1])) * 8;
    for (let cell = 0; cell < 512; cell++) {
      const x = cx + (cell & 7);
      const y = cy + ((cell >> 3) & 7);
      const z = cz + (cell >> 6);
      if (x >= cells[0] || y >= cells[1] || z >= cells[2]) {
        continue;
      }
      const density = chunk[cell * stride] ?? 0;
      if (density === 0) {
        continue;
      }
      const sample = ((Math.floor(z / reduction) + 1) * size[1] + Math.floor(y / reduction) + 1) * size[0] + Math.floor(x / reduction) + 1;
      sums[sample] = (sums[sample] ?? 0) + density;
      const cellMaterial = chunk[cell * stride + 1] ?? 0;
      if (density >= (best[sample] ?? 0)) {
        best[sample] = density;
        material[sample] = cellMaterial;
      }
      if (density < 255) {
        if (votes[sample] === 0) {
          candidate[sample] = cellMaterial;
          votes[sample] = 1;
        } else if (candidate[sample] === cellMaterial) {
          votes[sample] = (votes[sample] ?? 0) + 1;
        } else {
          votes[sample] = (votes[sample] ?? 1) - 1;
        }
      }
    }
  }
  for (let sample = 0; sample < material.length; sample++) {
    if ((votes[sample] ?? 0) > 0) {
      material[sample] = candidate[sample] ?? 0;
    }
  }
  const scale = 1 / (255 * reduction * reduction * reduction);
  for (let sample = 0; sample < sums.length; sample++) {
    sums[sample] = (sums[sample] ?? 0) * scale;
    // Averaged, a part thinner than a block (a ramp, a ledge) falls under the surface and vanishes, with whole
    // materials (Core, scenario 1: Soil065 in blocks of 4). A block holding a cell more than half full stays inside:
    // the thin parts keep at least one block (the game's own surface points still place the surface, see `readEdges`).
    if (reduction > 1 && (best[sample] ?? 0) > HALF_FULL && (sums[sample] ?? 0) <= KEPT_INSIDE) {
      sums[sample] = KEPT_INSIDE;
    }
  }
  const step = cellSize * reduction;
  const hermite = readEdges(source, folder, cells, chunks, cellSize, step, size);
  const mesh = buildSurfaceNet({ size, values: sums, origin: [-step / 2, -step / 2, -step / 2], step }, hermite ?? undefined);
  // Each triangle goes to the material of the sample nearest its middle (the block's material, see `candidate`).
  const buckets = new Map<number, number[]>();
  const { positions, indices } = mesh;
  for (let triangle = 0; triangle < indices.length; triangle += 3) {
    const middle = [0, 1, 2].map((axis) =>
      [0, 1, 2].reduce((sum, corner) => sum + (positions[(indices[triangle + corner] ?? 0) * 3 + axis] ?? 0), 0) / 3,
    );
    const at = middle.map((value, axis) => Math.min(size[axis as 0 | 1 | 2] - 1, Math.max(0, Math.round((value + step / 2) / step))));
    const nearest = (at[2]! * size[1] + at[1]!) * size[0] + at[0]!;
    let id = material[nearest] ?? 0;
    if (id === 0 || (votes[nearest] ?? 0) === 0) {
      // The nearest sample may be outside, or a full block inside (its material can be the rock under the grass):
      // the neighbour with the most surface votes tells the material, else the densest neighbour.
      let mostVotes = 0;
      let densest = 0;
      let densestId = id;
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const sample = ((at[2]! + dz) * size[1] + at[1]! + dy) * size[0] + at[0]! + dx;
        if ((votes[sample] ?? 0) > mostVotes) {
          mostVotes = votes[sample] ?? 0;
          id = material[sample] ?? 0;
        }
        if ((sums[sample] ?? 0) > densest) {
          densest = sums[sample] ?? 0;
          densestId = material[sample] ?? 0;
        }
      }
      if (mostVotes === 0 && id === 0) {
        id = densestId;
      }
    }
    const bucket = buckets.get(id) ?? [];
    bucket.push(indices[triangle] ?? 0, indices[triangle + 1] ?? 0, indices[triangle + 2] ?? 0);
    buckets.set(id, bucket);
  }
  const parts: VoxelFieldPart[] = [];
  for (const [id, used] of buckets) {
    const remap = new Map<number, number>();
    const partPositions: number[] = [];
    const partIndices = new Uint32Array(used.length);
    used.forEach((vertex, position) => {
      let mapped = remap.get(vertex);
      if (mapped === undefined) {
        mapped = remap.size;
        remap.set(vertex, mapped);
        partPositions.push(positions[vertex * 3] ?? 0, positions[vertex * 3 + 1] ?? 0, positions[vertex * 3 + 2] ?? 0);
      }
      partIndices[position] = mapped;
    });
    parts.push({ material: materials[id] ?? `Material${id}`, positions: new Float32Array(partPositions), indices: partIndices });
  }
  return { parts, reduction, cellSize };
}

/** Signed byte → −1…1. */
function signedUnit(byte: number): number {
  return (byte < 128 ? byte : byte - 256) / 127;
}

/**
 * The surface points and normals of a field (ehead.bin, ebody.bin), gathered by block of the averaged grid (`size`,
 * one sample of margin, blocks of `step` metres); null when the field has no edge files.
 */
function readEdges(
  source: GameFileSource,
  folder: string,
  cells: Vector3,
  chunks: Vector3,
  cellSize: number,
  step: number,
  size: Vector3,
): HermiteBlocks | null {
  if (!source.has(`${folder}ehead.bin`) || !source.has(`${folder}ebody.bin`)) {
    return null;
  }
  const head = source.readFile(`${folder}ehead.bin`);
  const body = source.readFile(`${folder}ebody.bin`);
  const view = new DataView(body.buffer, body.byteOffset);
  const blocks: Vector3 = [size[0] - 1, size[1] - 1, size[2] - 1];
  const hermite = new HermiteBlocks();
  const point: [number, number, number] = [0, 0, 0];
  const normal: [number, number, number] = [0, 0, 0];
  const chunkCount = chunks[0] * chunks[1] * chunks[2];
  let offset = 0;
  for (let index = 0; index < chunkCount && offset < body.length; index++) {
    if ((((head[index >> 3] ?? 0) >> (7 - (index & 7))) & 1) === 0) {
      continue;
    }
    const length = view.getUint32(offset, true);
    const chunk = decompressZstd(body.subarray(offset + 4, offset + 4 + length));
    offset += 4 + length;
    if (chunk.length < 512 * 9) {
      continue;
    }
    const cx = (index % chunks[0]) * 8;
    const cy = (Math.floor(index / chunks[0]) % chunks[1]) * 8;
    const cz = Math.floor(index / (chunks[0] * chunks[1])) * 8;
    for (let cell = 0; cell < 512; cell++) {
      const at = cell * 9;
      const cellAt: Vector3 = [cx + (cell & 7), cy + ((cell >> 3) & 7), cz + (cell >> 6)];
      if (cellAt[0] >= cells[0] || cellAt[1] >= cells[1] || cellAt[2] >= cells[2]) {
        continue;
      }
      for (let axis = 0; axis < 3; axis++) {
        const crossing = chunk[at + axis] ?? 0;
        if (crossing === 0) {
          continue;
        }
        const nx = signedUnit(chunk[at + 3 + axis * 2] ?? 0);
        const nz = signedUnit(chunk[at + 4 + axis * 2] ?? 0);
        const ny = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)) * ((crossing & 1) === 1 ? -1 : 1);
        const length3 = Math.hypot(nx, ny, nz) || 1;
        normal[0] = nx / length3;
        normal[1] = ny / length3;
        normal[2] = nz / length3;
        // A cell's sample is at its middle ((i + 0.5) cells); the crossing is that far along the edge.
        let block = 0;
        let stride = 1;
        let outside = false;
        for (let k = 0; k < 3; k++) {
          const along = (cellAt[k] ?? 0) + 0.5 + (k === axis ? (crossing >> 1) / 127 : 0);
          const position = along * cellSize;
          point[k as 0 | 1 | 2] = position;
          const b = Math.floor((position + step / 2) / step);
          if (b < 0 || b >= (blocks[k] ?? 0)) {
            outside = true;
          }
          block += b * stride;
          stride *= blocks[k] ?? 1;
        }
        if (!outside) {
          hermite.addPoint(block, point, normal);
        }
      }
    }
  }
  return hermite;
}
