/**
 * The models and the voxel pieces of a game, or of a game with the files of a mod over it. Each one is read once, then
 * kept.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import type { Box } from "../../../core/geometry/box.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { remember } from "../../../core/remember.ts";
import type { CarvedPiece } from "../gameMap/carving.ts";
import { ActorLooks } from "../gameModels/ActorLooks.ts";
import { buildObjectModel } from "../gameModels/buildObjectModel.ts";
import { buildVoxelNpcModel } from "../gameModels/buildVoxelNpcModel.ts";
import { buildDonkeyKong } from "../gameModels/donkeyKong.ts";
import type { ObjectModelData, PieceMeshData } from "../gameModels/modelTypes.ts";
import { pieceBox } from "../gameModels/pieceDescription.ts";
import { buildCarvedPieceMesh, buildPieceMesh, readPieceDensities } from "../gameModels/pieceMesh.ts";
import { isOnIsland } from "../gameModels/voxelNpcBody.ts";
import { DetailCache } from "./DetailCache.ts";

/** A piece that cannot be read is empty, and says why. */
function meshOrProblem(piece: string, make: () => PieceMeshData): PieceMeshData {
  try {
    return make();
  } catch (error: unknown) {
    return { geometry: piece, materials: [], reduction: 1, problem: errorMessage(error) };
  }
}

export class GameShapes {
  /** What the objects look like. */
  readonly looks: ActorLooks;
  readonly #source: GameFileSource;
  readonly #pieces = new DetailCache<PieceMeshData>();
  readonly #boxes = new Map<string, Box | null>();
  readonly #models = new Map<string, ObjectModelData>();
  readonly #characters = new Map<string, ObjectModelData>();
  #donkeyKong: ObjectModelData | null = null;

  constructor(source: GameFileSource) {
    this.#source = source;
    this.looks = new ActorLooks(source);
  }

  pieceMesh(piece: string, maxSamples: number): PieceMeshData {
    return this.#pieces.get(piece, maxSamples, () => meshOrProblem(piece, () => buildPieceMesh(this.#source, piece, maxSamples)));
  }

  /** The mesh of a piece without what its erasers dig. It is not kept here, because it depends on the map. */
  carvedPieceMesh({ piece, placement, erasers }: CarvedPiece, maxSamples: number): PieceMeshData {
    const densitiesOf = (name: string): ReturnType<typeof readPieceDensities> => readPieceDensities(this.#source, name, maxSamples);
    return meshOrProblem(piece, () => {
      const digging = erasers.map((eraser) => ({ grids: densitiesOf(eraser.piece).materials.map(({ grid }) => grid), placement: eraser.placement }));
      return buildCarvedPieceMesh(densitiesOf(piece), placement, digging);
    });
  }

  /** The box of a piece before it is placed. Null: the piece cannot be read. */
  boxOfPiece(piece: string): Box | null {
    return remember(this.#boxes, piece, () => {
      try {
        return pieceBox(this.#source, piece);
      } catch {
        return null;
      }
    });
  }

  objectModel(name: string, level: number): ObjectModelData {
    return remember(this.#models, `${name}|${level}`, () => buildObjectModel(this.#source, name, level));
  }

  donkeyKong(): ObjectModelData {
    this.#donkeyKong ??= buildDonkeyKong(this.#source);
    return this.#donkeyKong;
  }

  /** A character made of voxels. It looks the same in all the maps, but on DK Island. */
  voxelNpcModel(actor: string, stage: string, maxSamples: number): ObjectModelData {
    const key = isOnIsland(stage) ? `${actor}|island` : actor;
    return remember(this.#characters, key, () => buildVoxelNpcModel(this.#source, actor, stage, (piece) => this.pieceMesh(piece, maxSamples)));
  }
}
