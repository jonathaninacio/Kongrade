/**
 * The shapes of a rain's area that the painter knows (core/voxel/rainfallPaint.ts), by the game's model name (10 units
 * across per unit of scale, as the editor draws areas): "AreaCubeCenter", a box centred on Translate;
 * "AreaCylinderBase", an upright cylinder (an ellipse when Scale.X and Scale.Z differ) standing on Translate.
 * With the description of a rain to paint. Apart from the painter, without its dependencies: the window reads it too
 * (editor/viewer/terrainPreview.ts).
 */
import type { Vector3 } from "./voxelGrid.ts";

export const RAINFALL_AREA_MODELS = ["AreaCubeCenter", "AreaCylinderBase"] as const;
export type RainfallAreaModel = (typeof RAINFALL_AREA_MODELS)[number];

/** A rain's target that is any material the drops land on (every material but the rain's own). */
export const ANY_MATERIAL = "*";

/** An area as the painter takes it: 10 × Scale across, turned by Rotate (degrees); the decor in it is counted (core/voxel/placedDecor.ts). */
export interface DecorArea {
  readonly model: RainfallAreaModel;
  readonly center: Vector3;
  readonly rotation: Vector3;
  readonly scale: Vector3;
}

/** A rain to paint, in the map's frame. */
export interface RainfallPaint {
  /** The area: its model, Translate, Rotate (degrees) and Scale (the shape is 10 × Scale). */
  readonly model: RainfallAreaModel;
  readonly center: Vector3;
  readonly rotation: Vector3;
  readonly scale: Vector3;
  /**
   * The paint: a material slot ("Grass_Type_00"), put on the cells of the `target` slot ("Rock_Type_00"), or of every
   * other material when the target is `ANY_MATERIAL` (the game's "Invalid" target: Create's custom rain, "Any material").
   */
  readonly material: string;
  readonly target: string;
  /**
   * The steepest surface (degrees from flat) the drops leave their shape on: 90 up to walls, 180 ceilings too; absent:
   * the painter's own (`MAXIMUM_SLOPE`). The game's "EditThresholdDegree".
   */
  readonly slopeLimit?: number;
  readonly shapeWidth: number;
  readonly shapeHeight: number;
  readonly shapeWidthRandomRange: number;
  readonly shapeHeightRandomRange: number;
  readonly interval: number;
  readonly intervalRandomRange: number;
  /** Fixes the random series (the drops' places and sizes): the same seed paints the same way. */
  readonly seed: string;
  /**
   * How deep (map metres) each drop digs, 0 or absent for none. A digging drop takes away, from every material, the
   * ground around where it hit, the drops' wears adding up and levelling off at `digDepth`, smoothed (a trough, as
   * running water would leave, `erodeTop`), then lines the new ground, to the shape's half height under it, with its
   * `material`, whatever material is there.
   * The game's soil rains dig like this in its precomputed terrain
   * (the rain "Soil 0 on Soil 2" leaves a hollow 0.5 to 0.75 m deep); what in the rain's settings makes it
   * dig is not known, so it is given here.
   */
  readonly digDepth?: number;
  /**
   * True: each drop leaves its shape ON the surface, in the empty space above it, and the surface stays whole under
   * it (a coat laid on top); absent or false: the drop turns the target's cells into the material (the game's painting).
   * For a material that is not solid (FreshSnow: "DualContouringType" DisableForce, "PhysicsLayerFilter" Overlap), the
   * painting leaves a hollow (seen in game): it has to be laid on top. Its own invention: no field
   * of the game's rains is known to do this.
   */
  readonly onTop?: boolean;
}

/**
 * How many cells `paintRainfalls` grows a piece by on every side, for its rains laid on top (0: none): each one's
 * thickest coat added up, in the piece's cells (its smallest scale making them thickest).
 */
export function rainGrowthCells(rains: readonly RainfallPaint[], cellSize: number, scale: readonly number[] = [1, 1, 1]): number {
  const smallest = Math.min(...scale.map(Math.abs)) || 1;
  const thickest = rains.filter((rain) => rain.onTop === true).reduce((sum, rain) => sum + (rain.shapeHeight + rain.shapeHeightRandomRange / 2) / 2, 0);
  return thickest > 0 ? Math.ceil(thickest / smallest / cellSize) + 1 : 0;
}
