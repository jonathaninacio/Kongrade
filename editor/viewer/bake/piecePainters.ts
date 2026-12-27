/**
 * The rains that change a piece of ground. The Properties list them.
 *
 * A rain changes a piece when its area touches the box of the piece, and when it falls on one of its materials. A rain
 * can also fall on a material that another rain left there. The boxes go along the axes of the map, so a rain near the
 * corner of a turned piece can be in the list by mistake.
 */

import { placedBox, type Placement } from "../../../core/geometry/affine.ts";
import { type Box, boxesOverlap } from "../../../core/geometry/box.ts";
import { areaBounds, type DecorArea } from "../../../core/voxel/rain/rainfallAreas.ts";

/** A rain that can change a piece. */
export interface PainterCandidate<Rain> {
  readonly rain: Rain;
  readonly area: DecorArea;
  /** The material that the rain falls on. Null: all of them. */
  readonly target: string | null;
  /** The material that the rain leaves. Null: none. */
  readonly material: string | null;
}

/** The box of the area of a rain, on the map. */
export function areaBox(area: DecorArea): Box {
  const placement: Placement = { position: area.center, rotation: area.rotation, scale: [1, 1, 1] };
  return placedBox(areaBounds(area), placement);
}

/** The rains that change a piece. `box` is on the map, and `slots` are the materials of the piece. */
export function paintersOf<Rain>(box: Box, slots: readonly string[], candidates: readonly PainterCandidate<Rain>[]): Rain[] {
  const near = candidates.filter(({ area }) => boxesOverlap(box, areaBox(area)));
  const materials = new Set(slots);
  const painters = new Set<PainterCandidate<Rain>>();
  const nextPainter = (): PainterCandidate<Rain> | undefined =>
    near.find((candidate) => !painters.has(candidate) && (candidate.target === null || materials.has(candidate.target)));
  // Each rain can leave a material that the next one falls on.
  for (let painter = nextPainter(); painter !== undefined; painter = nextPainter()) {
    painters.add(painter);
    if (painter.material !== null) {
      materials.add(painter.material);
    }
  }
  return near.filter((candidate) => painters.has(candidate)).map(({ rain }) => rain);
}
