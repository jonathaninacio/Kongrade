/**
 * Finds what the objects of a map look like: a voxel piece, a cube or a cylinder of ground, or a 3D model.
 *
 * Many objects have the same actor. The pack of an actor is read once, then what it says is kept.
 */

import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { remember } from "../../../core/remember.ts";
import { modelNameOf, readActorPack } from "./actorSettings.ts";
import type { ElementShape, PiecePrimitive, ShapeRequest } from "./modelTypes.ts";
import { hasPiece } from "./pieceDescription.ts";
import { isVoxelNpcPack } from "./voxelNpcBody.ts";
import { primitiveOf, voxelPartsOf } from "./voxelParts.ts";

/** What the pack of an actor says. */
interface ActorLook {
  readonly model: string | null;
  readonly voxelNpc: boolean;
  /** The voxel piece of the actor. */
  readonly piece: string | null;
  /** What says if its ground is a cube or a cylinder (`primitiveOf`). */
  readonly voxelParts: BymlHash | null;
}

const NO_LOOK: ActorLook = { model: null, voxelNpc: false, piece: null, voxelParts: null };
/** The objects of this list are ground, even when they have no piece. They never have a model. */
const GROUND_LIST = "VoxelObjList";
/**
 * The class of the models of the map that the player opens in the pause menu. They are not in the level itself, and
 * they are as large as a whole level.
 */
const PAUSE_MAP_CLASS = "MapModel";

export class ActorLooks {
  readonly #source: GameFileSource;
  readonly #looks = new Map<string, ActorLook>();

  constructor(source: GameFileSource) {
    this.#source = source;
  }

  modelOf(actor: string): string | null {
    return this.#lookOf(actor).model;
  }

  /** What an object looks like. Some actors let their object choose its material, so `object` has its fields. */
  shapeOf({ list, className, unitName }: Omit<ShapeRequest, "fields">, object: BymlHash): ElementShape {
    const { model, voxelNpc, piece, voxelParts } = this.#lookOf(unitName);
    const isGround = list === GROUND_LIST || className.startsWith("Voxel");
    // An actor can have the settings of a primitive and still name a piece. The game does not use this piece.
    const piecePrimitive: PiecePrimitive | null = isGround && voxelParts !== null ? primitiveOf(voxelParts, object) : null;
    const pieceGeometry = isGround && piecePrimitive === null ? piece : null;
    const canHaveModel = pieceGeometry === null && piecePrimitive === null && list !== GROUND_LIST && className !== PAUSE_MAP_CLASS;
    const modelName = canHaveModel ? model : null;
    return { pieceGeometry, piecePrimitive, modelName, ...(modelName !== null && voxelNpc ? { voxelNpc } : {}) };
  }

  #lookOf(actor: string): ActorLook {
    return remember(this.#looks, actor, () => this.#readLook(actor));
  }

  /** A piece can have the name of its actor. The pack of the actor then does not say it. */
  #readLook(actor: string): ActorLook {
    const files = actor === "" ? null : readActorPack(this.#source, actor);
    const look = files === null ? NO_LOOK : { model: modelNameOf(files, actor), voxelNpc: isVoxelNpcPack(files), ...voxelPartsOf(files, actor) };
    const piece = look.piece ?? actor;
    return { ...look, piece: hasPiece(this.#source, piece) ? piece : null };
  }
}
