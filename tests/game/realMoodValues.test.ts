/** A mood's starting values, read from the user's game. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { MOOD_SETTING_HASHES, PICTURE_SETTING_HASHES } from "../../core/game/moodSettings.ts";
import { readMoodValues } from "../../core/game/moodValues.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

test("in game files: every setting a mood changes by hand has a value in the desert's dark profile and the Rhinodrome's", (context) => {
  const opened = openConfiguredRomfs();
  if ("skipReason" in opened) {
    context.skip(opened.skipReason);
    return;
  }
  const desert = readMoodValues(opened.romfs, "DesertLevel", "DesertLevel01Black");
  // The picture's settings are the Rhinodrome's grading's, whatever the profile (four numbers, not a colour).
  const every = [...MOOD_SETTING_HASHES, ...PICTURE_SETTING_HASHES].sort();
  assert.deepEqual(Object.keys(desert).sort(), every);
  assert.deepEqual(desert["601b1ed9"], [2.5, 0.5, 0, 0]);
  assert.deepEqual(desert["8e157ff5"], [1, 1, 0, 0]);
  assert.equal(Math.round((desert["171c2e4f"] as number[])[0]! * 100) / 100, 1.1);
  assert.equal(desert["63aadc70"], 300);
  assert.deepEqual((desert["d2388346"] as number[]).map((value) => Math.round(value * 1000) / 1000), [0.227, 0.69, 1, 0]);
  // A profile whose ".bprojgfxbase" is its level's Default one: read through the list.
  const own = readMoodValues(opened.romfs, "RaceLevel", "Default");
  assert.deepEqual(Object.keys(own).sort(), every);
  assert.throws(() => readMoodValues(opened.romfs, "DesertLevel", "NoSuchProfile"), /has no "\.bprojgfxbase" file/);
});
