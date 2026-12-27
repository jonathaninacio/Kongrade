/**
 * Three small pictures that show how a rain spreads, drawn from its own settings:
 *   1. from above: where the drops fall;
 *   2. from the side: the slopes that the rain reaches;
 *   3. one drop: its size, and what it leaves.
 */

import { DEGREES } from "../../../core/geometry/angles.ts";
import { makeElement, makeSvgElement } from "../../../ui/makeElement.ts";
import type { RainfallSettings } from "../../viewer/rain/rainfall.ts";
import { mutedText } from "../properties/controls.ts";
import { text } from "../strings.ts";

const WIDTH = 160;
const HEIGHT = 100;
/** The space kept around what is drawn. */
const MARGIN = 6;
/** The smallest size drawn, in metres. A rain can have a setting at zero. */
const SMALLEST = 0.01;

/** The three pictures, then the material that the rain lands on. */
export function rainfallPictures(rainfall: RainfallSettings): HTMLElement {
  const block = makeElement("div", "", "rainfall-pictures");
  block.append(
    spacingPicture(rainfall),
    slopesPicture(rainfall),
    dropPicture(rainfall),
    mutedText(text.rainfall.target(rainfall.target)),
    mutedText(text.rainfall.note),
  );
  return block;
}

function picture(caption: string, ...contents: readonly SVGElement[]): HTMLElement {
  const drawing = makeSvgElement("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: "img", "aria-label": caption });
  drawing.append(...contents);
  const figure = makeElement("figure");
  figure.append(drawing, makeElement("figcaption", caption));
  return figure;
}

function metres(value: number): string {
  return `${Math.round(value * 100) / 100} m`;
}

// ---------- 1. From above ----------

const COLUMNS = 5;
const ROWS = 3;

/** The drops fall around the points of a grid. The dashed circle shows how far they can stray from their point. */
function spacingPicture({ interval, intervalJitter, width }: RainfallSettings): HTMLElement {
  const spacing = Math.max(SMALLEST, interval);
  const stray = Math.max(0, intervalJitter);
  const drop = Math.max(SMALLEST, width);
  // One scale for everything, so that the picture keeps the true proportions.
  const across = (count: number): number => (count - 1) * spacing + 2 * stray + drop;
  const scale = Math.min((WIDTH - 2 * MARGIN) / across(COLUMNS), (HEIGHT - 2 * MARGIN) / across(ROWS));
  const strayCircle = makeSvgElement("circle", { cx: WIDTH / 2, cy: HEIGHT / 2, r: stray * scale, class: "rain-stray" });
  return picture(
    text.rainfall.spacing(metres(interval), metres(intervalJitter)),
    makeSvgElement("rect", { x: 2, y: 2, width: WIDTH - 4, height: HEIGHT - 4, rx: 6, class: "rain-ground" }),
    ...(stray * scale > 0.5 ? [strayCircle] : []),
    ...Array.from({ length: ROWS * COLUMNS }, (_, index) => gridDrop(index, {
      step: spacing * scale,
      stray: stray * scale,
      radius: Math.max(1.5, (drop / 2) * scale),
    })).flat(),
  );
}

interface DropGrid {
  readonly step: number;
  readonly stray: number;
  readonly radius: number;
}

/** A point of the grid, then its drop. */
function gridDrop(index: number, { step, stray, radius }: DropGrid): SVGElement[] {
  const x = WIDTH / 2 + ((index % COLUMNS) - (COLUMNS - 1) / 2) * step;
  const y = HEIGHT / 2 + (Math.floor(index / COLUMNS) - (ROWS - 1) / 2) * step;
  const angle = randomAt(index) * Math.PI * 2;
  const distance = randomAt(index + 100) * stray;
  return [
    makeSvgElement("circle", { cx: x, cy: y, r: 1, class: "rain-grid" }),
    makeSvgElement("circle", { cx: x + Math.cos(angle) * distance, cy: y + Math.sin(angle) * distance, r: radius, class: "rain-drop" }),
  ];
}

/** A random number from 0 to 1. The same place always gives the same number, so the picture does not change. */
function randomAt(place: number): number {
  // These numbers have no meaning: the end of a large sine only looks random.
  const value = Math.sin(place * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

// ---------- 2. From the side ----------

interface GroundSide {
  readonly from: readonly [x: number, y: number];
  readonly to: readonly [x: number, y: number];
  /** Its slope, in degrees. */
  readonly tilt: number;
  /** True when something is above it. */
  readonly isCovered?: true;
}

/** Flat ground, two slopes, a wall, then flat ground under a ceiling. */
const GROUND_SHAPE = "M6 88 L40 88 L66 73 L80 49 L80 30 L128 30 L128 42 L104 42 L104 96 L6 96 Z";
const GROUND_SIDES: readonly GroundSide[] = [
  { from: [6, 88], to: [40, 88], tilt: 0 },
  { from: [40, 88], to: [66, 73], tilt: 30 },
  { from: [66, 73], to: [80, 49], tilt: 60 },
  { from: [80, 49], to: [80, 30], tilt: 90 },
  { from: [80, 30], to: [128, 30], tilt: 0 },
  { from: [128, 30], to: [128, 42], tilt: 90 },
  { from: [128, 42], to: [104, 42], tilt: 180 },
  { from: [104, 88], to: [154, 88], tilt: 0, isCovered: true },
];
/** Where the falling drops are drawn, from the left. */
const FALLING_DROPS = [18, 50, 96, 116, 140] as const;

/** The rain only reaches the sides that are not too steep. It can also leave dry what is under a ceiling. */
function slopesPicture({ slopeLimit, ceilingCheck }: RainfallSettings): HTMLElement {
  const isDry = ({ tilt, isCovered }: GroundSide): boolean => tilt > slopeLimit || (isCovered === true && ceilingCheck > 0);
  return picture(
    text.rainfall.slopes(`${Math.round(slopeLimit)}°`, ceilingCheck > 0 ? metres(ceilingCheck) : null),
    makeSvgElement("path", { d: GROUND_SHAPE, class: "rain-ground" }),
    makeSvgElement("rect", { x: 104, y: 88, width: 50, height: 8, class: "rain-ground" }),
    ...GROUND_SIDES.map((side) => makeSvgElement("line", {
      x1: side.from[0],
      y1: side.from[1],
      x2: side.to[0],
      y2: side.to[1],
      class: isDry(side) ? "rain-dry" : "rain-wet",
    })),
    ...FALLING_DROPS.map((x) => makeSvgElement("line", { x1: x, y1: 6, x2: x, y2: 14, class: "rain-fall" })),
  );
}

// ---------- 3. One drop ----------

/** The ground of this picture, in degrees. */
const GROUND_TILT = -20;
const DROP_X = WIDTH / 2;
const DROP_Y = 70;
/** The larger side of the drop, in the picture. */
const DROP_SIZE = 46;

/**
 * A drop that adds matter is a full shape. A drop that paints is an outline, with a line on the ground that it paints.
 */
function dropPicture(rainfall: RainfallSettings): HTMLElement {
  const { width, height, effect, followsSurface } = rainfall;
  const scale = DROP_SIZE / Math.max(width, height, SMALLEST);
  const halfWidth = (width * scale) / 2;
  const halfHeight = (height * scale) / 2;
  const isMatter = effect === "add";
  const drop = makeSvgElement("g", { transform: `rotate(${followsSurface ? GROUND_TILT : 0} ${DROP_X} ${DROP_Y})` });
  drop.append(
    makeSvgElement("ellipse", { cx: DROP_X, cy: DROP_Y, rx: halfWidth, ry: halfHeight, class: isMatter ? "rain-matter" : "rain-stamp" }),
    makeSvgElement("line", { x1: DROP_X, y1: DROP_Y, x2: DROP_X, y2: DROP_Y - halfHeight - 12, class: "rain-axis" }),
  );
  return picture(
    text.rainfall.drop(dropSize(rainfall), effect, followsSurface),
    makeSvgElement("path", { d: `M0 ${DROP_Y + 28} L${WIDTH} ${DROP_Y - 30} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`, class: "rain-ground" }),
    drop,
    ...(isMatter ? [] : [paintedGround(halfWidth)]),
  );
}

function paintedGround(halfWidth: number): SVGElement {
  const rise = Math.tan(GROUND_TILT * DEGREES) * halfWidth;
  return makeSvgElement("line", { x1: DROP_X - halfWidth, y1: DROP_Y - rise + 1, x2: DROP_X + halfWidth, y2: DROP_Y + rise + 1, class: "rain-wet" });
}

function dropSize({ width, height, widthJitter, heightJitter }: RainfallSettings): string {
  const jitter = Math.max(widthJitter, heightJitter);
  return `${metres(width)} × ${metres(height)}${jitter > 0 ? ` (± ${metres(jitter)})` : ""}`;
}
