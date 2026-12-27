/**
 * The materials of the ground of the game. They are the same for all the maps, so most are read once, then kept.
 */

import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { remember } from "../../../core/remember.ts";
import { decorOf, readDecorPlacements } from "../../../core/voxel/decor/decorSettings.ts";
import type { DecorCount, MaterialDecor, MaterialDecorPlacement } from "../../../core/voxel/decor/decorTypes.ts";
import { decorInArea, type PlacedDecor, placedDecorOf } from "../../../core/voxel/decor/placedDecor.ts";
import { readVoxelMaterialLook } from "../../../core/voxel/materials/materialLook.ts";
import { readEdibleMaterials, readVoxelMaterialSheet } from "../../../core/voxel/materials/materialSheet.ts";
import type { VoxelMaterialLook, VoxelMaterialPresets, VoxelMaterialSheet } from "../../../core/voxel/materials/materialTypes.ts";
import { readAllVoxelMaterialPresets, readScenePaletteKeys, readVoxelMaterialPresets } from "../../../core/voxel/materials/palettes.ts";
import type { DecorArea } from "../../../core/voxel/rain/rainfallAreas.ts";
import type { CompressedTexture, DecodedTexture } from "../gameModels/modelTypes.ts";
import { decodeColorTexture, readBc7Texture } from "../materials/gameTextures.ts";

export class GameMaterials {
  readonly #game: GameFileSource;
  readonly #looks = new Map<string, VoxelMaterialLook>();
  #decorPlacements: MaterialDecorPlacement[] | null = null;
  /** The decor of the last map that was asked for. Only one is kept, because it can take 30 MB. */
  #placedDecor: { readonly map: string; readonly decor: PlacedDecor | null } | null = null;
  #palettes: VoxelMaterialPresets | null = null;
  #edible: readonly string[] | null = null;

  constructor(game: GameFileSource) {
    this.#game = game;
  }

  lookOf(material: string): VoxelMaterialLook {
    return remember(this.#looks, material, () => readVoxelMaterialLook(this.#game, material));
  }

  sheetOf(material: string): VoxelMaterialSheet {
    return readVoxelMaterialSheet(this.#game, material);
  }

  /** The plants and the stones that the game puts on a material. */
  decorOf(material: string): MaterialDecor {
    this.#decorPlacements ??= readDecorPlacements(this.#game);
    return decorOf(this.#decorPlacements, material);
  }

  /**
   * The plants and the stones that the game puts in an area of a map. Null: the game does not say them for this map.
   */
  decorUnder(stage: string, scenario: number, area: DecorArea): DecorCount | null {
    const map = `${stage}/${scenario}`;
    if (this.#placedDecor?.map !== map) {
      this.#placedDecor = { map, decor: placedDecorOf(this.#game, stage, scenario) };
    }
    const { decor } = this.#placedDecor;
    return decor === null ? null : decorInArea(decor, area);
  }

  /** The materials of all the palettes of the game that DK eats. */
  edible(): readonly string[] {
    this.#edible ??= readEdibleMaterials(this.#game, Object.values(this.palettes()).flatMap((palette) => Object.values(palette).flat()));
    return this.#edible;
  }

  /** All the palettes of the game, by their name. */
  palettes(): VoxelMaterialPresets {
    this.#palettes ??= readAllVoxelMaterialPresets(this.#game);
    return this.#palettes;
  }

  /** The names of the palettes of a map, by their key there. It is empty when they cannot be read. */
  paletteKeysOf(stage: string, scenario: number): Record<string, string> {
    return orEmpty(() => readScenePaletteKeys(this.#game, stage, scenario));
  }

  /** The palettes of a map, by their key there. It is empty when they cannot be read. */
  presetsOf(stage: string, scenario: number): VoxelMaterialPresets {
    return orEmpty(() => readVoxelMaterialPresets(this.#game, stage, scenario));
  }

  /** The texture of the bumps of a material. It has the level `fromLevel` and all the smaller ones. */
  packedTexture(texture: string, fromLevel: number): CompressedTexture {
    return readBc7Texture(this.#game, texture, fromLevel);
  }

  colorTexture(texture: string, level: number): DecodedTexture {
    return decodeColorTexture(this.#game, texture, level);
  }
}

function orEmpty<Value>(read: () => Readonly<Record<string, Value>>): Record<string, Value> {
  try {
    return { ...read() };
  } catch {
    return {};
  }
}
