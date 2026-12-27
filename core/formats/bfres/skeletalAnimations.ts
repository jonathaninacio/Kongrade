/**
 * Reads the animations of a skeleton. The ones of the monkeys are in "Model/MonkeyAnimation.anim.bfres.zs".
 */

import type { Vector3 } from "../../geometry/vector3.ts";
import { type BfresAnimationCurve, curveValueAt, readCurve } from "./animationCurves.ts";
import { type BfresBytes, openBfres, placesOf } from "./bfresFile.ts";
import { BONE_ANIMATION, CURVE, HAS_ANGLES, HEADER, MOVES, SKELETAL_ANIMATION } from "./bfresLayout.ts";
import type { RotationKind, Vector4 } from "./modelTypes.ts";

/** Where a bone is at one moment. A part is null when the animation does not move it: the bone then keeps its own. */
export interface BfresBonePose {
  readonly name: string;
  readonly scale: Vector3 | null;
  readonly rotation: Vector4 | null;
  readonly translation: Vector3 | null;
}

/** The pose of a skeleton at one moment of an animation. */
export interface BfresAnimationPose {
  /** The name of the animation, such as "WaitSitting". */
  readonly name: string;
  readonly frameCount: number;
  readonly rotation: RotationKind;
  readonly bones: readonly BfresBonePose[];
}

/** How a bone moves: its pose at the first frame, and a curve for each number that changes. */
export interface BfresBoneAnimation extends BfresBonePose {
  readonly curves: readonly BfresAnimationCurve[];
}

export interface BfresSkeletalAnimation extends BfresAnimationPose {
  readonly bones: readonly BfresBoneAnimation[];
  /** The number of curves that are not understood. They are left out. */
  readonly skippedCurves: number;
}

export function readSkeletalAnimations(bytes: Uint8Array): BfresSkeletalAnimation[] {
  const file = openBfres(bytes);
  const count = file.u16(HEADER.skeletalAnimationCount);
  const first = count === 0 ? 0 : file.partAt(HEADER.skeletalAnimations, "FSKA");
  return placesOf(first, count, SKELETAL_ANIMATION.size).map((animation) => {
    const boneCount = file.u16(animation + SKELETAL_ANIMATION.boneCount);
    const firstBone = boneCount === 0 ? 0 : file.placeAt(animation + SKELETAL_ANIMATION.bones);
    const bones = placesOf(firstBone, boneCount, BONE_ANIMATION.size).map((bone) => readBoneAnimation(file, bone));
    return {
      name: file.textAt(animation + SKELETAL_ANIMATION.name),
      frameCount: file.u32(animation + SKELETAL_ANIMATION.frameCount),
      rotation: (file.u32(animation + SKELETAL_ANIMATION.flags) & HAS_ANGLES) !== 0 ? "euler" : "quaternion",
      bones: bones.map(({ bone }) => bone),
      skippedCurves: bones.reduce((sum, { skipped }) => sum + skipped, 0),
    };
  });
}

function readBoneAnimation(file: BfresBytes, bone: number): { readonly bone: BfresBoneAnimation; readonly skipped: number } {
  const flags = file.u32(bone + BONE_ANIMATION.flags);
  const firstValues = file.placeAt(bone + BONE_ANIMATION.firstValues);
  const has = (part: number): boolean => firstValues !== 0 && (flags & part) !== 0;
  // The first values only have the parts that the animation moves, one after the other.
  const rotationStart = firstValues + (has(MOVES.scale) ? 12 : 0);
  const translationStart = rotationStart + (has(MOVES.rotation) ? 16 : 0);

  const curveCount = file.u8(bone + BONE_ANIMATION.curveCount);
  const firstCurve = curveCount === 0 ? 0 : file.placeAt(bone + BONE_ANIMATION.curves);
  const curves = placesOf(firstCurve, curveCount, CURVE.size).map((curve) => readCurve(file, curve)).filter((curve) => curve !== null);
  return {
    bone: {
      name: file.textAt(bone + BONE_ANIMATION.name),
      scale: has(MOVES.scale) ? file.vector3(firstValues) : null,
      rotation: has(MOVES.rotation) ? file.vector4(rotationStart) : null,
      translation: has(MOVES.translation) ? file.vector3(translationStart) : null,
      curves,
    },
    skipped: curveCount - curves.length,
  };
}

/** The pose of a bone at a frame of the animation. */
export function bonePoseAt({ name, scale, rotation, translation, curves }: BfresBoneAnimation, frame: number): BfresBonePose {
  const valueAt = (target: number, firstValue: number): number => {
    const curve = curves.findLast((candidate) => candidate.target === target);
    return curve === undefined ? firstValue : curveValueAt(curve, frame);
  };
  const threeValues = (target: number, [x, y, z]: Vector3): Vector3 => [valueAt(target, x), valueAt(target + 4, y), valueAt(target + 8, z)];
  return {
    name,
    scale: scale === null ? null : threeValues(4, scale),
    rotation: rotation === null ? null : [...threeValues(32, [rotation[0], rotation[1], rotation[2]]), valueAt(44, rotation[3])],
    translation: translation === null ? null : threeValues(16, translation),
  };
}
