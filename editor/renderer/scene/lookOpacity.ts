/**
 * How visible each kind of drawing is: in its own mode, and in the others.
 */

import { THEME_3D } from "../theme.ts";
import { TARGET_OPACITY } from "./recycleDrawing.ts";

/** What a mod adds has a colour of its own, and shines a little in it. */
export const ADDED_COLOR = THEME_3D.added;
export const ADDED_GLOW = 0.22;

/** How opaque each kind of drawing is: "active" in its own mode, "other" in the other modes. */
export const OPACITY = {
  piece: { active: 1, other: 0.3 },
  marker: { active: 1, other: 0.15 },
  boxFill: { active: 0.12, other: 0.03 },
  boxEdge: { active: 0.9, other: 0.12 },
  // The second box of a Recycle voxel. The first one is a marker.
  recycleTarget: { active: TARGET_OPACITY, other: 0.1 },
} as const;
export type Look = keyof typeof OPACITY;
