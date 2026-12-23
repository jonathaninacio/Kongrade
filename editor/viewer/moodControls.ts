/**
 * A mood's settings as the editor shows them (World mood, "Mood"): each one a colour and a slider, or a slider alone,
 * over the settings of `core/game/moodSettings.ts`; and a small preview of what they do (a sphere for DK in front, three
 * cubes farther and farther, a ground and a sky gradient), drawn by `drawMoodPreview` without the game: it gives an
 * idea of the settings, it is not the game's picture.
 */

import { MOOD_HASHES, PICTURE_HASHES, type MoodValue, type MoodValues } from "../../core/game/moodSettings.ts";

/** One line of the settings: what the colour and the slider set. */
export type MoodControl =
  /** A colour times a strength (the slider). */
  | { readonly key: MoodControlKey; readonly kind: "colour"; readonly hashes: readonly string[]; readonly maxStrength: number }
  /** A colour and a distance (the mist). */
  | { readonly key: MoodControlKey; readonly kind: "colourDistance"; readonly colour: string; readonly distance: string }
  /** A distance alone: the haze's start, its end moved with it. */
  | { readonly key: MoodControlKey; readonly kind: "haze" }
  /** The exposure, dark to bright: the four values moved together. */
  | { readonly key: MoodControlKey; readonly kind: "exposure" }
  /** The sun's three angles. */
  | { readonly key: MoodControlKey; readonly kind: "angles" }
  /** A setting of the picture (colour grading): its first number on a slider, the others following it. */
  | { readonly key: MoodControlKey; readonly kind: "picture"; readonly hash: string; readonly max: number };

export type MoodControlKey = "brightness" | "contrast" | "saturation" | "sun" | "sunDirection" | "exposure" | "ambient" | "below" | "mist" | "haze" | "filter" | "flatColours";

/** The lines, in the order shown. */
export const MOOD_CONTROLS: readonly MoodControl[] = [
  { key: "brightness", kind: "picture", hash: PICTURE_HASHES.brightness, max: 4 },
  { key: "contrast", kind: "picture", hash: PICTURE_HASHES.contrast, max: 10 },
  { key: "saturation", kind: "picture", hash: PICTURE_HASHES.saturation, max: 4.4 },
  { key: "sun", kind: "colour", hashes: [MOOD_HASHES.sunColour], maxStrength: 4 },
  { key: "sunDirection", kind: "angles" },
  { key: "exposure", kind: "exposure" },
  { key: "ambient", kind: "colour", hashes: [MOOD_HASHES.ambientColour], maxStrength: 4 },
  { key: "below", kind: "colour", hashes: [...MOOD_HASHES.belowColours], maxStrength: 4 },
  { key: "mist", kind: "colourDistance", colour: MOOD_HASHES.mistColour, distance: MOOD_HASHES.mistDistance },
  { key: "haze", kind: "haze" },
  { key: "filter", kind: "colour", hashes: [MOOD_HASHES.filterColour], maxStrength: 2 },
  { key: "flatColours", kind: "colour", hashes: [MOOD_HASHES.flatColours], maxStrength: 2 },
];

/** The hashes a line sets. */
export function hashesOf(control: MoodControl): readonly string[] {
  switch (control.kind) {
    case "colour":
      return control.hashes;
    case "colourDistance":
      return [control.colour, control.distance];
    case "haze":
      return MOOD_HASHES.hazeDistances;
    case "exposure":
      return MOOD_HASHES.exposure;
    case "angles":
      return MOOD_HASHES.sunAngles;
    case "picture":
      return [control.hash];
  }
}

/** A picture setting's slider: its first number. */
export function pictureNumber(value: MoodValue | undefined): number {
  return Array.isArray(value) ? (value[0] ?? 0) : 0;
}

/**
 * A picture setting with its first number at `number`: the level's value scaled to it, so its other numbers keep
 * their ratio (the contrast's [2.5, 0.5] at 10: [10, 2]; the brightness's [1, 1] at 4: [4, 4]); the level's other
 * numbers kept when its first is 0.
 */
