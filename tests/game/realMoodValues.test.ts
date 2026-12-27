/** The values that a mood starts with, as the game of the user has them. */

import assert from "node:assert/strict";
import { dataNumber } from "../../core/formats/numbers.ts";
import { MOOD_SETTING_HASHES, type MoodValue, PICTURE_SETTING_HASHES } from "../../core/game/moodSettings.ts";
import { readMoodValues } from "../../core/game/moodValues.ts";
import { testOnGame } from "../support/gameFiles.ts";

/** The numbers of a setting that has several. */
function rounded(setting: MoodValue | undefined): number[] {
  assert.ok(Array.isArray(setting));
  return setting.map(dataNumber);
}

testOnGame("in game files: every setting a mood changes by hand has a value in the desert's dark profile and the Rhinodrome's", ({ romfs }) => {
  const desert = readMoodValues(romfs, "DesertLevel", "DesertLevel01Black");
  // All the moods have the settings of the picture of the Rhinodrome. They are four numbers, and not a colour.
  const every = [...MOOD_SETTING_HASHES, ...PICTURE_SETTING_HASHES].sort();
  assert.deepEqual(Object.keys(desert).sort(), every);
  assert.deepEqual(desert["601b1ed9"], [2.5, 0.5, 0, 0]);
  assert.deepEqual(desert["8e157ff5"], [1, 1, 0, 0]);
  assert.equal(rounded(desert["171c2e4f"])[0], 1.1);
  assert.equal(desert["63aadc70"], 300);
  assert.deepEqual(rounded(desert["d2388346"]), [0.227, 0.69, 1, 0]);
  // The file ".bprojgfxbase" of this profile is the usual one of its level. The list gives it.
  const own = readMoodValues(romfs, "RaceLevel", "Default");
  assert.deepEqual(Object.keys(own).sort(), every);
  assert.throws(() => readMoodValues(romfs, "DesertLevel", "NoSuchProfile"), /has no "\.bprojgfxbase" file/);
});
