/**
 * Reads which bones an animation shows or hides. The game uses it to change a part of a model, such as an open or a
 * closed mouth. Only the first frame is read.
 */

import { openBfres, PLACE_SIZE, placesOf } from "./bfresFile.ts";
import { BONE_VISIBILITY, HEADER } from "./bfresLayout.ts";

export interface BfresBoneVisibility {
  /** The name of the animation. "Wait" is the one of a character that does nothing. */
  readonly name: string;
  readonly boneNames: readonly string[];
  /** True for each bone that the first frame shows, in the same order. */
  readonly initiallyVisible: readonly boolean[];
}

/** Reads the animations of "Model/<name>.anim.bfres.zs" that show or hide bones. */
export function readBoneVisibilityAnimations(bytes: Uint8Array): BfresBoneVisibility[] {
  const file = openBfres(bytes);
  const count = file.u16(HEADER.boneVisibilityCount);
  const first = count === 0 ? 0 : file.partAt(HEADER.boneVisibilities, "FBVS");
  return placesOf(first, count, BONE_VISIBILITY.size).map((animation) => {
    const names = placesOf(file.placeAt(animation + BONE_VISIBILITY.boneNames), file.u16(animation + BONE_VISIBILITY.boneCount), PLACE_SIZE);
    // Each bone has one bit.
    const values = file.placeAt(animation + BONE_VISIBILITY.firstValues);
    return {
      name: file.textAt(animation + BONE_VISIBILITY.name),
      boneNames: names.map((at) => file.textAt(at)),
      initiallyVisible: names.map((_, bone) => ((file.u8(values + (bone >> 3)) >> (bone & 7)) & 1) === 1),
    };
  });
}
