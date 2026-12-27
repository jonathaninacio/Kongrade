/**
 * Draws the preview of a mood: the small scene of `previewScene.ts`, in the light of the mood.
 *
 * It is not the picture of the game. It only gives an idea of what each setting does, so the numbers of the formulas
 * were chosen by eye.
 */

import { MOOD_HASHES, type MoodValue, type MoodValues, PICTURE_HASHES } from "../../../core/game/moodSettings.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import { dotProduct, mapVector, type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import { numberOf, numbersOf } from "./moodControls.ts";
import { CAMERA, type Hit, nearestHit, pointAlong } from "./previewScene.ts";

/** The settings of a mood, ready for the drawing. The colours are red, green and blue, and can be more than 1. */
interface Look {
  readonly sun: Vector3;
  readonly toSun: Vector3;
  readonly ambient: Vector3;
  readonly below: Vector3;
  readonly exposure: number;
  readonly mist: Vector3;
  readonly mistDistance: number;
  readonly haze: Vector3;
  readonly hazeStart: number;
  readonly hazeEnd: number;
  readonly filter: Vector3;
  readonly flatColours: Vector3;
  /** These three are 1 for the picture of the level where a mod is played. */
  readonly brightness: number;
  readonly contrast: number;
  readonly saturation: number;
}

/** What a mood has when a setting is missing, or 0. */
const USUAL_DISTANCE = 300;
const USUAL_HAZE_LENGTH = 30;
/** The numbers of the picture of the level where a mod is played. */
const LEVEL_PICTURE = { brightness: 1, contrast: 2.5, saturation: 1.1 } as const;

const SKY_TOP: Vector3 = [0.32, 0.5, 0.9];
const SKY_HORIZON: Vector3 = [0.86, 0.86, 0.9];

/** How wide the camera sees, from the bottom to the top of the picture. */
const VIEW_ANGLE = 55;
/** How much the camera looks down. */
const LOOKS_DOWN = 0.2;
/** The numbers of a file are light. A screen needs them with this power. */
const SCREEN_GAMMA = 1 / 2.2;

/** Draws the preview. The result has four numbers for each pixel: red, green, blue and opacity. */
export function drawMoodPreview(values: MoodValues, width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const look = lookOf(values);
  let place = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const direction = rayThrough(((x + 0.5) / width) * 2 - 1, 1 - ((y + 0.5) / height) * 2, width / height);
      const hit = nearestHit(CAMERA, direction);
      const [red, green, blue] = shownColour(hit === null ? skyColour(direction) : litColour(hit, direction, look), look);
      pixels.set([red, green, blue, 255], place);
      place += 4;
    }
  }
  return pixels;
}

function lookOf(values: MoodValues): Look {
  const [hazeStartHash, hazeEndHash] = MOOD_HASHES.hazeDistances;
  const mist = colourOf(values[MOOD_HASHES.mistColour], [0.6, 0.7, 0.8]);
  const hazeStart = numberOf(values[hazeStartHash]) || USUAL_DISTANCE;
  const exposure = MOOD_HASHES.exposure.reduce((sum, hash) => sum + numberOf(values[hash]), 0) / MOOD_HASHES.exposure.length;
  return {
    sun: colourOf(values[MOOD_HASHES.sunColour], [1, 1, 1]),
    toSun: sunDirection(values),
    ambient: colourOf(values[MOOD_HASHES.ambientColour], [0.1, 0.1, 0.1]),
    below: colourOf(values[MOOD_HASHES.belowColours[0]], [0, 0, 0]),
    exposure: 0.7 * 2 ** ((exposure + 3) * 0.35),
    mist,
    mistDistance: Math.max(1, numberOf(values[MOOD_HASHES.mistDistance]) || USUAL_DISTANCE),
    haze: mapVector(mist, (part) => part * 0.5 + 0.5),
    hazeStart,
    hazeEnd: Math.max(hazeStart + 1, numberOf(values[hazeEndHash]) || hazeStart + USUAL_HAZE_LENGTH),
    filter: colourOf(values[MOOD_HASHES.filterColour], [1, 1, 1]),
    flatColours: colourOf(values[MOOD_HASHES.flatColours], [1, 1, 1]),
    brightness: comparedWithLevel(values, "brightness"),
    contrast: comparedWithLevel(values, "contrast"),
    saturation: comparedWithLevel(values, "saturation"),
  };
}

