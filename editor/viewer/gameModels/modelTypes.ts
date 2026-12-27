/**
 * The shapes and the textures of the objects of the game, as the window receives them. These are plain data, so they
 * can go from the main program to the window.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";

/**
 * What an object looks like. At most one of the first three is not null. When the three are null, the window draws a
 * simple marker.
 */
export interface ElementShape {
  /** The name of its voxel piece. */
  readonly pieceGeometry: string | null;
  readonly piecePrimitive: PiecePrimitive | null;
  /** The name of its 3D model. */
  readonly modelName: string | null;
  /**
   * True: it is a character made of voxels. Its model is only a skeleton, and `buildVoxelNpcModel.ts` makes the rest.
   */
  readonly voxelNpc?: boolean;
}

/** A piece of ground that has no file: a cube or a cylinder, one unit wide, stretched by the object. */
export interface PiecePrimitive {
  readonly kind: "cube" | "cylinder";
  /** Its material, such as "Crystal_Type_01". */
  readonly slot: string;
}

/** Triangles. Three numbers of `positions` are a point, and three numbers of `indices` are a triangle. */
export interface PieceMeshMaterial {
  /** The material, such as "Rock_Type_00". */
  readonly name: string;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

export interface PieceMeshData {
  readonly geometry: string;
  readonly materials: readonly PieceMeshMaterial[];
  /** How many voxels are drawn as one, on each axis. It is 1 when the piece has all its details. */
  readonly reduction: number;
  /** Why the piece, or a part of it, cannot be shown. Null: all of it is shown. */
  readonly problem: string | null;
}

/** A piece of the mod in the preview of Bake, after its rains. */
export interface PreviewPieceMesh extends PieceMeshData {
  readonly placementId: string;
  /** How many drops fell, and how many of them touched the piece. */
  readonly drops: number;
  readonly hits: number;
}

/** A part of a 3D model, with one material. */
export interface ObjectModelPart {
  readonly shape: string;
  readonly material: string;
  readonly positions: Float32Array;
  readonly normals: Float32Array | null;
  /** Two numbers for each point. */
  readonly textureCoordinates: Float32Array | null;
  /** The name of the texture of its colours. */
  readonly colorTexture: string | null;
  /** The name of the texture that says what can be seen through. */
  readonly opacityTexture: string | null;
  /** "translucent" is blended with what is behind. "custom" is for the skies and the special effects. */
  readonly renderMode: "opaque" | "translucent" | "custom";
  /** The faces that are drawn. */
  readonly faces: "front" | "back" | "both";
  /**
   * True: the part looks like a material of the ground. The object says which one, in "MaterialType" and
   * "MaterialTypeSlotId".
   */
  readonly terrainMaterial: boolean;
  /** The material of the ground that the part always has, whatever the object says. */
  readonly gameMaterial: string | null;
  readonly indices: Uint32Array;
}

export interface ObjectModelData {
  readonly name: string;
  readonly parts: readonly ObjectModelPart[];
  /** Why the model cannot be shown. Null: it is shown. */
  readonly problem: string | null;
}

/** What `ElementShape` is found from: an element of the catalogue. */
export interface ShapeRequest {
  readonly list: string;
  readonly className: string;
  readonly unitName: string;
  /** Its fields, as a patch writes them. */
  readonly fields: JsonObject;
}

/** What the elements of a card of the catalogue look like, in the map that they come from. */
export interface AssetShapes {
  readonly shapes: readonly ElementShape[];
  readonly materialPresets: VoxelMaterialPresets;
  /** The palettes of the map, by their key there: { "Default": "RaceLevel00" }. */
  readonly paletteKeys: Readonly<Record<string, string>>;
}

/** A texture that the graphics card reads as it is (BC7). The first level is the largest one. */
export interface CompressedTexture {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly levels: readonly Uint8Array[];
}

/** A texture with four numbers for each pixel: red, green, blue and opacity. */
export interface DecodedTexture {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}
