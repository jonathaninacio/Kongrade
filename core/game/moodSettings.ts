/**
 * The settings of a mood that the editor lets the user change by hand (World mood, "Mood"), all in the profile's
 * ".bprojgfxbase" file, by hash (seen in game):
 *   - the sun's colour (75406ed9) and its three angles (bd7f8e68, 527902d5, d12c5991);
 *   - the exposure, dark to bright: four values moved together (709c66b5, ed0ccf3a, 3e8ffa4a, 0282c513);
 *   - the ambient light's colour (68c3b62b) and the light from below (a63e4ec4 and 22996291, the same);
 *   - the mist's colour (d2388346, which also tints everything far away) and its distance (63aadc70);
 *   - the light haze's start and end (d6a81521, babada86);
 *   - a colour filter over the whole picture, sky included (442011f7; white: none);
 *   - the flat colours (adf8f6cf; per colour, white: none, lower: more contrast, 0: flat colours).
 * A setting's value is a number or 4 numbers (a colour: red, green, blue, then a fourth one the game keeps; above 1:
 * stronger). The values a profile starts with are read from the user's game (`readMoodValues`, `moodValues.ts`). No
 * Node module here: the editor's page uses it too.
 *
 * And the picture's brightness, contrast and saturation (`PICTURE_HASHES`), in the colour grading file (".baglccr").
 * The grading is a chain of steps each level orders its own way: those hashes mean that
 * only in the level's own grading (the Rhinodrome's Default), which the patcher then gives the sublayer whatever mood
 * it borrows (`levelGrading`). Each is 4 numbers, as the file keeps them.
 */

/** A setting's value: a number, or a colour's 4 numbers. */
export type MoodValue = number | readonly number[];
/** Settings by hash (8 hex digits). */
export type MoodValues = Readonly<Record<string, MoodValue>>;

/** The file the settings are in. */
export const MOOD_SETTINGS_KIND = "bprojgfxbase";

/** The hashes of the settings, by what they do. */
export const MOOD_HASHES = {
  sunColour: "75406ed9",
  sunAngles: ["bd7f8e68", "527902d5", "d12c5991"],
  exposure: ["709c66b5", "ed0ccf3a", "3e8ffa4a", "0282c513"],
  ambientColour: "68c3b62b",
  belowColours: ["a63e4ec4", "22996291"],
  mistColour: "d2388346",
  mistDistance: "63aadc70",
  hazeDistances: ["d6a81521", "babada86"],
  filterColour: "442011f7",
  flatColours: "adf8f6cf",
} as const;

/** Every setting the editor changes. */
export const MOOD_SETTING_HASHES: readonly string[] = [
  MOOD_HASHES.sunColour,
  ...MOOD_HASHES.sunAngles,
  ...MOOD_HASHES.exposure,
  MOOD_HASHES.ambientColour,
  ...MOOD_HASHES.belowColours,
  MOOD_HASHES.mistColour,
  MOOD_HASHES.mistDistance,
  ...MOOD_HASHES.hazeDistances,
  MOOD_HASHES.filterColour,
  MOOD_HASHES.flatColours,
];

/** The settings that are colours (4 numbers); the others are one number. */
export const MOOD_COLOUR_HASHES: ReadonlySet<string> = new Set([
  MOOD_HASHES.sunColour,
  MOOD_HASHES.ambientColour,
  ...MOOD_HASHES.belowColours,
  MOOD_HASHES.mistColour,
  MOOD_HASHES.filterColour,
  MOOD_HASHES.flatColours,
]);

/** The colour grading file, where the picture's settings are. */
export const PICTURE_SETTINGS_KIND = "baglccr";

/**
 * The picture's settings in the level's own colour grading: brightness (the Rhinodrome's [1, 1, 0, 0]; 0: black, 4:
 * white), contrast ([2.5, 0.5, 0, 0]; 0: black, [10, 2]: dark and dense) and saturation ([1.1, 0, 0, 0]; 0: shades of
 * grey, 4.4: garish).
 */
export const PICTURE_HASHES = { brightness: "8e157ff5", contrast: "601b1ed9", saturation: "171c2e4f" } as const;

/** Every picture setting. */
export const PICTURE_SETTING_HASHES: readonly string[] = Object.values(PICTURE_HASHES);

/** The environment a sublayer has without a mood of its own (the Rhinodrome's), and its profile. */
export const OWN_MOOD = { environment: "RaceLevel", profile: "Default" } as const;

const HASH = /^[0-9a-f]{8}$/;

/** Whether a value fits a setting: a finite number, or 4 finite numbers for a colour. */
export function isMoodValue(hash: string, value: unknown): value is MoodValue {
  if (!HASH.test(hash) || !(MOOD_SETTING_HASHES.includes(hash) || PICTURE_SETTING_HASHES.includes(hash))) {
    return false;
  }
  if (MOOD_COLOUR_HASHES.has(hash) || PICTURE_SETTING_HASHES.includes(hash)) {
    return Array.isArray(value) && value.length === 4 && value.every((number) => typeof number === "number" && Number.isFinite(number));
  }
  return typeof value === "number" && Number.isFinite(value);
}