function colourOf(value: MoodValue | undefined, missing: Vector3): Vector3 {
  const numbers = numbersOf(value);
  return numbers === undefined ? missing : vectorFrom((axis) => numbers[axis] ?? 0);
}

function comparedWithLevel(values: MoodValues, setting: keyof typeof LEVEL_PICTURE): number {
  const numbers = numbersOf(values[PICTURE_HASHES[setting]]);
  return (numbers === undefined ? LEVEL_PICTURE[setting] : (numbers[0] ?? 0)) / LEVEL_PICTURE[setting];
}

/** The way to the sun. Its second angle is its height, and its third one is its heading. */
function sunDirection(values: MoodValues): Vector3 {
  const [, heightHash, headingHash] = MOOD_HASHES.sunAngles;
  const height = Math.min(89.5, Math.abs(numberOf(values[heightHash]))) * DEGREES;
  const heading = numberOf(values[headingHash]) * DEGREES;
  return [Math.cos(height) * Math.sin(heading), Math.sin(height), -Math.cos(height) * Math.cos(heading)];
}

/** The ray of a pixel. `x` and `y` go from -1 to 1 in the picture. */
function rayThrough(x: number, y: number, widthForHeight: number): Vector3 {
  const ray: Vector3 = [x * widthForHeight, y - LOOKS_DOWN, 1 / Math.tan((VIEW_ANGLE / 2) * DEGREES)];
  const length = Math.hypot(...ray);
  return mapVector(ray, (value) => value / length);
}

function skyColour(direction: Vector3): Vector3 {
  const height = between0And1(direction[1] * 2.2);
  return mapVector(SKY_HORIZON, (part, channel) => part * (1 - height) + SKY_TOP[channel] * height);
}

/** The colour of a point of the scene, in the light of the mood, then through its mist and its haze. */
function litColour({ distance, normal, colour }: Hit, direction: Vector3, look: Look): Vector3 {
  const sunlight = sunlightOn(pointAlong(CAMERA, direction, distance), normal, look.toSun) * 0.9;
  const fromBelow = Math.max(0, -normal[1]) * 0.6;
  const inMist = 1 - Math.exp(-distance / look.mistDistance);
  const inHaze = between0And1((distance - look.hazeStart) / (look.hazeEnd - look.hazeStart)) * 0.55;
  return mapVector(colour, (part, channel) => {
    const light = look.sun[channel] * sunlight + look.ambient[channel] * 0.6 + look.below[channel] * fromBelow;
    const lit = part * light * look.exposure;
    const misted = lit + (look.mist[channel] * look.exposure * 0.9 - lit) * inMist;
    return misted + (look.haze[channel] - misted) * inHaze;
  });
}

/** How much the sun lights a point, from 0 to 1. It is 0 in a shadow. */
function sunlightOn(point: Vector3, normal: Vector3, toSun: Vector3): number {
  const facing = dotProduct(normal, toSun);
  const isLit = facing > 0 && nearestHit(pointAlong(point, normal, 0.01), toSun) === null;
  return isLit ? facing : 0;
}

/**
 * The colour on the screen, from 0 to 255: with the filter, the flat colours, then the saturation, the contrast and the
 * brightness.
 */
function shownColour(colour: Vector3, { filter, flatColours, saturation, contrast, brightness }: Look): Vector3 {
  const filtered = mapVector(colour, (part, channel) => {
    const onScreen = Math.max(0, part * filter[channel]) ** SCREEN_GAMMA;
    return between0And1(0.5 + (onScreen - 0.5) / Math.max(0.02, flatColours[channel]));
  });
  const grey = dotProduct([0.3, 0.59, 0.11], filtered);
  return mapVector(filtered, (part) => {
    const saturated = grey + (part - grey) * saturation;
    const contrasted = 0.5 + (saturated - 0.5) * contrast;
    return Math.round(between0And1(contrasted * brightness) * 255);
  });
}

function between0And1(value: number): number {
  return Math.min(1, Math.max(0, value));
}
