/**
 * Three small pictures that show how a material rainfall spreads (editor/viewer/rainfall.ts), drawn from its own values
 * for its Properties:
 *   1. seen from above: the drops on their grid, each one straying inside a dashed circle;
 *   2. seen from the side: the surfaces the rain reaches (up to its steepest slope) and the dry ones (too steep, or
 *      under a ceiling);
 *   3. one drop: the size of what it leaves, standing upright or following the surface, and whether it colours the
 *      surface or adds matter.
 * The colours come from the window's own colours (style.css), so the pictures follow its theme.
 */

import type { RainfallSettings } from "../viewer/rainfall.ts";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const WIDTH = 160;
const HEIGHT = 100;

export interface RainfallWords {
  readonly spacing: (interval: string, jitter: string) => string;
  readonly slopes: (limit: string, ceiling: string | null) => string;
  readonly drop: (size: string, effect: RainfallSettings["effect"], followsSurface: boolean) => string;
  readonly target: (material: string | null) => string;
  readonly note: string;
}

function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  return element;
}

function picture(caption: string, ...children: SVGElement[]): HTMLElement {
  const figure = document.createElement("figure");
  const drawing = svg("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: "img", "aria-label": caption });
  drawing.append(...children);
  const text = document.createElement("figcaption");
  text.textContent = caption;
  figure.append(drawing, text);
  return figure;
}

function metres(value: number): string {
  return `${Math.round(value * 100) / 100} m`;
}

/** A repeatable random number in [0, 1) (the same picture each time). */
function randomAt(index: number): number {
  const value = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** 1. The drops seen from above. */
function spacingPicture(settings: RainfallSettings, words: RainfallWords): HTMLElement {
  const columns = 5;
  const rows = 3;
  // One scale for everything (pixels per metre), so that the grid, the straying and the drops keep their proportions
  // and all fit in the picture.
  const interval = Math.max(0.01, settings.interval);
  const jitter = Math.max(0, settings.intervalJitter);
  const drop = Math.max(0.01, settings.width);
  const scale = Math.min((WIDTH - 12) / ((columns - 1) * interval + 2 * jitter + drop), (HEIGHT - 12) / ((rows - 1) * interval + 2 * jitter + drop));
  const step = interval * scale;
  const stray = jitter * scale;
  const dot = Math.max(1.5, (drop / 2) * scale);
  const left = (WIDTH - step * (columns - 1)) / 2;
  const top = (HEIGHT - step * (rows - 1)) / 2;
  const children: SVGElement[] = [svg("rect", { x: 2, y: 2, width: WIDTH - 4, height: HEIGHT - 4, rx: 6, class: "rain-ground" })];
  // The straying of the middle drop only: one dashed circle around its place on the grid.
  if (stray > 0.5) {
    children.push(svg("circle", { cx: WIDTH / 2, cy: HEIGHT / 2, r: stray, class: "rain-stray" }));
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const index = row * columns + column;
      const x = left + column * step;
      const y = top + row * step;
      children.push(svg("circle", { cx: x, cy: y, r: 1, class: "rain-grid" }));
      const angle = randomAt(index) * Math.PI * 2;
      const distance = randomAt(index + 100) * stray;
      children.push(svg("circle", { cx: x + Math.cos(angle) * distance, cy: y + Math.sin(angle) * distance, r: dot, class: "rain-drop" }));
    }
  }
  return picture(words.spacing(metres(settings.interval), metres(settings.intervalJitter)), ...children);
}

/** 2. The surfaces seen from the side: wet where the slope is gentle enough and nothing covers them. */
function slopesPicture(settings: RainfallSettings, words: RainfallWords): HTMLElement {
  // A profile from left to right: flat ground, a 30° slope, a 60° slope, a wall, and an overhang above flat ground.
  const segments: { from: [number, number]; to: [number, number]; tilt: number; covered?: boolean }[] = [
    { from: [6, 88], to: [40, 88], tilt: 0 },
    { from: [40, 88], to: [66, 73], tilt: 30 },
    { from: [66, 73], to: [80, 49], tilt: 60 },
    { from: [80, 49], to: [80, 30], tilt: 90 },
    { from: [80, 30], to: [128, 30], tilt: 0 },
    { from: [128, 30], to: [128, 42], tilt: 90 },
    { from: [128, 42], to: [104, 42], tilt: 180 },
    { from: [104, 88], to: [154, 88], tilt: 0, covered: true },
  ];
  const children: SVGElement[] = [
    svg("path", { d: "M6 88 L40 88 L66 73 L80 49 L80 30 L128 30 L128 42 L104 42 L104 96 L6 96 Z", class: "rain-ground" }),
    svg("rect", { x: 104, y: 88, width: 50, height: 8, class: "rain-ground" }),
  ];
  for (const segment of segments) {
    const dry = segment.tilt > settings.slopeLimit || (segment.covered === true && settings.ceilingCheck > 0);
    children.push(svg("line", { x1: segment.from[0], y1: segment.from[1], x2: segment.to[0], y2: segment.to[1], class: dry ? "rain-dry" : "rain-wet" }));
  }
  // A few drops falling.
  for (const x of [18, 50, 96, 116, 140]) {
    children.push(svg("line", { x1: x, y1: 6, x2: x, y2: 14, class: "rain-fall" }));
  }
  const ceiling = settings.ceilingCheck > 0 ? metres(settings.ceilingCheck) : null;
  return picture(words.slopes(`${Math.round(settings.slopeLimit)}°`, ceiling), ...children);
}

/** 3. One drop: what it leaves on a tilted surface. */
function dropPicture(settings: RainfallSettings, words: RainfallWords): HTMLElement {
  const surfaceTilt = -20;
  const centerX = WIDTH / 2;
  const centerY = 70;
  const scale = 46 / Math.max(settings.width, settings.height, 0.01);
  const width = settings.width * scale;
  const height = settings.height * scale;
  const turn = settings.followsSurface ? surfaceTilt : 0;
  const children: SVGElement[] = [
    svg("path", { d: `M0 ${centerY + 28} L${WIDTH} ${centerY - 30} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`, class: "rain-ground" }),
  ];
  const group = svg("g", { transform: `rotate(${turn} ${centerX} ${centerY})` });
  if (settings.effect === "add") {
    group.append(svg("ellipse", { cx: centerX, cy: centerY, rx: width / 2, ry: height / 2, class: "rain-matter" }));
  } else {
    // Colour only: the part of the surface inside the shape takes the material; the shape itself is a dashed outline.
    group.append(svg("ellipse", { cx: centerX, cy: centerY, rx: width / 2, ry: height / 2, class: "rain-stamp" }));
  }
  // Up along the shape: the surface's normal, or straight up.
  group.append(svg("line", { x1: centerX, y1: centerY, x2: centerX, y2: centerY - height / 2 - 12, class: "rain-axis" }));
  children.push(group);
  if (settings.effect !== "add") {
    const half = width / 2 / Math.cos((surfaceTilt * Math.PI) / 180);
    const dx = Math.cos((surfaceTilt * Math.PI) / 180) * half;
    const dy = Math.sin((surfaceTilt * Math.PI) / 180) * half;
    children.push(svg("line", { x1: centerX - dx, y1: centerY - dy + 1, x2: centerX + dx, y2: centerY + dy + 1, class: "rain-wet" }));
  }
  const size = `${metres(settings.width)} × ${metres(settings.height)}` + (settings.widthJitter > 0 || settings.heightJitter > 0 ? ` (± ${metres(Math.max(settings.widthJitter, settings.heightJitter))})` : "");
  return picture(words.drop(size, settings.effect, settings.followsSurface), ...children);
}

/** The three pictures, then a line on the material it lands on, and a note on what is not checked. */
export function rainfallPictures(settings: RainfallSettings, words: RainfallWords): HTMLElement {
  const block = document.createElement("div");
  block.className = "rainfall-pictures";
  const target = document.createElement("p");
  target.className = "muted";
  target.textContent = words.target(settings.target);
  const note = document.createElement("p");
  note.className = "muted";
  note.textContent = words.note;
  block.append(spacingPicture(settings, words), slopesPicture(settings, words), dropPicture(settings, words), target, note);
  return block;
}
