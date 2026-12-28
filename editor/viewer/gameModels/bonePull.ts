/**
 * Moves the points of a model that follow several bones, such as the skin of an arm near its elbow.
 *
 * Each bone pulls the point from where it is at rest to where the bone goes in the pose. The point has a weight for
 * each of its bones. Its place is the mean of what they ask, by weight.
 */

import type { BfresShape, BfresSkeleton } from "../../../core/formats/bfres/modelTypes.ts";
import { boneWorldMatrices, inverseOf, type Matrix4, multiply } from "../../../core/formats/bfres/restPose.ts";
import { readVertexAttribute } from "../../../core/formats/bfres/vertexAttributes.ts";

/** From this number of bones for each point, the points of a shape are in the frame of the model. */
export const SEVERAL_BONES = 2;

/** The matrix that moves a point. */
export type MatrixOfPoint = (point: number) => Matrix4;
/** Gives the matrix of each point of a shape. */
export type BonePull = (shape: BfresShape) => MatrixOfPoint;

/** The bones of a point and their weights. A shape with more than four bones for each point has a second pair. */
const PULLS = [
  { bones: "_i0", weights: "_w0" },
  { bones: "_i1", weights: "_w1" },
] as const;

/** One of the bones that the points of a shape follow. */
interface Follower {
  /** For each point, the number of a matrix of the skeleton. */
  readonly matrixNumberOf: (point: number) => number;
  readonly weightOf: (point: number) => number;
}

/** `bones` has the matrix of each bone in the pose. */
export function bonePull(skeleton: BfresSkeleton, bones: readonly Matrix4[]): BonePull {
  const rest = boneWorldMatrices(skeleton);
  const moves = bones.map((bone, index) => {
    const atRest = rest[index];
    return atRest === undefined ? bone : multiply(bone, inverseOf(atRest));
  });
  return (shape) => {
    const followers = followersOf(shape);
    return (point) => {
      const pulls = followers.map(({ matrixNumberOf, weightOf }) => ({ move: moves[skeleton.matrixToBone[matrixNumberOf(point)] ?? -1], weight: weightOf(point) }));
      return meanOf(pulls, `Shape "${shape.name}": vertex ${point}`);
    };
  };
}

function followersOf({ attributes, vertexCount, vertexSkinCount, name }: BfresShape): Follower[] {
  const followers = PULLS.flatMap(({ bones, weights }): Follower[] => {
    const numbers = attributes.find((attribute) => attribute.name === bones);
    const shares = attributes.find((attribute) => attribute.name === weights);
    if (numbers === undefined || shares === undefined) {
      return [];
    }
    const { componentCount: numberStep } = numbers.format;
    const { componentCount: shareStep } = shares.format;
    const numberValues = readVertexAttribute(numbers, vertexCount);
    const shareValues = readVertexAttribute(shares, vertexCount);
    return Array.from({ length: Math.min(numberStep, shareStep) }, (_, at) => ({
      matrixNumberOf: (point) => numberValues[point * numberStep + at] ?? -1,
      weightOf: (point) => shareValues[point * shareStep + at] ?? 0,
    }));
  });
  if (followers.length < vertexSkinCount) {
    throw new Error(`Shape "${name}" has ${vertexSkinCount} bones per vertex but gives only ${followers.length}.`);
  }
  return followers.slice(0, vertexSkinCount);
}

function meanOf(pulls: readonly { readonly move: Matrix4 | undefined; readonly weight: number }[], where: string): Matrix4 {
  const total = pulls.reduce((sum, { weight }) => sum + weight, 0);
  const mean = new Float64Array(16);
  for (const { move, weight } of pulls) {
    if (weight === 0) {
      continue;
    }
    if (move === undefined) {
      throw new Error(`${where} follows a bone that the skeleton does not have.`);
    }
    for (let at = 0; at < mean.length; at++) {
      mean[at] = (mean[at] ?? 0) + ((move[at] ?? 0) * weight) / total;
    }
  }
  return mean;
}
