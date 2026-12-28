/**
 * The operations that add pieces made of voxels, after they have been read and checked.
 */

import type { Vector3 } from "../geometry/vector3.ts";
import type { RainfallPaint } from "../voxel/rain/rainfallAreas.ts";
import type { Shape } from "../voxel/shapes.ts";
import type { Solid } from "../voxel/solids/solidTypes.ts";
import type { FieldChange, ScenarioSelection } from "./bnzonTypes.ts";

/**
 * A 3D model of the package: an STL file of its "assets/" folder, and the material slot that it is made of
 * ("Rock_Type_00").
 */
export interface ModelFile {
  readonly file: string;
  readonly material: string;
}

/** A block of a patch. A "model" block names its files. The patcher reads their triangles from the package. */
export type PatchSolid = Omit<Solid, "mesh"> & { readonly model?: readonly ModelFile[] | undefined };

/** How a piece is turned and stretched, and the rains that are painted on it. */
interface TurnedPiece {
  readonly rotation: Vector3;
  readonly scale: Vector3;
  readonly rainfalls: readonly RainfallPaint[];
}

/** Simple shapes that the patch writes. */
export interface ShapesSource {
  readonly kind: "shapes";
  readonly shapes: readonly Shape[];
}

/** Voxel files that the author made with other tools: two archives of the "assets/" folder. */
export interface AssetSource {
  readonly kind: "asset";
  /** The archive that describes the piece. */
  readonly geometry: string;
  /** The archive of its voxels. */
  readonly voxelData: string;
}

/**
 * A piece of the game, which the patcher reads from the player's own game.
 *
 * The game never paints a rain on a piece that a mod adds. So the patcher paints the rains itself.
 */
export interface DerivedSource extends TurnedPiece {
  readonly kind: "derived";
  readonly piece: string;
  /** The size of a cell when the piece is made again on a larger grid, which is lighter. Null: the grid of the game. */
  readonly cellSize: number | null;
  /** The material slot that replaces each slot of the piece, before the rains ("Rock_Type_00" → "Grass_Type_01"). */
  readonly materials: Readonly<Record<string, string>>;
}

/**
 * 3D models of the author, made into voxels on a grid of `cellSize` metres. The editor's Voxelize environment writes
 * them.
 */
export interface ModelSource extends TurnedPiece {
  readonly kind: "model";
  readonly elements: readonly ModelFile[];
  readonly cellSize: number;
}

/**
 * Write, Erase and Dig blocks, made into voxels on a grid of `cellSize` metres. The Write blocks are joined, and the
 * other ones cut them.
 */
export interface SolidsSource extends TurnedPiece {
  readonly kind: "solids";
  readonly solids: readonly PatchSolid[];
  readonly cellSize: number;
}

/** What a piece is made of. The patcher builds its voxels on the player's computer. */
export type VoxelPieceSource = ShapesSource | AssetSource | DerivedSource | ModelSource | SolidsSource;

/** True for a source that has its own turn. The `rotationY` of its piece is then 0. */
export function isTurnedSource(source: VoxelPieceSource): source is DerivedSource | ModelSource | SolidsSource {
  return source.kind === "derived" || source.kind === "model" || source.kind === "solids";
}

/** An object of the game that a new object takes its settings from. */
export interface ObjectModel {
  readonly map: string;
  readonly objectId: string;
  /**
   * The links of that object that the new one keeps, such as the next point of a piece that moves ("KeyMoveNext"). What
   * they hold stays at the same place.
   */
  readonly keepLinks: readonly string[];
}

/** Adds a piece made of voxels. */
export interface AddVoxelPieceOperation {
  readonly operation: "addVoxelPiece";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  /** The name of its files: letters, digits and "_". It cannot be the name of a piece of the game. */
  readonly name: string;
  /** Its type in the game, which goes with the size of its cells, such as "MapObjDefault80cm". */
  readonly partsType: string;
  /** The piece of the game whose actor it copies. Null: the first piece of the map that has one. */
  readonly baseActor: string | null;
  /**
   * An object of the game that it takes its actor and its settings from, for a piece that breaks or that moves. Null:
   * the piece is a part of the ground, and the save keeps its holes.
   */
  readonly objectModel: ObjectModel | null;
  /** Where 0, 0, 0 of the piece goes in the map. */
  readonly position: Vector3;
  /** Its turn around the vertical, in degrees. */
  readonly rotationY: number;
  readonly idSeed: string;
  readonly source: VoxelPieceSource;
  /** The note of the author in the map. Null: a note with its name. */
  readonly comment: string | null;
  /**
   * The palette that its materials come from, by its name in the game ("MeltLevel00"). Absent: the one of the piece
   * that it copies.
   *
   * The patcher adds the palette to the map. A map can only have a few: beyond that, the game stops while it loads, so
   * the patcher refuses the mod.
   */
  readonly palette?: string | undefined;
  /** True: without the decor that the game puts on some pieces, such as tufts of grass. */
  readonly removeActorDecor?: boolean | undefined;
  readonly set: readonly FieldChange[];
}

/**
 * Adds shapes to the ground of a map, in the voxels that the game loads with it. The shapes are in the places of the
 * map. Their material is one that the map already has, such as "BaseRock026".
 */
export interface BakeVoxelShapesOperation {
  readonly operation: "bakeVoxelShapes";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  readonly shapes: readonly Shape[];
}
