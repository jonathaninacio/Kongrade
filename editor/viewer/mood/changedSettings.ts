/**
 * The settings that a mod keeps for its mood: only the ones that are not the same as in the game.
 */

import { MOOD_HASHES, type MoodValue, type MoodValues } from "../../../core/game/moodSettings.ts";
import { numberOf, numbersOf } from "./moodControls.ts";

/** Two numbers of a mood that are this close are the same. The game rounds them. */
const TOLERANCE = 1e-3;

export function isSameMoodValue(first: MoodValue | undefined, second: MoodValue | undefined): boolean {
  if (typeof first === "number" && typeof second === "number") {
    return Math.abs(first - second) < TOLERANCE;
  }
  const others = numbersOf(second);
  const numbers = numbersOf(first);
  if (numbers === undefined || others === undefined) {
    return first === second;
  }
  return numbers.length === others.length && numbers.every((number, index) => isSameMoodValue(number, others[index]));
}

/** The settings of `values` that are not the same as in the game. */
export function changedSettings(values: MoodValues, gameValues: MoodValues): MoodValues {
  return Object.fromEntries(Object.entries(values).filter(([hash, value]) => !isSameMoodValue(value, gameValues[hash])));
}

const [HAZE_START, HAZE_END] = MOOD_HASHES.hazeDistances;

/**
 * The distances of a mood without mist nor haze. Both start so far away that nothing of a map is there. The sliders do
 * not go that far, because their largest distance still leaves some mist.
 */
const CLEAR_AIR: ReadonlyMap<string, number> = new Map([
  [MOOD_HASHES.mistDistance, 100_000],
  [HAZE_START, 100_000],
  [HAZE_END, 100_001],
]);

/** True when a mood has no mist and no haze. */
export function hasClearAir(values: MoodValues): boolean {
  return [...CLEAR_AIR].every(([hash, distance]) => numberOf(values[hash]) >= distance);
}

/**
 * The changed settings of a mood, without mist nor haze when `isClear` is true. Otherwise the distances of the mist and
 * of the haze are the ones of the game again. The colour of the mist does not change.
 */
export function withClearAir(changed: MoodValues, isClear: boolean): MoodValues {
  const others = Object.fromEntries(Object.entries(changed).filter(([hash]) => !CLEAR_AIR.has(hash)));
  return isClear ? { ...others, ...Object.fromEntries(CLEAR_AIR) } : others;
}
