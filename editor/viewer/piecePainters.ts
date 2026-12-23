/**
 * The rains that paint a voxel piece, for its Properties (View and Create): those whose area reaches the piece's box
 * and that land on one of its materials (or on any), or on one that another of them leaves (a soil rain on the grass
 * a grass rain paints on the rock). The boxes are compared in the map's frame, each made upright
 * around its turned corners: a rain near a corner of a turned piece can be listed without touching it.
 *
 * Plain data, without dependencies on the window: the window gives the piece's own box (from its mesh) and the rains.
 */

import { affineOf, applyAffine, type Placement } from "../../core/voxel/carve.ts";
import type { DecorArea } from "../../core/voxel/rainfallAreas.ts";
import type { Vector3 } from "../../core/voxel/voxelGrid.ts";

/** A box in the map's frame, upright. */
export interface UprightBox {
  readonly min: Vector3;
  readonly max: Vector3;
}

/** A rain that may paint a piece: who it is, its area, the material it lands on (null: any) and the one it leaves. */
export interface PainterCandidate<T> {
  readonly rain: T;
  readonly area: DecorArea;
  readonly target: string | null;
  readonly material: string | null;
}

function uprightAround(corners: readonly Vector3[]): UprightBox {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const corner of corners) {
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], corner[axis]);
      max[axis] = Math.max(max[axis], corner[axis]);
    }
  }
  return { min, max };
}

function cornersOf(low: Vector3, high: Vector3): Vector3[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].map((bits) => [bits & 1 ? high[0] : low[0], bits & 2 ? high[1] : low[1], bits & 4 ? high[2] : low[2]]);
}

/** A piece's box in the map: its own box (in its frame) placed. */
export function placedPieceBox(own: UprightBox, placement: Placement): UprightBox {
  const toMap = affineOf(placement);
  return uprightAround(cornersOf(own.min, own.max).map((corner) => applyAffine(toMap, corner)));
}

/** A rain's area in the map: a box 10 × Scale centred on its Translate, or a cylinder standing on it, turned. */
export function areaBox(area: DecorArea): UprightBox {
  const half: Vector3 = [5 * Math.abs(area.scale[0]), 5 * Math.abs(area.scale[1]), 5 * Math.abs(area.scale[2])];
  const low: Vector3 = area.model === "AreaCylinderBase" ? [-half[0], 0, -half[2]] : [-half[0], -half[1], -half[2]];
  const high: Vector3 = area.model === "AreaCylinderBase" ? [half[0], 2 * half[1], half[2]] : half;
  const toMap = affineOf({ position: area.center, rotation: area.rotation, scale: [1, 1, 1] });
  return uprightAround(cornersOf(low, high).map((corner) => applyAffine(toMap, corner)));
}

function overlap(a: UprightBox, b: UprightBox): boolean {
  return [0, 1, 2].every((axis) => (a.min[axis] ?? 0) <= (b.max[axis] ?? 0) && (b.min[axis] ?? 0) <= (a.max[axis] ?? 0));
}

/** The rains, among `candidates`, that may paint a piece in `box` holding `materials` (its slots), in their order. */
export function paintersOf<T>(box: UprightBox, materials: readonly string[], candidates: readonly PainterCandidate<T>[]): T[] {
  const near = candidates.filter(({ area }) => overlap(box, areaBox(area)));
  const held = new Set(materials);
  const found = new Set<PainterCandidate<T>>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const candidate of near) {
      if (!found.has(candidate) && (candidate.target === null || held.has(candidate.target))) {
        found.add(candidate);
        if (candidate.material !== null) {
          held.add(candidate.material);
        }
        grew = true;
      }
    }
  }
  return near.filter((candidate) => found.has(candidate)).map(({ rain }) => rain);
}
