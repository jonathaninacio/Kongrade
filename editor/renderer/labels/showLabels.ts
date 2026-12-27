/**
 * Shows the labels where their elements are on the screen.
 *
 * A label becomes smaller when its element is far, then becomes a dot. The dots may cover each other. The other labels
 * never do, so that each of them can be clicked.
 */

import type { Vector3 } from "three";
import { labelAppearance, MAX_SHOWN_LABELS, placeLabels } from "../../viewer/screen/labelLayout.ts";
import type { ScreenPoint, ScreenRectangle } from "../../viewer/screen/screenTypes.ts";
import { modState } from "../create/modState.ts";
import { outsideSublayer } from "../map/loadedSublayer.ts";
import { mapState } from "../map/mapState.ts";
import { camera, controls, mapRoot, renderer } from "../scene/scene3d.ts";
import { slice } from "../slice/slicePlane.ts";
import { element, infoPanel, toolsBar, view } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { environmentOf, type FloatingLabel, floatingLabels, LABEL_LIFT, LABEL_SIZES, labelLayer, type LabelledElement } from "./labelLayer.ts";

/** The width and the height of a dot, in pixels. */
const DOT_SIZE = 8;
/** A label that is farther than this from its element is joined to it by a line, in pixels. */
const LINE_FROM = 2;

/** A label that is in the view, and the point of the screen where its element is. */
interface SeenLabel extends ScreenPoint {
  readonly label: FloatingLabel;
  readonly isSelected: boolean;
  readonly distance: number;
  /** Null for a dot. */
  readonly scale: number | null;
}

/** Runs once, when the window opens. */
export function setUpFloatingLabels(): void {
  controls.addEventListener("change", updateLabels);
  new ResizeObserver(updateLabels).observe(view);
  // The wheel still zooms the view when the mouse is over a label.
  labelLayer.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      renderer.domElement.dispatchEvent(new WheelEvent(event.type, event));
    },
    { passive: false },
  );
}

export function updateLabels(): void {
  const labels = floatingLabels.filter(isShown);
  for (const { button, line } of floatingLabels) {
    button.hidden = true;
    line.setAttribute("visibility", "hidden");
  }
  // The tags of the slice are in the same layer.
  labelLayer.hidden = labels.length === 0 && !slice.isShown;
  const seen = labels.map(seenLabel).filter((found) => found !== null);
  seen.filter(({ scale }) => scale === null).forEach(showDot);
  const nearest = seen.filter(({ scale }) => scale !== null).sort((a, b) => selectedFirst(a, b) || a.distance - b.distance);
  showApart(nearest.slice(0, MAX_SHOWN_LABELS));
}

function isShown({ look, center }: FloatingLabel): boolean {
  // While the view looks through a camera, nothing covers the picture.
  if (!windowState.labelsShown || windowState.seenThrough !== null || environmentOf(look.element) !== windowState.environment) {
    return false;
  }
  const isOfMode = look.isInEveryMode === true || look.mode === windowState.currentMode;
  const canShow = windowState.boxesShown || look.mode === "scene" || look.isWithoutBoxes === true;
  const isWanted = look.isOnlyWhenSelected !== true || isSelected(look.element);
  // Only the map is cut by the sublayer that is shown.
  return isOfMode && canShow && isWanted && !isHiddenByIsolation(look.element) && (!mapRoot.visible || !outsideSublayer(center));
}

function isSelected(labelled: LabelledElement): boolean {
  return labelled === (typeof labelled === "string" ? modState.selectedCopy : mapState.selected);
}

function isHiddenByIsolation(labelled: LabelledElement): boolean {
  return typeof labelled === "string" ? modState.isolatedCopies?.has(labelled) === false : mapState.isolated?.has(labelled) === false;
}