export function withPictureNumber(base: MoodValue | undefined, number: number): readonly number[] {
  const numbers = Array.isArray(base) && base.length === 4 ? base : [1, 0, 0, 0];
  const first = numbers[0] ?? 0;
  if (first === 0) {
    return [round(number), ...numbers.slice(1)];
  }
  return numbers.map((value) => round((value * number) / first));
}

/** The mist's and the haze's distances: from 2 to 5000 map units, on a slider from 0 to 1000 (logarithmic). */
export const DISTANCE_RANGE = { min: 2, max: 5000, steps: 1000 } as const;

/**
 * The mist's slider starts here: closer, the game's mist turns over (the near drowned, the far clear;
 * in game: wrong at 15, right at 30 and 50).
 */
export const MIST_MIN_DISTANCE = 30;

export function distanceToSlider(distance: number, min: number = DISTANCE_RANGE.min): number {
  const clamped = Math.min(DISTANCE_RANGE.max, Math.max(min, distance));
  return Math.round((Math.log(clamped / min) / Math.log(DISTANCE_RANGE.max / min)) * DISTANCE_RANGE.steps);
}

export function sliderToDistance(position: number, min: number = DISTANCE_RANGE.min): number {
  const distance = min * (DISTANCE_RANGE.max / min) ** (position / DISTANCE_RANGE.steps);
  return Math.round(distance * 10) / 10;
}

/** A colour setting as a colour of at most 1 (for a colour picker) and a strength: the colour is `rgb × strength`. */
export interface SplitColour {
  readonly rgb: readonly [number, number, number];
  readonly strength: number;
}

/**
 * A colour of strength 0 (black) has no colour of its own left: it is `hue` (the colour it had before, kept by the
 * editor; white without one) at strength 0, so that the slider brings that colour back rather than staying black.
 */
export function splitColour(value: MoodValue | undefined, hue: readonly [number, number, number] = [1, 1, 1]): SplitColour {
  const numbers = Array.isArray(value) ? value : [1, 1, 1, 1];
  const rgb: [number, number, number] = [numbers[0] ?? 0, numbers[1] ?? 0, numbers[2] ?? 0];
  const strength = Math.max(...rgb);
  if (strength <= 0) {
    return { rgb: [hue[0], hue[1], hue[2]], strength: 0 };
  }
  return { rgb: [rgb[0] / strength, rgb[1] / strength, rgb[2] / strength], strength };
}

/** A colour setting from a colour and a strength; its fourth number is kept from `previous`. */
export function joinColour(colour: SplitColour, previous: MoodValue | undefined): readonly number[] {
  const fourth = Array.isArray(previous) ? (previous[3] ?? 1) : 1;
  return [...colour.rgb.map((channel) => round(channel * colour.strength)), fourth];
}

