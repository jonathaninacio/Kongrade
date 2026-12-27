/**
 * The labels that follow a part of an element while the user drags it, such as the distance of the shot of a barrel.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import type { CopyPart } from "../create/modState.ts";
import { addLabel } from "./addLabel.ts";
import { fitToText, type FloatingLabel } from "./labelLayer.ts";

export interface Following {
  readonly words: (placement: ModPlacement) => string;
  readonly place: (placement: ModPlacement) => Vector3;
  /** Whether a barrel shoots straight. The label then takes the colour of a straight shot. */
  readonly isStraight?: (placement: ModPlacement) => boolean;
  readonly part?: CopyPart;
  readonly isOnlyWhenSelected?: boolean;
}

interface FollowingLabel {
  readonly label: FloatingLabel;
  readonly following: Following;
}

/** These labels, by the Id of their element. */
const followingLabels = new Map<string, readonly FollowingLabel[]>();

export function forgetFollowingLabels(): void {
  followingLabels.clear();
}

export function addFollowingLabel(placement: ModPlacement, following: Following): void {
  const { id } = placement;
  const { part, isOnlyWhenSelected = false } = following;
  const label = addLabel({
    element: id,
    mode: "scene",
    className: "region-tag following-tag",
    title: placement.label,
    content: "",
    anchor: following.place(placement),
    isInEveryMode: true,
    isOnlyWhenSelected,
    ...(part === undefined ? {} : { part }),
  });
  label.line.classList.add("area");
  followingLabels.set(id, [...(followingLabels.get(id) ?? []), { label, following }]);
  updateFollowingLabels(placement);
}

/** Moves the labels of an element to where it is now, and writes what they say now. */
export function updateFollowingLabels(placement: ModPlacement): void {
  for (const { label, following } of followingLabels.get(placement.id) ?? []) {
    const place = following.place(placement);
    label.anchor.set(...place);
    label.center.set(...place);
    label.button.textContent = following.words(placement);
    label.button.classList.toggle("straight", following.isStraight?.(placement) === true);
    label.size = fitToText(label.button);
  }
}
