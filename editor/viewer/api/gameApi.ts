/**
 * What the window asks of the game: its maps, its models, its materials, its characters and its texts.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import type { GameWorld } from "../../../core/game/gameWorldTypes.ts";
import type { EnvironmentMoods, MoodValues } from "../../../core/game/moodSettings.ts";
import type { DecorCount, MaterialDecor } from "../../../core/voxel/decor/decorTypes.ts";
import type { VoxelFieldMesh } from "../../../core/voxel/ground/groundMeshTypes.ts";
import type { VoxelMaterialLook, VoxelMaterialPresets, VoxelMaterialSheet } from "../../../core/voxel/materials/materialTypes.ts";
import type { DecorArea } from "../../../core/voxel/rain/rainfallAreas.ts";
import type { PreviewJob } from "../bake/previewJobs.ts";
import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import type { GameNpc } from "../characters/gameNpcList.ts";
import type { TextsOfGame } from "../characters/textsOfGame.ts";
import type { CapturedResources, ResourceOwner } from "../gameMap/captureResourceTypes.ts";
import type { SceneData, SinkholeShape } from "../gameMap/mapTypes.ts";
import type { ModifierTerrainPart } from "../gameMap/modifierTerrain.ts";
import type { HeightRange, Sublayer } from "../gameMap/sublayers.ts";
import type {
  AssetShapes,
  CompressedTexture,
  DecodedTexture,
  ObjectModelData,
  PieceMeshData,
  PreviewPieceMesh,
  ShapeRequest,
} from "../gameModels/modelTypes.ts";
import type { NpcPoseData } from "../gameModels/npcPoseData.ts";
import type { GameNameKind } from "../texts/gameName.ts";

/** The map to open, with a mod or without one. */
export interface OpenSceneRequest {
  readonly stage: string;
  readonly scenario: number;
  /** The file of a mod. Null: no file. */
  readonly patchPath: string | null;
  /** Or the text of a patch, for the mod that is being made. */
  readonly patchText?: string | null;
}

/** The maps. The requests without the name of a map are about the map that is open. */
export interface MapApi {
  /** All the maps of the game, the layers first. */
  worlds(): Promise<GameWorld[]>;
  /** The sublayers of a map that is not open. */
  sublayers(stage: string, scenario: number): Promise<Sublayer[]>;
  openScene(request: OpenSceneRequest): Promise<SceneData>;
  sinkholes(): Promise<readonly SinkholeShape[]>;
  /** The ground that is already made. With `heights`, only what is between them. */
  voxelFields(heights: HeightRange | null): Promise<VoxelFieldMesh[]>;
  /** The ground that the shapes of the map make. */
  modifierTerrain(): Promise<ModifierTerrainPart[]>;
  /**
   * What these objects need to work in another map. `objects` has the ones that the map has in its lists, as the game
   * writes them.
   */
  captureResources(owners: readonly ResourceOwner[]): Promise<{ resources: CapturedResources; objects: JsonObject }>;
  /** The palettes of a scenario, by their key there. */
  scenePalettes(stage: string, scenario: number): Promise<Record<string, string>>;
  /**
   * The plants and the stones of the game in an area, the most frequent first. Null: the game has none for this
   * scenario.
   */
  decorUnder(stage: string, scenario: number, area: DecorArea): Promise<DecorCount | null>;
}

/** The models and the pieces of ground. */
export interface ShapeApi {
  pieceMesh(geometry: string): Promise<PieceMeshData>;
  /** A piece of the open map, without what the erasers dig. */
  carvedPieceMesh(objectId: string): Promise<PieceMeshData>;
  /** The size of the file of a piece made again with voxels of `cellSize` metres, in bytes. */
  pieceFileSize(piece: string, cellSize: number): Promise<number>;
  /** `level` is the level of detail. 0 has the most details. */
  objectModel(name: string, level: number): Promise<ObjectModelData>;
  /** Donkey Kong as he waits, to show how large something is beside him. */
  donkeyKong(): Promise<ObjectModelData>;
  /** A character made of voxels, as it looks in a map. */
  voxelNpcModel(actor: string, stage: string): Promise<ObjectModelData>;
  assetShapes(stage: string, scenario: number, elements: readonly ShapeRequest[]): Promise<AssetShapes>;
  /** The pieces of the mod after their rains, to look at them. Nothing is written. */
  terrainPreview(jobs: readonly PreviewJob[]): Promise<PreviewPieceMesh[]>;
  /** Tells how much of the preview is made, from 0 to 1. */
  onBakeProgress(listener: (share: number) => void): void;
}

export interface MaterialApi {
  voxelMaterialLook(material: string): Promise<VoxelMaterialLook>;
  voxelMaterialSheet(material: string): Promise<VoxelMaterialSheet>;
  /** The plants and the stones that the game puts on a material. */
  materialDecor(material: string): Promise<MaterialDecor>;
  /** All the palettes of the game, by their name. */
  voxelPalettes(): Promise<VoxelMaterialPresets>;
  /** The materials that DK eats. */
  edibleMaterials(): Promise<readonly string[]>;
  /** Null: the texture cannot be read. */
  colorTexture(texture: string): Promise<DecodedTexture | null>;
  /** The texture of the bumps of a material. Null: it cannot be read. */
  voxelPackedTexture(texture: string): Promise<CompressedTexture | null>;
  /** The moods of the game, by level. */
  environmentMoods(): Promise<readonly EnvironmentMoods[]>;
  /** The settings of a mood of the game, by the hash of their name. */
  moodValues(environment: string, profile: string): Promise<MoodValues>;
}

/** The characters, and the names of the bananas and of the checkpoints. */
export interface CharacterApi {
  /** The cards of the characters of the game that are kept on this computer. */
  keptGameNpcs(): Promise<CatalogueAsset[]>;
  keepGameNpcs(assets: readonly CatalogueAsset[]): Promise<void>;
  /** Null: the game of the user does not have this character. */
  gameNpc(unit: string): Promise<GameNpc | null>;
  npcTexts(stage: string, npcId: string): Promise<TextsOfGame>;
  gameNameTexts(stage: string, id: string, field: GameNameKind["field"]): Promise<TextsOfGame>;
  /** The skeleton of a character during an animation. `animation` null: the one it has when it waits. */
  npcPose(actor: string, waitAnim: number | null, animation: string | null): Promise<NpcPoseData>;
}

export type GameApi = MapApi & ShapeApi & MaterialApi & CharacterApi;
