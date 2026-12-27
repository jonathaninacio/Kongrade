/**
 * Where the surface of the ground goes through the edges of the cells.
 *
 * A cell has three edges: one to the next cell along X, one along Y and one along Z. For each edge, the file says where
 * the surface crosses it, and the direction that the surface looks to there.
 */

import type { AxisIndex, Vector3 } from "../../geometry/vector3.ts";

/** The bytes of a cell: one byte for each edge, then two for each direction. */
export const EDGE_CELL_SIZE = 9;
const DIRECTIONS = 3;
const DIRECTION_SIZE = 2;

/**
 * The place on the edge is a number from 0 to 127. It is in the seven highest bits of its byte. The lowest bit is 1
 * when the surface looks down.
 */
const PLACE_STEPS = 127;
const LOOKS_DOWN = 1;
/** The byte of an edge that the surface does not cross. */
export const NO_CROSSING = 0;
/** A direction is stored as X and Z, from -127 to 127. Its length is 1, so Y can be worked out. */
const DIRECTION_STEPS = 127;

/** The first byte of the direction at an edge. */
function directionAt(cellAt: number, axis: AxisIndex): number {
  return cellAt + DIRECTIONS + axis * DIRECTION_SIZE;
}

function toSignedByte(value: number): number {
  return Math.round(Math.max(-1, Math.min(1, value)) * DIRECTION_STEPS) & 0xff;
}

function fromSignedByte(byte: number): number {
  return (byte < 128 ? byte : byte - 256) / DIRECTION_STEPS;
}

/** Where the surface crosses an edge: 0 at the start of the edge, 1 at its end. */
export function placeOnEdge(crossing: number): number {
  return (crossing >> 1) / PLACE_STEPS;
}

/**
 * The byte of a crossing. A place too near the start of the edge is moved a little, because 0 says that there is no
 * crossing.
 */
function crossingByte(place: number, looksDown: number): number {
  return (Math.max(1, Math.min(PLACE_STEPS, Math.round(place * PLACE_STEPS))) << 1) | looksDown;
}

/** The direction that the surface looks to, where it crosses an edge. Its length is 1. */
export function readDirection(chunk: Uint8Array, cellAt: number, axis: AxisIndex): Vector3 {
  const at = directionAt(cellAt, axis);
  const x = fromSignedByte(chunk[at] ?? 0);
  const z = fromSignedByte(chunk[at + 1] ?? 0);
  const looksDown = ((chunk[cellAt + axis] ?? 0) & LOOKS_DOWN) === LOOKS_DOWN;
  const y = Math.sqrt(Math.max(0, 1 - x * x - z * z)) * (looksDown ? -1 : 1);
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

export function writeCrossing(chunk: Uint8Array, cellAt: number, axis: AxisIndex, place: number, direction: Vector3): void {
  chunk[cellAt + axis] = crossingByte(place, direction[1] < 0 ? LOOKS_DOWN : 0);
  chunk[directionAt(cellAt, axis)] = toSignedByte(direction[0]);
  chunk[directionAt(cellAt, axis) + 1] = toSignedByte(direction[2]);
}

/** Moves a crossing along its edge. The surface keeps its direction. */
export function moveCrossing(chunk: Uint8Array, cellAt: number, axis: AxisIndex, place: number): void {
  chunk[cellAt + axis] = crossingByte(place, (chunk[cellAt + axis] ?? 0) & LOOKS_DOWN);
}

export function removeCrossing(chunk: Uint8Array, cellAt: number, axis: AxisIndex): void {
  chunk[cellAt + axis] = NO_CROSSING;
  chunk.fill(0, directionAt(cellAt, axis), directionAt(cellAt, axis) + DIRECTION_SIZE);
}
