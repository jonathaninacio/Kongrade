/**
 * The drawing of an element of the mod in the 3D view of Create.
 */

import type { Object3D } from "three";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";

export interface DrawnElement {
  readonly node: Object3D;
  /** What a click reaches. Without any, a click goes through the element, to what is behind or inside. */
  readonly surfaces: readonly Object3D[];
  /** True for what the game never shows, such as a region. The picture of a camera leaves it out. */
  readonly isEditorOnly: boolean;
}

/** The modes that an element shows in. An element that is not here shows in all of them. */
const modesOfDrawing = new WeakMap<Object3D, readonly EditMode[]>();

export function setDrawingModes(node: Object3D, modes: readonly EditMode[]): void {
  modesOfDrawing.set(node, modes);
}

export function drawingModes(node: Object3D | undefined): readonly EditMode[] | undefined {
  return node === undefined ? undefined : modesOfDrawing.get(node);
}

/** The name of the node of an element, to find it in the view. */
export function drawingName(id: string): string {
  return `placement-${id}`;
}
