/**
 * Finds where the bones of a character go during an animation.
 */

import type { BfresSkeleton } from "../../../core/formats/bfres/modelTypes.ts";
import { boneWorldMatrices, type Matrix4, placeOfMatrix } from "../../../core/formats/bfres/restPose.ts";
import { type BfresAnimationPose, type BfresSkeletalAnimation, bonePoseAt } from "../../../core/formats/bfres/skeletalAnimations.ts";
import type { NpcPoseBone, NpcPoseData } from "./npcPoseData.ts";

/** The largest number of steps that the window receives. A longer animation has fewer steps than frames. */
const MOST_STEPS = 1200;

/**
 * The bones where an animation puts them at its first frame. Without an animation, or for a bone that it does not move,
 * they are at rest.
 */
export function posedBones(skeleton: BfresSkeleton, animation: BfresAnimationPose | null): NpcPoseBone[] {
  const matrices = posedMatrices(skeleton, animation);
  return skeleton.bones.map(({ name, parentIndex }, index) => {
    const matrix = matrices[index];
    return { name, parent: parentIndex, position: matrix === undefined ? [0, 0, 0] : placeOfMatrix(matrix) };
  });
}

/** The matrix of each bone in the frame of the model, at the first frame of an animation. */
export function posedMatrices(skeleton: BfresSkeleton, animation: BfresAnimationPose | null): Matrix4[] {
  if (animation !== null && animation.rotation !== skeleton.rotation) {
    throw new Error(`The animation "${animation.name}" turns its bones with ${animation.rotation} angles, its skeleton with ${skeleton.rotation} ones.`);
  }
  const poses = new Map(animation?.bones.map((bone) => [bone.name, bone]));
  const bones = skeleton.bones.map((bone) => {
    const { scale, rotation, translation } = poses.get(bone.name) ?? bone;
    return { ...bone, scale: scale ?? bone.scale, rotation: rotation ?? bone.rotation, translation: translation ?? bone.translation };
  });
  return boneWorldMatrices({ ...skeleton, bones });
}

/** The places of the bones during all of an animation. */
export function animationMotion(
  skeleton: BfresSkeleton,
  animation: BfresSkeletalAnimation | null,
): Pick<NpcPoseData, "motion" | "sampleCount" | "framesPerSample"> {
  const frameCount = Math.max(1, animation?.frameCount ?? 1);
  const sampleCount = Math.min(frameCount, MOST_STEPS);
  const framesPerSample = frameCount / sampleCount;
  const boneCount = skeleton.bones.length;
  const motion = new Float32Array(sampleCount * boneCount * 3);
  for (let step = 0; step < sampleCount; step++) {
    const pose = animation === null ? null : { ...animation, bones: animation.bones.map((bone) => bonePoseAt(bone, step * framesPerSample)) };
    posedBones(skeleton, pose).forEach(({ position }, index) => motion.set(position, (step * boneCount + index) * 3));
  }
  return { motion, sampleCount, framesPerSample };
}
