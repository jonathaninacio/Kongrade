/**
 * The colours of a mood, as the window shows them.
 *
 * A colour of the game can be stronger than white. So the window shows it as two things: a usual colour, and a
 * strength. The colour of the game is the usual colour multiplied by the strength.
 */

import { dataNumber } from "../../../core/formats/numbers.ts";
import type { MoodValue } from "../../../core/game/moodSettings.ts";
import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import { numbersOf } from "./moodControls.ts";

export interface SplitColour {
  /** Red, green and blue, from 0 to 1. */
  readonly rgb: Vector3;
  readonly strength: number;
}

const WHITE: Vector3 = [1, 1, 1];

/**
 * Splits a colour of the game. Black has a strength of 0, and does not tell which usual colour it was made from.
 * `lastColour` gives it, so the colour comes back when the strength goes up again.
 */
export function splitColour(value: MoodValue | undefined, lastColour: Vector3 = WHITE): SplitColour {
  const [red = 0, green = 0, blue = 0] = numbersOf(value) ?? WHITE;
  const strength = Math.max(red, green, blue);
  return strength > 0 ? { rgb: [red / strength, green / strength, blue / strength], strength } : { rgb: lastColour, strength: 0 };
}

/** Makes a colour of the game. Its fourth number is the one of `previous`. */
export function joinColour({ rgb, strength }: SplitColour, previous: MoodValue | undefined): readonly number[] {
  const fourth = numbersOf(previous)?.[3] ?? 1;
  return [...mapVector(rgb, (part) => dataNumber(part * strength)), fourth];
}

/** Writes a usual colour as "#rrggbb". */
export function colourToHex(rgb: Vector3): string {
  return `#${rgb.map((part) => Math.round(Math.min(1, Math.max(0, part)) * 255).toString(16).padStart(2, "0")).join("")}`;
}

/** Reads "#rrggbb". Another text gives white. */
export function hexToColour(hex: string): Vector3 {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    return WHITE;
  }
  const part = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5)];
}
