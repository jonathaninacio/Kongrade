/**
 * The skeleton of a character drawn as lines: each bone is a line to its parent.
 */

import { makeSvgElement } from "../../../ui/makeElement.ts";
import type { NpcPoseBone, NpcPoseData } from "../../viewer/gameModels/npcPoseData.ts";
import { POSE_PITCH, projectBones, type ProjectedBone } from "../../viewer/screen/poseProjection.ts";

export const PICTURE_WIDTH = 240;
export const PICTURE_HEIGHT = 200;
const MARGIN = 12;
/** A skeleton is never smaller than this, in metres. A picture cannot be fitted to a size of zero. */
const SMALLEST = 1e-3;

/**
 * The space that the skeleton takes during its whole animation, in metres. The picture is fitted to this space, so the
 * skeleton neither grows nor drifts while it moves.
 */
export interface SkeletonSpace {
  readonly middleX: number;
  readonly middleZ: number;
  readonly lowest: number;
  readonly highest: number;
  /** The farthest that a bone goes from the vertical line through the middle. */
  readonly reach: number;
}

export function skeletonSpace({ motion, bones }: Pick<NpcPoseData, "motion" | "bones">): SkeletonSpace {
  const places = motion.length > 0 ? placesOf(motion) : bones.map(({ position }) => position);
  if (places.length === 0) {
    return { middleX: 0, middleZ: 0, lowest: 0, highest: 1, reach: SMALLEST };
  }
  const middleX = places.reduce((sum, [x]) => sum + x, 0) / places.length;
  const middleZ = places.reduce((sum, [, , z]) => sum + z, 0) / places.length;
  return {
    middleX,
    middleZ,
    // The ground, at the height 0, is always in the picture.
    lowest: places.reduce((lowest, [, y]) => Math.min(lowest, y), 0),
    highest: places.reduce((highest, [, y]) => Math.max(highest, y), -Infinity),
    reach: places.reduce((reach, [x, , z]) => Math.max(reach, Math.hypot(x - middleX, z - middleZ)), SMALLEST),
  };
}

function placesOf(motion: Float32Array): NpcPoseBone["position"][] {
  const places: NpcPoseBone["position"][] = [];
  for (let start = 0; start + 2 < motion.length; start += 3) {
    places.push([motion[start] ?? 0, motion[start + 1] ?? 0, motion[start + 2] ?? 0]);
  }
  return places;
}

/** Draws the bones in the picture, turned by `yaw` around the vertical. */
export function drawSkeleton(picture: SVGElement, bones: readonly NpcPoseBone[], space: SkeletonSpace, yaw: number): void {
  if (bones.length === 0) {
    picture.replaceChildren();
    return;
  }
  const place = placeInPicture(space, yaw);
  const [ground] = projectBones([pointAt(space, 0)], yaw);
  const groundY = Math.min(PICTURE_HEIGHT - 1, place(ground).y);
  picture.replaceChildren(
    makeSvgElement("line", { x1: MARGIN, y1: groundY, x2: PICTURE_WIDTH - MARGIN, y2: groundY, class: "pose-ground" }),
    ...boneLines(bones, projectBones(bones, yaw), place),
  );
}

type PlaceInPicture = (point: ProjectedBone | undefined) => { readonly x: number; readonly y: number };

/** The middle of the space goes to the middle of the picture. */
function placeInPicture(space: SkeletonSpace, yaw: number): PlaceInPicture {
  const { lowest, highest, reach } = space;
  const height = Math.max(SMALLEST, (highest - lowest) * Math.cos(POSE_PITCH) + 2 * reach * Math.sin(POSE_PITCH));
  const scale = Math.min((PICTURE_WIDTH - 2 * MARGIN) / (2 * reach), (PICTURE_HEIGHT - 2 * MARGIN) / height);
  const [middle] = projectBones([pointAt(space, (lowest + highest) / 2)], yaw);
  return (point) =>
    point === undefined
      ? { x: 0, y: 0 }
      : { x: PICTURE_WIDTH / 2 + (point.x - (middle?.x ?? 0)) * scale, y: PICTURE_HEIGHT / 2 + (point.y - (middle?.y ?? 0)) * scale };
}

/** A point on the vertical line through the middle of the space. */
export function pointAt({ middleX, middleZ }: SkeletonSpace, height: number): NpcPoseBone {
  return { name: "", parent: -1, position: [middleX, height, middleZ] };
}

/** The farthest bones come first, so that the near ones are drawn over them. */
function boneLines(bones: readonly NpcPoseBone[], points: readonly ProjectedBone[], place: PlaceInPicture): SVGElement[] {
  const farthestFirst = bones.map(({ parent }, index) => ({ parent, index })).sort((a, b) => (points[a.index]?.depth ?? 0) - (points[b.index]?.depth ?? 0));
  return farthestFirst
    .filter(({ parent }) => parent >= 0)
    .map(({ parent, index }) => {
      const start = place(points[parent]);
      const end = place(points[index]);
      return makeSvgElement("line", { x1: start.x, y1: start.y, x2: end.x, y2: end.y, class: "pose-bone" });
    });
}
