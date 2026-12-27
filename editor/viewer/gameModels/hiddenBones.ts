/**
 * Finds the parts of a model that are not shown when the object is at rest.
 *
 * Some models have an object in several states, such as whole and broken, each one on its own bones. Two animations say
 * which bones are shown at rest: "Wait", and "WaitDefault" for the bones that "Wait" does not name.
 */

import { type BfresBoneVisibility, readBoneVisibilityAnimations } from "../../../core/formats/bfres/boneVisibility.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";

/** The first animation that names a bone decides. */
const REST_ANIMATIONS = ["Wait", "WaitDefault"] as const;

export function animationPath(name: string): string {
  return `Model/${name}.anim.bfres.zs`;
}

/** The names of the bones that are hidden. It is empty when the model has neither of the two animations. */
export function hiddenBonesAtRest(source: GameFileSource, model: string): ReadonlySet<string> {
  const path = animationPath(model);
  if (!source.has(path)) {
    return new Set();
  }
  const animations = readBoneVisibilityAnimations(source.readFile(path));
  const visible = new Map<string, boolean>();
  for (const name of REST_ANIMATIONS) {
    const animation = animations.find((candidate) => candidate.name === name);
    for (const [bone, isVisible] of animation === undefined ? [] : bonesOf(animation)) {
      if (!visible.has(bone)) {
        visible.set(bone, isVisible);
      }
    }
  }
  return new Set([...visible].filter(([, isVisible]) => !isVisible).map(([bone]) => bone));
}

function bonesOf({ boneNames, initiallyVisible }: BfresBoneVisibility): (readonly [bone: string, isVisible: boolean])[] {
  return boneNames.map((bone, index) => [bone, initiallyVisible[index] !== false]);
}
