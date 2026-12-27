/**
 * The labels that float over the 3D view: the names, the numbers and the icons of the elements.
 *
 * An element that is hard to click, such as an area or a camera, is selected with its label. A thin line joins the
 * label to its element when the label had to move away from it.
 */

import * as THREE from "three";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { makeElement, makeSvgElement } from "../../../ui/makeElement.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { Environment } from "../../viewer/screen/environments.ts";
import type { CopyPart } from "../create/modState.ts";
import { view } from "../window/pageElements.ts";

/** An element of the map, or the Id of an element of the mod. */
export type LabelledElement = SceneObject | string;

export interface LabelSize {
  readonly width: number;
  readonly height: number;
}

export interface LabelLook {
  readonly element: LabelledElement;
  readonly mode: EditMode;
  readonly className: string;
  readonly title: string;
  readonly content: string | SVGSVGElement;
  /** The place that the label points at. */
  readonly anchor: Vector3;
  /** Where the label goes when its place is out of the view. Without it, the label is hidden then. */
  readonly center?: Vector3;
  /** How far above its place the label floats, in pixels. */
  readonly lift?: number;
  /** Without it, the label has the size of the labels of the current mode. */
  readonly size?: LabelSize;
  /** The part of the element that a click selects, such as the point that a camera looks at. */
  readonly part?: CopyPart;
  readonly isInEveryMode?: boolean;
  /** Shown even when the boxes are hidden. */
  readonly isWithoutBoxes?: boolean;
  readonly isOnlyWhenSelected?: boolean;
}

export interface FloatingLabel {
  readonly look: LabelLook;
  readonly anchor: THREE.Vector3;
  readonly center: THREE.Vector3;
  size: LabelSize | undefined;
  readonly button: HTMLButtonElement;
  readonly line: SVGLineElement;
}

export const LABEL_SIZES: Readonly<Record<EditMode, LabelSize>> = {
  scene: { width: 28, height: 18 },
  source: { width: 22, height: 22 },
  area: { width: 28, height: 18 },
  action: { width: 22, height: 22 },
};
/** How far above its element a label floats, in pixels. */
export const LABEL_LIFT = 16;
/** The name of a region or of an area is cut with "…" when its label would be wider, in pixels. */
const WIDEST_NAME = 200;

export const labelLayer = makeElement("div");
labelLayer.id = "floating-labels";
export const lineLayer = makeSvgElement("svg");
labelLayer.append(lineLayer);

export const floatingLabels: FloatingLabel[] = [];
/** The numbers on the areas of the map, and on the areas of the mod. */
export const areaNumbers = new Map<LabelledElement, number>();

const textMeasure = makeElement("canvas").getContext("2d");

/** Runs once, when the window opens. */
export function setUpLabelLayer(): void {
  view.append(labelLayer);
}

export function environmentOf(element: LabelledElement): Environment {
  return typeof element === "string" ? "create" : "view";
}

/** Takes the labels of an environment out of the view. */
export function clearLabels(environment: Environment): void {
  const kept = floatingLabels.filter(({ look }) => environmentOf(look.element) !== environment);
  for (const { look, button, line } of floatingLabels) {
    if (environmentOf(look.element) === environment) {
      button.remove();
      line.remove();
    }
  }
  floatingLabels.splice(0, floatingLabels.length, ...kept);
  [...areaNumbers.keys()].filter((element) => environmentOf(element) === environment).forEach((element) => areaNumbers.delete(element));
}

/** The number of an area. The areas of the map and the ones of the mod are counted apart. */
export function numberOfArea(element: LabelledElement): number {
  const environment = environmentOf(element);
  const number = areaNumbers.get(element) ?? [...areaNumbers.keys()].filter((other) => environmentOf(other) === environment).length + 1;
  areaNumbers.set(element, number);
  return number;
}

/** Makes the label as wide as its text, and gives its size. */
export function fitToText(button: HTMLButtonElement): LabelSize {
  const { fontWeight, fontSize, fontFamily, paddingLeft, paddingRight, borderLeftWidth, borderRightWidth } = getComputedStyle(button);
  let textWidth = 0;
  if (textMeasure !== null) {
    textMeasure.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    textWidth = textMeasure.measureText(button.textContent).width;
  }
  const sides = [paddingLeft, paddingRight, borderLeftWidth, borderRightWidth].reduce((sum, side) => sum + (Number.parseFloat(side) || 0), 0);
  // With one pixel more, a name that fits exactly is never cut.
  const width = Math.min(WIDEST_NAME, Math.ceil(textWidth + sides) + 1);
  button.style.setProperty("--tag-width", `${width}px`);
  return { width, height: LABEL_SIZES.scene.height };
}
