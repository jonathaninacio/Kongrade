/**
 * What the parts of a silhouette share. A silhouette is the body that the author gives to a copy of a voxel character.
 *
 * The code of the game takes the body of its voxel characters from a list that nothing can change. So a character with
 * a silhouette is made of several actors, which move together:
 *
 *   - the carrier is the character without its body. It moves, talks and makes its sounds, but nothing of it shows;
 *   - the anchor is an invisible part that is where the eyes are;
 *   - the body is made of voxels that break and come back. It follows the anchor, and never turns;
 *   - the eyes and the legs are copies of the ones of the game, with the colours of the body.
 *
 * The body can also be held by a joint of the character. It then leans with the movements, and there is no anchor.
 */

import type { SilhouetteAnimations, SilhouetteBodyLook, SilhouetteEyes, SilhouetteFollow } from "../../bnzon/characterTypes.ts";
import { hashValue, vectorValue } from "../../formats/byml/bymlNumbers.ts";
import type { BymlHash, BymlValue } from "../../formats/byml/bymlTypes.ts";
import type { Vector3 } from "../../geometry/vector3.ts";

/** The size of the voxels of the body, in metres. The voxel characters of the game have the same. */
export const SILHOUETTE_CELL_SIZE = 0.5;
/** The space around the legs where the body has no voxel, from the feet, in metres. */
export const LEGS_COLUMN_RADIUS = 1.1;
export const LEGS_COLUMN_HEIGHT = 1.3;

/**
 * The class of the carrier. It is the one of a character that only waits and talks. The class of the voxel characters
 * would give the carrier a body of the game, whatever its settings say.
 */
export const SILHOUETTE_CLASS = "Npc2Banaroot";

/** The components of an actor that the silhouettes change. */
export const VOXEL_PARTS = "VoxelParts";
export const VOXEL_SHAPE = "NpcVoxelParam";
export const SUB_ACTOR = "SubActor";
/** The list of the parts that an actor makes with it, in "SubActor". */
export const CREATOR_LIST = "CreatorList";

/** The classes of the eyes and of the legs, in the lists of the game. */
export const EYES_CLASS = "VoxelNpcEyes";
export const LEGS_CLASS = "VoxelNpcLegs";
/** The joint of the skeleton that holds the eyes. */
export const EYES_JOINT = "EyeCenter";

export interface SilhouetteRequest {
  /** The name of the voxel shape of the author, in "Voxel/Geometry/". */
  readonly geometry: string;
  /** The box that has the shape in it. */
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
  readonly follow: SilhouetteFollow;
  /** The number that the game gives to the skin of the eyes and of the legs. Absent: 0. */
  readonly materialId?: number | undefined;
  /** What holds the eyes when the body follows the place of the character. Absent: a joint. */
  readonly eyes?: SilhouetteEyes | undefined;
  /** Absent: "small". */
  readonly animations?: SilhouetteAnimations | undefined;
  /** Where the eyes are, from the feet. Absent: where the game has them. */
  readonly eyesAt?: Vector3 | undefined;
  /** The voxel material that gives its colour to the eyes and to the legs. Absent: the one of the body in the game. */
  readonly colour?: string | undefined;
  readonly bodyLook?: SilhouetteBodyLook | undefined;
}

/** The names of the eyes and of the legs of the mod, by the name of the ones of the game. */
export type FaceNames = ReadonlyMap<string, string>;

/**
 * What holds a part of the character. With a joint, the part follows the movements of the character. With only a place,
 * it follows the character itself. `offset` is how far the part is from the joint.
 */
export type Hold = { readonly joint: string; readonly offset?: Vector3 | undefined } | { readonly at: Vector3 };

/** A hold, as the game writes it. */
export function holdField(hold: Hold): readonly [string, BymlValue] {
  if ("at" in hold) {
    return ["FixInfo", hashValue([["JointName", ""], ["LocalTrans", vectorValue(hold.at)]])];
  }
  const offset: (readonly [string, BymlValue])[] = hold.offset === undefined ? [] : [["LocalTrans", vectorValue(hold.offset)]];
  return ["FixInfo", hashValue([["JointName", hold.joint], ...offset])];
}

/** A part in the list of an actor that makes it. */
export function madePart(archive: string, className: string, fields: readonly (readonly [string, BymlValue])[]): BymlHash {
  return hashValue([["ArchiveName", archive], ["ClassName", className], ["ObjectName", archive], ...fields]);
}
