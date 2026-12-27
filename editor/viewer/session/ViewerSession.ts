/**
 * What the editor shows of a game: one map at a time, and what is the same for all the maps.
 */

import { applyBnzonPatch } from "../../../core/bnzon/applyPatch.ts";
import type { PatchFile } from "../../../core/bnzon/readPatchFile.ts";
import { decodeTaggedValue } from "../../../core/bnzon/taggedValue.ts";
import { type BymlHash, isBymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { InstalledVersions } from "../../../core/game/installedVersions.ts";
import { LayeredSource } from "../../../core/maps/layeredSource.ts";
import type { VoxelFieldMesh } from "../../../core/voxel/ground/groundMeshTypes.ts";
import type { PreviewJob } from "../bake/previewJobs.ts";
import { previewMeshes } from "../bake/previewMeshes.ts";
import type { HeightRange } from "../gameMap/sublayers.ts";
import type { AssetShapes, ObjectModelData, PieceMeshData, PreviewPieceMesh, ShapeRequest } from "../gameModels/modelTypes.ts";
import { DEFAULT_MAX_SAMPLES } from "../gameModels/pieceMesh.ts";
import { GameLibrary, type ListedGame } from "./GameLibrary.ts";
import { GameMaterials } from "./GameMaterials.ts";
import { GameShapes } from "./GameShapes.ts";
import { type AppliedMod, OpenedMap } from "./OpenedMap.ts";

export class ViewerSession {
  /** The maps, the characters, the texts and the moods of the game. */
  readonly library: GameLibrary;
  readonly materials: GameMaterials;
  readonly #game: ListedGame;
  readonly #installed: InstalledVersions | null;
  readonly #gameShapes: GameShapes;
  /** The shapes of the map that is open. With a mod, they are not the ones of the game. */
  #shapes: GameShapes;
  #map: OpenedMap | null = null;
  /** The level of detail: the largest number of samples that a material can have. */
  #maxSamples = DEFAULT_MAX_SAMPLES;

  constructor(game: ListedGame, installed: InstalledVersions | null) {
    this.#game = game;
    this.#installed = installed;
    this.#gameShapes = new GameShapes(game);
    this.#shapes = this.#gameShapes;
    this.library = new GameLibrary(game, (actor) => this.#gameShapes.looks.modelOf(actor));
    this.materials = new GameMaterials(game);
  }

  /** The map that is open. */
  get map(): OpenedMap {
    if (this.#map === null) {
      throw new Error("No map is open.");
    }
    return this.#map;
  }

  /**
   * Opens a scenario of a map, in the place of the one that is open. A mod is applied in memory: no file of the game
   * changes.
   */
  openMap(stage: string, scenario: number, mod: PatchFile | null): OpenedMap {
    if (mod === null) {
      this.#shapes = this.#gameShapes;
      this.#map = new OpenedMap({ stage, scenario, source: this.#game, shapes: this.#shapes, mod: null });
      return this.#map;
    }
    const { files, report, warnings } = applyBnzonPatch(mod.patch, this.#game, this.#installed, mod.assets, { forPreview: true });
    const source = new LayeredSource(this.#game);
    files.forEach((data, path) => source.changed.set(path, data));
    const applied: AppliedMod = { name: mod.patch.name, report, warnings, game: this.#game };
    this.#shapes = new GameShapes(source);
    this.#map = new OpenedMap({ stage, scenario, source, shapes: this.#shapes, mod: applied });
    return this.#map;
  }

  /** Changes the level of detail of the pieces and of the ground. */
  setMaxSamples(maxSamples: number): void {
    this.#maxSamples = maxSamples;
  }

  pieceMesh(piece: string): PieceMeshData {
    return this.#shapes.pieceMesh(piece, this.#maxSamples);
  }

  /** A piece of the open map, without what its erasers dig. */
  carvedPieceMesh(objectId: string): PieceMeshData {
    return this.map.carvedPieceMesh(objectId, this.#maxSamples);
  }

  /** The ground of the open map that is already made. With `heights`, only what goes into them. */
  voxelFields(heights: HeightRange | null): VoxelFieldMesh[] {
    return this.map.voxelFields(heights, this.#maxSamples);
  }

  /** `level` is the level of detail of the model. 0 has the most details. */
  objectModel(name: string, level: number): ObjectModelData {
    return this.#shapes.objectModel(name, level);
  }

  donkeyKong(): ObjectModelData {
    return this.#shapes.donkeyKong();
  }

  voxelNpcModel(actor: string, stage: string): ObjectModelData {
    return this.#shapes.voxelNpcModel(actor, stage, this.#maxSamples);
  }

  /** What these objects of the game look like, with the palettes of the map that they come from. */
  assetShapes(stage: string, scenario: number, objects: readonly ShapeRequest[]): AssetShapes {
    return {
      shapes: objects.map((object) => this.#gameShapes.looks.shapeOf(object, fieldsOf(object))),
      materialPresets: this.materials.presetsOf(stage, scenario),
      paletteKeys: this.materials.paletteKeysOf(stage, scenario),
    };
  }

  /** The pieces of a mod as the game will show them. `onProgress` is told how much is done, from 0 to 1. */
  terrainPreview(jobs: readonly PreviewJob[], onProgress?: (share: number) => void): PreviewPieceMesh[] {
    return previewMeshes(this.#game, jobs, { maxSamples: this.#maxSamples, onProgress });
  }
}

/**
 * The fields of an object, as the game has them. When they cannot be read, the object has none: its actor alone says
 * what it looks like.
 */
function fieldsOf({ fields }: ShapeRequest): BymlHash {
  const none: BymlHash = { kind: "hash", entries: new Map() };
  try {
    const value = decodeTaggedValue(fields, "fields");
    return isBymlHash(value) ? value : none;
  } catch {
    return none;
  }
}
