/**
 * Donkey Kong as he stands in the game when he waits. The Voxelize page shows him beside a model, to tell its size.
 *
 * The game keeps his body, his head and his tie in three files. In the frame of the body, a bone says where each of the
 * two others goes.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import type { BfresModel, BfresSkeleton } from "../../../core/formats/bfres/modelTypes.ts";
import { boneWorldMatrices, inverseOf, type Matrix4, multiply } from "../../../core/formats/bfres/restPose.ts";
import { readSkeletalAnimations } from "../../../core/formats/bfres/skeletalAnimations.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { modelParts, readGameModel } from "./buildObjectModel.ts";
import { modelInPose, movedPoints } from "./modelRestPose.ts";
import type { ObjectModelData, ObjectModelPart } from "./modelTypes.ts";
import { posedMatrices } from "./skeletonMotion.ts";

/** What he does when the player touches nothing. */
const WAITING = "WaitA";

const BODY = {
  model: "DonkeyKong",
  animations: "Model/PlayerAnimation.anim.bfres.zs",
  /** The badges and another tie, that he does not wear at the start of the game. */
  hidden: /Badge|Tie/,
  headBone: "NeckPoint",
  tieBone: "TiePoint",
} as const;

const HEAD = {
  model: "DonkeyKongHead",
  animations: "Model/PlayerHeadAnimation.anim.bfres.zs",
  /** The file has his eyelids at each step, from open to closed. Only the first ones, open, are kept. */
  hidden: /Eyelid(Upper|Lower)_[2-9]/,
  /** The bone of the head that goes on the bone of the body. */
  neckBone: "Neck",
} as const;

const TIE_MODEL = "DonkeyKongTie00";

/** A model that cannot be read has no parts, and says why. */
export function buildDonkeyKong(source: GameFileSource): ObjectModelData {
  try {
    const body = requireModel(source, BODY.model);
    const bodyBones = bonesWaiting(source, body.skeleton, BODY.animations);
    const onBody = (bone: string): Matrix4 => boneCalled(body.skeleton, bodyBones, bone);
    return {
      name: BODY.model,
      parts: [
        ...partsInPose(source, body, bodyBones, BODY.hidden),
        ...headParts(source, onBody(BODY.headBone)),
        ...tieParts(source, onBody(BODY.tieBone)),
      ],
      problem: null,
    };
  } catch (error: unknown) {
    return { name: BODY.model, parts: [], problem: errorMessage(error) };
  }
}

/** `place` is where the body has the neck of the head. */
function headParts(source: GameFileSource, place: Matrix4): ObjectModelPart[] {
  const head = requireModel(source, HEAD.model);
  const neck = boneCalled(head.skeleton, boneWorldMatrices(head.skeleton), HEAD.neckBone);
  const parts = partsInPose(source, head, bonesWaiting(source, head.skeleton, HEAD.animations), HEAD.hidden);
  return movedParts(parts, multiply(place, inverseOf(neck)));
}

/** The tie has no animation of its own. */
function tieParts(source: GameFileSource, place: Matrix4): ObjectModelPart[] {
  const tie = requireModel(source, TIE_MODEL);
  return movedParts(modelParts(source, tie, modelInPose(tie, boneWorldMatrices(tie.skeleton))), place);
}

function partsInPose(source: GameFileSource, model: BfresModel, bones: readonly Matrix4[], hidden: RegExp): ObjectModelPart[] {
  return modelParts(source, model, modelInPose(model, bones).filter(({ shapeName }) => !hidden.test(shapeName)));
}

function movedParts(parts: readonly ObjectModelPart[], place: Matrix4): ObjectModelPart[] {
  return parts.map((part) => ({ ...part, ...movedPoints(part, place) }));
}

/** The matrix of each bone at the start of the animation where he waits. */
function bonesWaiting(source: GameFileSource, skeleton: BfresSkeleton, animations: string): Matrix4[] {
  const waiting = readSkeletalAnimations(source.readFile(animations)).find(({ name }) => name === WAITING);
  if (waiting === undefined) {
    throw new Error(`${animations} has no animation "${WAITING}".`);
  }
  return posedMatrices(skeleton, waiting);
}

function requireModel(source: GameFileSource, name: string): BfresModel {
  const model = readGameModel(source, name);
  if (model === undefined) {
    throw new Error(`The game has no model "${name}".`);
  }
  return model;
}

function boneCalled(skeleton: BfresSkeleton, matrices: readonly Matrix4[], name: string): Matrix4 {
  const matrix = matrices[skeleton.bones.findIndex((bone) => bone.name === name)];
  if (matrix === undefined) {
    throw new Error(`Donkey Kong's skeleton has no bone "${name}".`);
  }
  return matrix;
}
