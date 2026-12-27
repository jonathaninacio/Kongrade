/**
 * The colour of a material of the game, and its name in words: "Dark brown".
 *
 * The colour is measured on the texture. The average that the game gives is often far from what the player sees: most
 * of the grasses are nearly black in it.
 */

import type { VoxelMaterialLook } from "../../../core/voxel/materials/materialTypes.ts";
import type { DecodedTexture } from "../gameModels/modelTypes.ts";

/** Red, green and blue, from 0 to 1. */
export type Rgb = readonly [red: number, green: number, blue: number];

export interface NamedColour {
  readonly rgb: Rgb;
  readonly name: string;
}

/**
 * The average colour of the texture, with the tint of the material. Null when the game gives neither a texture nor an
 * average.
 */
export function materialColour({ tint, average }: VoxelMaterialLook, texture: DecodedTexture | null): Rgb | null {
  const seen = texture === null || texture.rgba.length === 0 ? average : averageOf(texture);
  const [red, green, blue] = tint ?? [1, 1, 1];
  return seen === null ? null : [seen[0] * red, seen[1] * green, seen[2] * blue];
}

function averageOf({ rgba }: DecodedTexture): Rgb {
  const sums: [number, number, number] = [0, 0, 0];
  for (let at = 0; at < rgba.length; at += 4) {
    sums[0] += rgba[at] ?? 0;
    sums[1] += rgba[at + 1] ?? 0;
    sums[2] += rgba[at + 2] ?? 0;
  }
  const highest = 255 * (rgba.length / 4);
  return [sums[0] / highest, sums[1] / highest, sums[2] / highest];
}

export function namedColour(rgb: Rgb | null): NamedColour | null {
  return rgb === null ? null : { rgb, name: colourName(rgb) };
}

// ---------- The name of a colour ----------

/**
 * A colour is a grey when its strongest and its weakest channel are nearly the same. The difference is compared to the
 * strongest one, so a very dark green is still a green.
 */
const GREY_SHARE = 0.18;
const GREY_DIFFERENCE = 0.015;

/** A name for each part of a range: the name counts up to its limit. */
type NamedRange = readonly (readonly [below: number, name: string])[];

/** By lightness. */
const GREYS: NamedRange = [[0.12, "Black"], [0.3, "Dark grey"], [0.62, "Grey"], [0.85, "Light grey"], [Infinity, "White"]];
const BROWNS: NamedRange = [[0.15, "Very dark brown"], [0.28, "Dark brown"], [Infinity, "Brown"]];
const DARK_SHADES: NamedRange = [[0.15, "Very dark "], [0.3, "Dark "]];
const PALE_ABOVE = 0.8;
const LIGHT_ABOVE = 0.65;
const BRIGHT_ABOVE = { saturation: 0.7, lightness: 0.4 } as const;
/** By hue, in degrees. */
const HUES: NamedRange = [
  [15, "red"],
  [40, "orange"],
  [65, "yellow"],
  [160, "green"],
  [195, "blue-green"],
  [255, "blue"],
  [290, "purple"],
  [335, "magenta"],
  [Infinity, "red"],
];

/** An orange or a yellow has a name of its own when it is dark (brown) or pale (beige). */
const WARM_HUES = [15, 65] as const;
const BROWN_BELOW = 0.4;
const BEIGE_ABOVE = 0.7;
const LIGHT_BEIGE_ABOVE = 0.85;
const BEIGE_SATURATION_BELOW = 0.85;
/** A magenta that is lighter than this is a pink. */
const PINK_ABOVE = 0.55;

function nameIn(range: NamedRange, value: number): string {
  return range.find(([below]) => value < below)?.[1] ?? "";
}

export function colourName(rgb: Rgb): string {
  const [red, green, blue] = [clamped(rgb[0]), clamped(rgb[1]), clamped(rgb[2])];
  const high = Math.max(red, green, blue);
  const difference = high - Math.min(red, green, blue);
  const lightness = high - difference / 2;
  if (difference < GREY_DIFFERENCE || difference < GREY_SHARE * high) {
    return nameIn(GREYS, lightness);
  }
  const saturation = difference / (1 - Math.abs(2 * lightness - 1));
  const hue = hueOf([red, green, blue], high, difference);
  return warmName(hue, lightness, saturation) ?? withCapital(`${shadeName(lightness, saturation)}${hueName(hue, lightness)}`);
}

function clamped(channel: number): number {
  return Math.min(1, Math.max(0, channel));
}

/** In degrees: 0 is red, 120 is green and 240 is blue. `high` is the strongest channel. */
function hueOf([red, green, blue]: Rgb, high: number, difference: number): number {
  // How far the hue is from the one of the strongest channel: at most 60 degrees on each side.
  const awayFrom = (after: number, before: number): number => (60 * (after - before)) / difference;
  if (high === red) {
    return (awayFrom(green, blue) + 360) % 360;
  }
  return high === green ? awayFrom(blue, red) + 120 : awayFrom(red, green) + 240;
}

function warmName(hue: number, lightness: number, saturation: number): string | null {
  if (hue < WARM_HUES[0] || hue >= WARM_HUES[1]) {
    return null;
  }
  if (lightness < BROWN_BELOW) {
    return nameIn(BROWNS, lightness);
  }
  if (lightness > BEIGE_ABOVE && saturation < BEIGE_SATURATION_BELOW) {
    return lightness > LIGHT_BEIGE_ABOVE ? "Light beige" : "Beige";
  }
  return null;
}

function hueName(hue: number, lightness: number): string {
  const name = nameIn(HUES, hue);
  return name === "magenta" && lightness > PINK_ABOVE ? "pink" : name;
}

function shadeName(lightness: number, saturation: number): string {
  if (lightness > PALE_ABOVE) {
    return "Pale ";
  }
  if (lightness > LIGHT_ABOVE) {
    return "Light ";
  }
  const isVivid = saturation > BRIGHT_ABOVE.saturation && lightness > BRIGHT_ABOVE.lightness;
  return isVivid ? "Bright " : nameIn(DARK_SHADES, lightness);
}

function withCapital(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