function seenLabel(label: FloatingLabel): SeenLabel | null {
  const place = placeOnScreen(label.anchor) ?? placeOnScreen(label.center);
  if (place === null) {
    return null;
  }
  const distance = label.anchor.distanceTo(camera.position);
  const appearance = labelAppearance(distance);
  const selected = isSelected(label.look.element);
  // The label of the selected element always keeps its full size.
  return { ...place, label, distance, isSelected: selected, scale: selected ? 1 : appearance.kind === "dot" ? null : appearance.scale };
}

function placeOnScreen(point: Vector3): ScreenPoint | null {
  const { x, y, z } = point.clone().project(camera);
  const isInView = z < 1 && Math.abs(x) <= 1 && Math.abs(y) <= 1;
  return isInView ? { x: ((x + 1) / 2) * view.clientWidth, y: ((1 - y) / 2) * view.clientHeight } : null;
}

function selectedFirst(first: SeenLabel, second: SeenLabel): number {
  return Number(second.isSelected) - Number(first.isSelected);
}

function showDot({ label: { button }, x, y }: SeenLabel): void {
  button.hidden = false;
  button.classList.add("dot");
  button.classList.remove("selected");
  button.style.transform = "";
  button.style.left = `${Math.round(x - DOT_SIZE / 2)}px`;
  button.style.top = `${Math.round(y - DOT_SIZE / 2)}px`;
}

/**
 * Shows the labels so that none covers another one.
 *
 * The labels near the middle of the view choose their place first, and the others move away from the middle. This way,
 * a label stays on the same side of its neighbours when the view zooms.
 */
function showApart(labels: readonly SeenLabel[]): void {
  const middle = { x: view.clientWidth / 2 - windowState.viewShift, y: view.clientHeight / 2 };
  const fromMiddle = ({ x, y }: ScreenPoint): number => Math.hypot(x - middle.x, y - middle.y);
  const wanted = [...labels]
    .sort((a, b) => selectedFirst(a, b) || fromMiddle(a) - fromMiddle(b))
    .map((seen) => ({
      seen,
      scale: seen.scale ?? 1,
      target: { x: seen.x, y: seen.y - (seen.label.look.lift ?? LABEL_LIFT) * (seen.scale ?? 1), ...sizeOf(seen) },
    }));
  const area = { width: view.clientWidth, height: view.clientHeight, blocked: floatingWindows(), center: middle };
  const places = placeLabels(wanted.map(({ target }) => target), area);
  wanted.forEach(({ seen, scale, target }, index) => {
    const place = places[index];
    if (place === undefined || place === null) {
      return;
    }
    const { button, line } = seen.label;
    button.hidden = false;
    button.classList.remove("dot");
    button.classList.toggle("selected", seen.isSelected);
    button.style.transform = `scale(${scale})`;
    button.style.left = `${place.x}px`;
    button.style.top = `${place.y}px`;
    const end = { x: place.x + target.width / 2, y: place.y + target.height / 2 };
    if (Math.hypot(end.x - target.x, end.y - target.y) > LINE_FROM) {
      drawLine(line, seen, end);
    }
  });
}

function sizeOf({ label, scale }: SeenLabel): { readonly width: number; readonly height: number } {
  const { width, height } = label.size ?? LABEL_SIZES[windowState.currentMode];
  return { width: Math.round(width * (scale ?? 1)), height: Math.round(height * (scale ?? 1)) };
}

/** The windows that cover the view. A label under one of them could not be clicked. */
function floatingWindows(): readonly ScreenRectangle[] {
  const bounds = view.getBoundingClientRect();
  return [element("menu", HTMLElement), toolsBar, infoPanel]
    .filter(({ hidden }) => !hidden)
    .map((panel) => {
      const { left, top, right, bottom } = panel.getBoundingClientRect();
      return { left: left - bounds.left, top: top - bounds.top, right: right - bounds.left, bottom: bottom - bounds.top };
    });
}

function drawLine(line: SVGLineElement, from: ScreenPoint, to: ScreenPoint): void {
  line.setAttribute("x1", String(from.x));
  line.setAttribute("y1", String(from.y));
  line.setAttribute("x2", String(to.x));
  line.setAttribute("y2", String(to.y));
  line.setAttribute("visibility", "visible");
}