/** "#rrggbb" for a colour of at most 1 (sRGB, as the game's numbers are shown), and back. */
export function colourToHex(rgb: readonly number[]): string {
  return `#${rgb
    .slice(0, 3)
    .map((channel) => Math.round(Math.min(1, Math.max(0, channel)) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

export function hexToColour(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (match === null) {
    return [1, 1, 1];
  }
  return [Number.parseInt(match[1] ?? "ff", 16) / 255, Number.parseInt(match[2] ?? "ff", 16) / 255, Number.parseInt(match[3] ?? "ff", 16) / 255];
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** The exposure slider: how much the four values are moved from the profile's (one shared amount, their mean). */
export function exposureOffset(values: MoodValues, base: MoodValues): number {
  const offsets = MOOD_HASHES.exposure.map((hash) => numberOf(values[hash]) - numberOf(base[hash]));
  return round(offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length);
}

/** The four values moved by `offset` from the profile's. */
export function withExposure(base: MoodValues, offset: number): Record<string, number> {
  return Object.fromEntries(MOOD_HASHES.exposure.map((hash) => [hash, round(numberOf(base[hash]) + offset)]));
}

/** The haze's end moved with its start (keeping their ratio, or 30 units apart when the start was 0). */
export function withHazeStart(base: MoodValues, start: number): Record<string, number> {
  const [startHash, endHash] = MOOD_HASHES.hazeDistances;
  const baseStart = numberOf(base[startHash]);
  const baseEnd = numberOf(base[endHash]);
  const end = baseStart > 0 ? (start * baseEnd) / baseStart : start + 30;
  return { [startHash]: round(start), [endHash]: round(Math.max(start, end)) };
}

/**
 * No mist and no haze at all: both begin so far that nothing on a map is that far (seen in game:
 * the picture completely clear). Farther than the sliders go, whose end still leaves some.
 */
const CLEAR_AIR: Readonly<Record<string, number>> = {
  [MOOD_HASHES.mistDistance]: 100000,
  [MOOD_HASHES.hazeDistances[0]]: 100000,
  [MOOD_HASHES.hazeDistances[1]]: 100001,
};

/** Whether a mood has neither mist nor haze (`withClearAir`). */
export function hasClearAir(values: MoodValues): boolean {
  return Object.entries(CLEAR_AIR).every(([hash, distance]) => numberOf(values[hash]) >= distance);
}

/**
 * A mood's settings without mist nor haze (`clear`), or with those of its profile again: the settings changed by hand
 * keep only what differs from the profile's, so the distances taken out are the profile's. The mist's colour stays.
 */
export function withClearAir(settings: MoodValues, clear: boolean): Record<string, MoodValue> {
  const others = Object.fromEntries(Object.entries(settings).filter(([hash]) => CLEAR_AIR[hash] === undefined));
  return clear ? { ...others, ...CLEAR_AIR } : others;
}

export function numberOf(value: MoodValue | undefined): number {
  return typeof value === "number" ? value : 0;
}

function close(a: MoodValue | undefined, b: MoodValue | undefined): boolean {
  if (typeof a === "number" && typeof b === "number") {
    return Math.abs(a - b) < 1e-3;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((number, index) => Math.abs(number - (b[index] ?? Number.NaN)) < 1e-3);
  }
  return a === b;
}

/**
 * The settings to keep in the mod: the ones of `values` that differ from the profile's. Empty: none changed.
 */
export function changedSettings(values: MoodValues, base: MoodValues): Record<string, MoodValue> {
  return Object.fromEntries(Object.entries(values).filter(([hash, value]) => !close(value, base[hash])));
}

// ---------- The preview ----------

type Vec = readonly [number, number, number];

interface Hit {
  readonly distance: number;
  readonly normal: Vec;
  readonly albedo: Vec;
}

/** The preview's scene, in map units (metres): the camera at 2 m, looking along +z. */
const CAMERA: Vec = [0, 2.2, 0];
const SPHERE = { centre: [-1.3, 0.9, 6.5] as Vec, radius: 0.9, albedo: [0.42, 0.26, 0.16] as Vec };
const CUBES: readonly { min: Vec; max: Vec; albedo: Vec }[] = [
  { min: [2, 0, 16], max: [5, 3, 19], albedo: [0.62, 0.6, 0.58] },
  { min: [-16, 0, 60], max: [-6, 10, 70], albedo: [0.62, 0.6, 0.58] },
  { min: [20, 0, 220], max: [55, 35, 255], albedo: [0.62, 0.6, 0.58] },
];
const GROUND_ALBEDO: Vec = [0.5, 0.42, 0.32];
/** The sky: the level's own picture in game (unchanged by most settings); here a plain gradient. */
const SKY_TOP: Vec = [0.32, 0.5, 0.9];
const SKY_HORIZON: Vec = [0.86, 0.86, 0.9];

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function sphereHit(origin: Vec, direction: Vec): Hit | null {
  const offset: Vec = [origin[0] - SPHERE.centre[0], origin[1] - SPHERE.centre[1], origin[2] - SPHERE.centre[2]];
  const b = dot(offset, direction);
  const c = dot(offset, offset) - SPHERE.radius * SPHERE.radius;
  const discriminant = b * b - c;
  if (discriminant < 0) {
    return null;
  }
  const distance = -b - Math.sqrt(discriminant);
  if (distance <= 1e-3) {
    return null;
  }
  const point: Vec = [origin[0] + direction[0] * distance, origin[1] + direction[1] * distance, origin[2] + direction[2] * distance];
  const normal: Vec = [(point[0] - SPHERE.centre[0]) / SPHERE.radius, (point[1] - SPHERE.centre[1]) / SPHERE.radius, (point[2] - SPHERE.centre[2]) / SPHERE.radius];
  return { distance, normal, albedo: SPHERE.albedo };
}

function cubeHit(origin: Vec, direction: Vec, cube: (typeof CUBES)[number]): Hit | null {
  let near = -Infinity;
  let far = Infinity;
  let axis = 0;
  for (let index = 0; index < 3; index += 1) {
    const d = direction[index] ?? 0;
    const o = origin[index] ?? 0;
    const low = cube.min[index] ?? 0;
    const high = cube.max[index] ?? 0;
    if (Math.abs(d) < 1e-9) {
      if (o < low || o > high) {
        return null;
      }
      continue;
    }
    const t1 = (low - o) / d;
    const t2 = (high - o) / d;
    const enter = Math.min(t1, t2);
    if (enter > near) {
      near = enter;
      axis = index;
    }
    far = Math.min(far, Math.max(t1, t2));
  }
  if (near > far || near <= 1e-3) {
    return null;
  }
  const normal: [number, number, number] = [0, 0, 0];
  normal[axis] = (direction[axis] ?? 0) > 0 ? -1 : 1;
  return { distance: near, normal, albedo: cube.albedo };
}

function nearestHit(origin: Vec, direction: Vec): Hit | null {
  let best: Hit | null = null;
  const consider = (hit: Hit | null): void => {
    if (hit !== null && (best === null || hit.distance < best.distance)) {
      best = hit;
    }
  };
  consider(sphereHit(origin, direction));
  for (const cube of CUBES) {
    consider(cubeHit(origin, direction, cube));
  }
  if (direction[1] < -1e-6) {
    const distance = -origin[1] / direction[1];
    if (distance > 1e-3) {
      consider({ distance, normal: [0, 1, 0], albedo: GROUND_ALBEDO });
    }
  }
  return best;
}

function rgbOf(value: MoodValue | undefined, fallback: Vec): Vec {
  return Array.isArray(value) ? [value[0] ?? 0, value[1] ?? 0, value[2] ?? 0] : fallback;
}

/** The direction towards the sun: the second angle as its height (its size), the third as its heading. */
export function sunDirection(values: MoodValues): Vec {
  const [, heightHash, headingHash] = MOOD_HASHES.sunAngles;
  const height = (Math.min(89.5, Math.abs(numberOf(values[heightHash]))) * Math.PI) / 180;
  const heading = (numberOf(values[headingHash]) * Math.PI) / 180;
  return [Math.cos(height) * Math.sin(heading), Math.sin(height), -Math.cos(height) * Math.cos(heading)];
}

/**
 * The preview's pixels (RGBA, `width × height`) for a mood's values. Lit by the sun (with shadows), the ambient light
 * and the light from below; then the mist and the haze by distance, the exposure, the filter, the flat colours and the
 * picture's brightness, contrast and saturation.
 */
export function drawMoodPreview(values: MoodValues, width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const sun = rgbOf(values[MOOD_HASHES.sunColour], [1, 1, 1]);
  const toSun = sunDirection(values);
  const ambient = rgbOf(values[MOOD_HASHES.ambientColour], [0.1, 0.1, 0.1]);
  const below = rgbOf(values[MOOD_HASHES.belowColours[0]], [0, 0, 0]);
  const mist = rgbOf(values[MOOD_HASHES.mistColour], [0.6, 0.7, 0.8]);
  const mistDistance = Math.max(1, numberOf(values[MOOD_HASHES.mistDistance]) || 300);
  const hazeStart = numberOf(values[MOOD_HASHES.hazeDistances[0]]) || 300;
  const hazeEnd = Math.max(hazeStart + 1, numberOf(values[MOOD_HASHES.hazeDistances[1]]) || hazeStart + 30);
  const filter = rgbOf(values[MOOD_HASHES.filterColour], [1, 1, 1]);
  const flatColours = rgbOf(values[MOOD_HASHES.flatColours], [1, 1, 1]);
  // The picture's settings, from the Rhinodrome's (brightness 1, contrast 2.5, saturation 1.1).
  const pictureBrightness = Array.isArray(values[PICTURE_HASHES.brightness]) ? pictureNumber(values[PICTURE_HASHES.brightness]) : 1;
  const pictureContrast = (Array.isArray(values[PICTURE_HASHES.contrast]) ? pictureNumber(values[PICTURE_HASHES.contrast]) : 2.5) / 2.5;
  const pictureSaturation = (Array.isArray(values[PICTURE_HASHES.saturation]) ? pictureNumber(values[PICTURE_HASHES.saturation]) : 1.1) / 1.1;
  const exposureValue = MOOD_HASHES.exposure.reduce((sum, hash) => sum + numberOf(values[hash]), 0) / MOOD_HASHES.exposure.length;
  const exposure = 0.7 * 2 ** ((exposureValue + 3) * 0.35);
  const haze: Vec = [mist[0] * 0.5 + 0.5, mist[1] * 0.5 + 0.5, mist[2] * 0.5 + 0.5];
  const aspect = width / height;
  const focal = 1 / Math.tan((55 * Math.PI) / 360);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sx = ((x + 0.5) / width) * 2 - 1;
      const sy = 1 - ((y + 0.5) / height) * 2;
      const raw: Vec = [sx * aspect, sy - 0.2, focal];
      const length = Math.hypot(...raw);
      const direction: Vec = [raw[0] / length, raw[1] / length, raw[2] / length];
      const hit = nearestHit(CAMERA, direction);
      let colour: [number, number, number];
      if (hit === null) {
        const t = Math.min(1, Math.max(0, direction[1] * 2.2));
        colour = [0, 1, 2].map((index) => (SKY_HORIZON[index] ?? 0) * (1 - t) + (SKY_TOP[index] ?? 0) * t) as [number, number, number];
      } else {
        const point: Vec = [CAMERA[0] + direction[0] * hit.distance, CAMERA[1] + direction[1] * hit.distance, CAMERA[2] + direction[2] * hit.distance];
        const facing = Math.max(0, dot(hit.normal, toSun));
        const lifted: Vec = [point[0] + hit.normal[0] * 0.01, point[1] + hit.normal[1] * 0.01, point[2] + hit.normal[2] * 0.01];
        const lit = facing > 0 && nearestHit(lifted, toSun) === null ? facing : 0;
        const fromBelow = Math.max(0, -hit.normal[1]);
        colour = [0, 1, 2].map((index) => {
          const light = (sun[index] ?? 0) * lit * 0.9 + (ambient[index] ?? 0) * 0.6 + (below[index] ?? 0) * fromBelow * 0.6;
          const shaded = (hit.albedo[index] ?? 0) * light * exposure;
          const misted = shaded + ((mist[index] ?? 0) * exposure * 0.9 - shaded) * (1 - Math.exp(-hit.distance / mistDistance));
          const hazeAmount = Math.min(1, Math.max(0, (hit.distance - hazeStart) / (hazeEnd - hazeStart))) * 0.55;
          return misted + ((haze[index] ?? 0) - misted) * hazeAmount;
        }) as [number, number, number];
      }
      const offset = (y * width + x) * 4;
      const graded = [0, 1, 2].map((index) => {
        const filtered = Math.max(0, (colour[index] ?? 0) * (filter[index] ?? 1));
        const shown = filtered ** (1 / 2.2);
        return Math.min(1, Math.max(0, 0.5 + (shown - 0.5) / Math.max(0.02, flatColours[index] ?? 1)));
      });
      const grey = 0.3 * (graded[0] ?? 0) + 0.59 * (graded[1] ?? 0) + 0.11 * (graded[2] ?? 0);
      for (let index = 0; index < 3; index += 1) {
        const saturated = grey + ((graded[index] ?? 0) - grey) * pictureSaturation;
        const contrasted = 0.5 + (saturated - 0.5) * pictureContrast;
        pixels[offset + index] = Math.round(Math.min(1, Math.max(0, contrasted * pictureBrightness)) * 255);
      }
      pixels[offset + 3] = 255;
    }
  }
  return pixels;
}
