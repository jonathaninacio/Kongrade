/**
 * The lines of the settings of a mood, in the Properties of a World mood block: what each line changes, and what its
 * slider stands for.
 *
 * The settings themselves are in `core/game/moodSettings.ts`.
 */

import { dataNumber } from "../../../core/formats/numbers.ts";
import { MOOD_HASHES, type MoodValue, type MoodValues, PICTURE_HASHES } from "../../../core/game/moodSettings.ts";

export type MoodControlKey =
  | "brightness"
  | "contrast"
  | "saturation"
  | "sun"
  | "sunDirection"
  | "exposure"
  | "ambient"
  | "below"
  | "mist"
  | "haze"
  | "filter"
  | "flatColours";

/** A line of the settings. */
export type MoodControl = { readonly key: MoodControlKey } & (
  | {
      /** A colour, with a slider for its strength. The colour goes in all the settings of `hashes`. */
      readonly kind: "colour";
      readonly hashes: readonly string[];
      readonly maxStrength: number;
    }
  /** The colour of the mist, with a slider for its distance. */
  | { readonly kind: "colourDistance"; readonly colour: string; readonly distance: string }
  /** A slider for the start of the haze. Its end moves with it. */
  | { readonly kind: "haze" }
  /** A slider for the exposure. Its four settings move together. */
  | { readonly kind: "exposure" }
  /** A slider for each of the three angles of the sun. */
  | { readonly kind: "angles" }
  /** A slider for the first number of a setting of the picture. The other numbers follow it. */
  | { readonly kind: "picture"; readonly hash: string; readonly max: number }
);

/** In the order of the screen. */
export const MOOD_CONTROLS: readonly MoodControl[] = [
  { key: "brightness", kind: "picture", hash: PICTURE_HASHES.brightness, max: 4 },
  { key: "contrast", kind: "picture", hash: PICTURE_HASHES.contrast, max: 10 },
  { key: "saturation", kind: "picture", hash: PICTURE_HASHES.saturation, max: 4.4 },
  { key: "sun", kind: "colour", hashes: [MOOD_HASHES.sunColour], maxStrength: 4 },
  { key: "sunDirection", kind: "angles" },
  { key: "exposure", kind: "exposure" },
  { key: "ambient", kind: "colour", hashes: [MOOD_HASHES.ambientColour], maxStrength: 4 },
  { key: "below", kind: "colour", hashes: MOOD_HASHES.belowColours, maxStrength: 4 },
  { key: "mist", kind: "colourDistance", colour: MOOD_HASHES.mistColour, distance: MOOD_HASHES.mistDistance },
  { key: "haze", kind: "haze" },
  { key: "filter", kind: "colour", hashes: [MOOD_HASHES.filterColour], maxStrength: 2 },
  { key: "flatColours", kind: "colour", hashes: [MOOD_HASHES.flatColours], maxStrength: 2 },
];

/** The settings that a line changes. */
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

/** The value of a setting that is a number. */
export function numberOf(value: MoodValue | undefined): number {
  return typeof value === "number" ? value : 0;
}

/** The numbers of a setting that is a colour, or a setting of the picture. */
export function numbersOf(value: MoodValue | undefined): readonly number[] | undefined {
  return typeof value === "number" ? undefined : value;
}

// ---------- The settings of the picture ----------

/** Where the slider of a setting of the picture stands. */
export function pictureNumber(value: MoodValue | undefined): number {
  return numbersOf(value)?.[0] ?? 0;
}

/**
 * A setting of the picture whose first number becomes `first`. Its other numbers keep the same ratio with it: a
 * contrast of [2.5, 0.5] becomes [10, 2] when `first` is 10. `gameValue` is the setting of the game.
 */
export function withPictureNumber(gameValue: MoodValue | undefined, first: number): readonly number[] {
  const given = numbersOf(gameValue);
  const numbers = given?.length === 4 ? given : [1, 0, 0, 0];
  const [gameFirst = 0, ...others] = numbers;
  // Nothing can keep a ratio with 0.
  return gameFirst === 0 ? [dataNumber(first), ...others] : numbers.map((value) => dataNumber((value * first) / gameFirst));
}

// ---------- The distances ----------

/**
 * The distances of the mist and of the haze, in metres. The sliders are logarithmic, because a metre matters much more
 * near DK than far from DK. `steps` is the number of places of a slider.
 */
export const DISTANCE_RANGE = { min: 2, max: 5000, steps: 1000 } as const;

/**
 * The mist cannot be nearer. In the game, a nearer mist is upside down: what is near is hidden, and what is far is
 * clear.
 */
export const MIST_MIN_DISTANCE = 30;

export function distanceToSlider(distance: number, min: number = DISTANCE_RANGE.min): number {
  const inRange = Math.min(DISTANCE_RANGE.max, Math.max(min, distance));
  return Math.round((Math.log(inRange / min) / Math.log(DISTANCE_RANGE.max / min)) * DISTANCE_RANGE.steps);
}

export function sliderToDistance(position: number, min: number = DISTANCE_RANGE.min): number {
  const distance = min * (DISTANCE_RANGE.max / min) ** (position / DISTANCE_RANGE.steps);
  return Math.round(distance * 10) / 10;
}

/** The length of the haze when the one of the game starts at 0, in metres. */
const USUAL_HAZE_LENGTH = 30;

/** The haze, starting at `start`. Its end keeps the same ratio with its start as in the game. */
export function withHazeStart(gameValues: MoodValues, start: number): MoodValues {
  const [startHash, endHash] = MOOD_HASHES.hazeDistances;
  const gameStart = numberOf(gameValues[startHash]);
  const gameEnd = numberOf(gameValues[endHash]);
  const end = gameStart > 0 ? (start * gameEnd) / gameStart : start + USUAL_HAZE_LENGTH;
  return { [startHash]: dataNumber(start), [endHash]: dataNumber(Math.max(start, end)) };
}

// ---------- The exposure ----------

/** How much lighter the mood is than the one of the game. It is the mean of the four settings. */
export function exposureOffset(values: MoodValues, gameValues: MoodValues): number {
  const offsets = MOOD_HASHES.exposure.map((hash) => numberOf(values[hash]) - numberOf(gameValues[hash]));
  return dataNumber(offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length);
}

/** The four settings of the exposure, lighter than in the game by `offset`. */
export function withExposure(gameValues: MoodValues, offset: number): MoodValues {
  return Object.fromEntries(MOOD_HASHES.exposure.map((hash) => [hash, dataNumber(numberOf(gameValues[hash]) + offset)]));
}
