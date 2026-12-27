/**
 * The properties of a Recycle voxel pair: its two boxes, and the link that the game reads from box A to box B.
 */

import type { Placement } from "../../../core/geometry/affine.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { RECYCLE_VOXEL_NAME } from "../../viewer/blocks/blockKeys.ts";
import { recycleBox, type RecycleBoxName, withRecycleBoxChanged } from "../../viewer/blocks/recycleVoxel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { factList, mutedText } from "./controls.ts";
import { vectorFields } from "./fields.ts";
import { partButtons } from "./partButtons.ts";

export function showRecycleDetails(pair: ModPlacement): void {
  const words = text.recycle;
  const boxes = [
    { value: "source", name: words.boxA },
    { value: "target", name: words.boxB },
  ] as const;
  const chooseBox = (box: RecycleBoxName): void => {
    modState.editedBox = box;
  };
  const box = recycleBox(pair, modState.editedBox);
  const changeBox = (change: Partial<Placement>): void => changeMod((mod) => withRecycleBoxChanged(mod, pair.id, modState.editedBox, change));
  createDetails.append(
    mutedText(words.help),
    makeElement("h3", words.boxes),
    partButtons(boxes, modState.editedBox, chooseBox, words.boxes),
    factList([
      [text.position, vectorFields(box.position, (position) => changeBox({ position }))],
      [text.rotation, vectorFields(box.rotation, (rotation) => changeBox({ rotation }))],
      [words.size, vectorFields(box.scale, (scale) => changeBox({ scale }))],
    ]),
    mutedText(words.gripHelp),
    factList([
      [text.className, RECYCLE_VOXEL_NAME],
      [words.link, "RecycleTarget → B"],
    ]),
  );
}
