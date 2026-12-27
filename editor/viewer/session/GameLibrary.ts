/**
 * What the game has for all its maps: the list of the maps, the characters, the texts, the moods and the pieces.
 */

import { compressZstd } from "../../../core/formats/zstd.ts";
import { readEnvironmentMoods } from "../../../core/game/environmentMoods.ts";
import { readGameMaps } from "../../../core/game/gameWorlds.ts";
import type { GameWorld } from "../../../core/game/gameWorldTypes.ts";
import type { EnvironmentMoods, MoodValues } from "../../../core/game/moodSettings.ts";
import { readMoodValues } from "../../../core/game/moodValues.ts";
import { type GameFileSource, openStageMap, stageMapGamePath } from "../../../core/maps/stageMapFile.ts";
import { remember } from "../../../core/remember.ts";
import { buildShapedPieceArchives } from "../../../core/voxel/files/pieceArchives.ts";
import { readGamePieceVoxels } from "../../../core/voxel/pieces/gamePiece.ts";
import { resamplePiece } from "../../../core/voxel/pieces/resamplePiece.ts";
import type { GameNpc } from "../characters/gameNpcList.ts";
import { readGameNpc } from "../characters/gameNpcs.ts";
import { gameNameTexts, npcTexts } from "../characters/npcTexts.ts";
import type { TextsOfGame } from "../characters/textsOfGame.ts";
import type { Sublayer } from "../gameMap/sublayers.ts";
import { sublayersOfScenario } from "../gameMap/sublayersOfScenario.ts";
import type { WaitLists } from "../gameModels/npcAnimations.ts";
import { npcPose, type PoseRequest } from "../gameModels/npcPose.ts";
import type { NpcPoseData } from "../gameModels/npcPoseData.ts";
import { pieceSlots } from "../gameModels/pieceDescription.ts";
import type { GameNameKind } from "../texts/gameName.ts";

/** The files of a game, and the list of their paths. */
export type ListedGame = GameFileSource & { listPaths(): string[] };

const [MAP_FOLDER = "", MAP_END = ""] = stageMapGamePath("|").split("|");

export class GameLibrary {
  readonly #game: ListedGame;
  /** Gives the name of the 3D model of an actor. */
  readonly #modelOf: (actor: string) => string | null;
  readonly #pieceFileSizes = new Map<string, number>();
  #worlds: GameWorld[] | null = null;
  #moods: EnvironmentMoods[] | null = null;

  constructor(game: ListedGame, modelOf: (actor: string) => string | null) {
    this.#game = game;
    this.#modelOf = modelOf;
  }

  /** The names of all the maps, in alphabetical order. */
  stages(): string[] {
    const paths = this.#game.listPaths().filter((path) => path.startsWith(MAP_FOLDER) && path.endsWith(MAP_END));
    return paths.map((path) => path.slice(MAP_FOLDER.length, -MAP_END.length)).filter((stage) => !stage.includes("/"));
  }

  /** The maps with their scenarios: the layers in the order of the game, then the other maps. */
  worlds(): GameWorld[] {
    this.#worlds ??= readGameMaps(this.#game);
    return this.#worlds;
  }

  /** The sublayers of a map that is not open. */
  sublayersOf(stage: string, scenario: number): Sublayer[] {
    const data = openStageMap(this.#game, stage).scenarios[scenario - 1];
    return data === undefined ? [] : sublayersOfScenario(data);
  }

  /** The moods of the game, by level. */
  environmentMoods(): EnvironmentMoods[] {
    this.#moods ??= readEnvironmentMoods(this.#game);
    return this.#moods;
  }

  moodValues(environment: string, profile: string): MoodValues {
    return readMoodValues(this.#game, environment, profile);
  }

  /** Null: the game of the user does not have this character. */
  gameNpc(unit: string): GameNpc | null {
    return readGameNpc(this.#game, unit, this.#modelOf);
  }

  /** What a character of a map says. */
  npcTexts(stage: string, npcId: string): TextsOfGame {
    return npcTexts(this.#game, stage, npcId);
  }

  /** The names of a banana or of a checkpoint of a map. */
  gameNameTexts(stage: string, id: string, kind: GameNameKind): TextsOfGame {
    return gameNameTexts(this.#game, stage, id, kind);
  }

  /**
   * `waitLists` gives what the characters do while they wait (`core/game/npcWaitLists.ts`). It gives null when it
   * cannot be read.
   */
  npcPose(request: PoseRequest, waitLists: () => WaitLists | null): NpcPoseData {
    return npcPose(this.#game, request, waitLists);
  }

  /** The materials of a piece, such as "Rock_Type_00". */
  pieceSlots(piece: string): string[] {
    return pieceSlots(this.#game, piece);
  }

  /** The size of the file of a piece when it is made again with voxels of `cellSize` metres, in bytes. */
  pieceFileSize(piece: string, cellSize: number): number {
    return remember(this.#pieceFileSizes, `${piece}/${cellSize}`, () => {
      const remade = resamplePiece(readGamePieceVoxels(this.#game, piece), cellSize);
      return compressZstd(buildShapedPieceArchives(piece, remade).voxelDataArchive).length;
    });
  }
}
