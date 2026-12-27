/**
 * Makes the actors of a character with a silhouette (see silhouetteTypes.ts).
 */

import { placeOfMatrix } from "../../formats/bfres/restPose.ts";
import { mapVector } from "../../geometry/vector3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { PieceVoxelArchives } from "../../voxel/files/pieceArchives.ts";
import type { ActorEdits, ActorPackFiles } from "../actors/actorPack.ts";
import type { GameActor } from "../actors/gameActor.ts";
import { freeBodyPack, HELD_BODY_CLASS, heldBodyPack } from "./body.ts";
import { anchorPack, carrierMembers, type CarrierParts } from "./carrier.ts";
import { faceNames, facePack, freeEyesPart, readFaceColours } from "./face.ts";
import { EYES_JOINT, type FaceNames, type Hold, type SilhouetteRequest, VOXEL_PARTS, VOXEL_SHAPE } from "./silhouetteTypes.ts";
import { smallAnimations } from "./smallAnimations.ts";
import { bodyOf, readSilhouetteNpc, type SilhouetteNpc } from "./voxelNpc.ts";

/**
 * The eyes of the trees that grow in the game. They look like the ones of the voxel characters, but nothing has to hold
 * them. ⚠️ The game crashes when the body holds the eyes of the voxel characters.
 */
const FREE_EYES = "VoxelNPCEyeCenterNoSync";
/** The components of the character that give it its body. The carrier does not have them. */
const BODY_COMPONENTS = [VOXEL_PARTS, VOXEL_SHAPE, "ModelClusterUser"];

export interface SilhouetteActors {
  /** What the actor of the character becomes. */
  readonly carrier: ActorEdits;
  /** The other files of the character. */
  readonly others: readonly ActorPackFiles[];
}

/** What each way to make a silhouette starts from. */
interface SilhouetteWork {
  readonly source: GameFileSource;
  readonly game: GameActor;
  readonly actorName: string;
  readonly silhouette: SilhouetteRequest;
  readonly npc: SilhouetteNpc;
  readonly face: FaceNames;
  readonly bodyName: string;
}

export function makeSilhouetteActors(source: GameFileSource, game: GameActor, actorName: string, silhouette: SilhouetteRequest): SilhouetteActors {
  const npc = readSilhouetteNpc(source, game.name);
  const face = faceNames(game, actorName);
  const work: SilhouetteWork = { source, game, actorName, silhouette, npc, face, bodyName: `${actorName}Body` };
  return silhouette.follow === "joint" ? heldSilhouette(work) : freeSilhouette(work);
}

/** The actors of the eyes and of the legs. */
function facePacks({ source, game, silhouette, npc, face }: SilhouetteWork, hasFreeEyes: boolean): ActorPackFiles[] {
  const colours = readFaceColours(source, bodyOf(game), npc.material, silhouette.colour);
  return [...face].map(([archive, name]) => {
    const model = hasFreeEyes && name.endsWith(EYES_JOINT) ? FREE_EYES : archive;
    return facePack(source, model, name, colours, silhouette.materialId);
  });
}

function carrierEdits({ game, actorName, silhouette }: SilhouetteWork, parts: CarrierParts, references: ReadonlyMap<string, string>): ActorEdits {
  return { members: carrierMembers(game, actorName, parts, silhouette), without: BODY_COMPONENTS, references };
}

/** The body is held by the joint of the body of the character, and leans with it. */
function heldSilhouette(work: SilhouetteWork): SilhouetteActors {
  const { source, game, silhouette, npc, face, bodyName } = work;
  if (silhouette.eyesAt !== undefined) {
    refuseEyesPlace();
  }
  const { joint, matrix } = npc.body;
  const held = { name: bodyName, className: HELD_BODY_CLASS, hold: { joint }, place: placeOfMatrix(matrix) };
  return {
    carrier: carrierEdits(work, { held, eyesHold: { joint: EYES_JOINT }, face }, new Map()),
    others: [...facePacks(work, false), heldBodyPack(source, game, bodyName, silhouette.geometry)],
  };
}

function refuseEyesPlace(): never {
  throw new Error(`a silhouette's eyes are placed ("eyesAt") only when held by their joint, in "place" mode.`);
}

/** The body follows the anchor, which is where the eyes are. */
function freeSilhouette(work: SilhouetteWork): SilhouetteActors {
  const { source, game, actorName, silhouette, npc, face, bodyName } = work;
  const { eyesAt } = silhouette;
  const bodyHoldsEyes = silhouette.eyes === "body";
  if (eyesAt !== undefined && bodyHoldsEyes) {
    refuseEyesPlace();
  }
  const eyesHold: Hold = { joint: EYES_JOINT, offset: eyesAt === undefined ? undefined : mapVector(eyesAt, (value, axis) => value - npc.eyes[axis]) };
  const anchorName = `${actorName}Anchor`;
  const held = { name: anchorName, className: "PartsModel", hold: eyesHold, place: npc.eyes };
  const animations = silhouette.animations === "game" ? null : smallAnimations(source, game, actorName);
  return {
    carrier: carrierEdits(work, { held, eyesHold: bodyHoldsEyes ? null : eyesHold, face }, animations?.references ?? new Map()),
    others: [
      ...facePacks(work, bodyHoldsEyes),
      anchorPack(source, game, anchorName, bodyName),
      freeBodyPack(source, bodyName, silhouette, bodyHoldsEyes ? freeEyesPart(game, face) : null),
      ...(animations === null ? [] : [animations.files]),
    ],
  };
}

/** The files of the voxel shape of a silhouette. */
export interface SilhouetteGeometryFiles {
  /** By their path in the game. They are not compressed. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** The file of the game that needs the same room as each new file. */
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /** What makes the game load the shape with the map. */
  readonly preloadLine: string;
}

/** The body of the game whose files need the same room as the ones of a silhouette. */
const USUAL_BODY = "VoxelBodyDefault";

export function silhouetteGeometryFiles(name: string, archives: PieceVoxelArchives): SilhouetteGeometryFiles {
  const geometryPath = (geometry: string): string => `Voxel/Geometry/${geometry}.alsarc.zs`;
  const dataPath = (geometry: string): string => `ObjectData/Voxel/${geometry}.alsarc.zs`;
  return {
    files: new Map([[geometryPath(name), archives.geometryArchive], [dataPath(name), archives.voxelDataArchive]]),
    sizeTemplates: new Map([[geometryPath(name), geometryPath(USUAL_BODY)], [dataPath(name), dataPath(USUAL_BODY)]]),
    preloadLine: geometryPath(name).replace(/\.zs$/, ""),
  };
}
