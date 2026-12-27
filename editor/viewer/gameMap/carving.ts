/**
 * Finds which pieces of a map the erasers dig. An eraser is a voxel piece that takes the ground away where it goes
 * through other pieces.
 */

import { numberOfField } from "../../../core/formats/plainFields.ts";
import { placedBox, type Placement } from "../../../core/geometry/affine.ts";
import { type Box, boxesOverlap } from "../../../core/geometry/box.ts";
import type { SceneObject } from "./mapTypes.ts";

/** The class of the pieces that DK breaks into fragments. In the game, the erasers do not dig them. */
const NEVER_DUG_CLASS = "VoxelBreakFragmentMapParts";

/** A piece and where it is. */
export interface PlacedPiece {
  readonly piece: string;
  readonly placement: Placement;
}

/** A piece, and the erasers that dig it. */
export interface CarvedPiece extends PlacedPiece {
  readonly erasers: readonly PlacedPiece[];
}

/** An object with a piece, and its box in the map. */
interface BoxedObject {
  readonly object: SceneObject;
  readonly placed: PlacedPiece;
  readonly box: Box;
  readonly priority: number;
}

export interface Carving {
  /** The objects of the map. Each one knows its erasers. */
  readonly objects: readonly SceneObject[];
  /** The pieces that are dug, by the Id of their object. */
  readonly carved: ReadonlyMap<string, CarvedPiece>;
}

/**
 * `boxOf` gives the box of a piece before it is placed. It gives null when the piece cannot be read: nothing then digs
 * it.
 */
export function findCarving(objects: readonly SceneObject[], boxOf: (piece: string) => Box | null): Carving {
  const erasers = objects.flatMap((object) => (object.isEraser ? withBox(object, boxOf) : []));
  const carved = new Map<string, CarvedPiece>();
  if (erasers.length === 0) {
    return { objects, carved };
  }
  const withErasers = objects.map((object) => {
    const [piece] = canBeDug(object) ? withBox(object, boxOf) : [];
    const digging = piece === undefined ? [] : erasers.filter((eraser) => digs(eraser, piece));
    if (piece === undefined || digging.length === 0) {
      return object;
    }
    carved.set(object.id, { ...piece.placed, erasers: digging.map(({ placed }) => placed) });
    return { ...object, carvedBy: digging.map((eraser) => eraser.object.id) };
  });
  return { objects: withErasers, carved };
}

/** An empty list when the object has no piece, or when its piece has no box. */
function withBox(object: SceneObject, boxOf: (piece: string) => Box | null): BoxedObject[] {
  const { pieceGeometry: piece, position, rotation, scale, fields } = object;
  const box = piece === null ? null : boxOf(piece);
  if (piece === null || box === null) {
    return [];
  }
  const placement = { position, rotation, scale };
  return [{ object, placed: { piece, placement }, box: placedBox(box, placement), priority: numberOfField(fields, "Priority") ?? 0 }];
}

function canBeDug({ isEraser, className }: SceneObject): boolean {
  return !isEraser && className !== NEVER_DUG_CLASS;
}

/**
 * An eraser digs the pieces that have a lower priority than its own. The game does not write this rule anywhere: it is
 * the one that gives the same maps as in the game. With another rule, the start of the map "Core" would have no ground.
 */
function digs(eraser: BoxedObject, piece: BoxedObject): boolean {
  return piece.priority < eraser.priority && boxesOverlap(piece.box, eraser.box);
}
