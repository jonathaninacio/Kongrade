/** The settings of a mood, as the editor shows them, and the preview that it draws with them. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { isMoodValue } from "../../core/game/moodSettings.ts";
import { changedSettings, hasClearAir, withClearAir } from "../../editor/viewer/mood/changedSettings.ts";
import { drawMoodPreview } from "../../editor/viewer/mood/drawMoodPreview.ts";
import { colourToHex, hexToColour, joinColour, splitColour } from "../../editor/viewer/mood/moodColours.ts";
import {
  distanceToSlider,
  exposureOffset,
  MIST_MIN_DISTANCE,
  pictureNumber,
  sliderToDistance,
  withExposure,
  withHazeStart,
  withPictureNumber,
} from "../../editor/viewer/mood/moodControls.ts";
import { MOOD_PRESETS, presetOf } from "../../editor/viewer/mood/moodPresets.ts";

/** The dark mood of the desert (DesertLevel01Black), as the game has it. */
const DESERT = {
  "75406ed9": [0.996, 0.937, 0.875, 1],
  bd7f8e68: 0,
  "527902d5": 89,
  d12c5991: 135,
  "709c66b5": -4,
  ed0ccf3a: -5,
  "3e8ffa4a": -5,
  "0282c513": -3.75,
  "68c3b62b": [0.1, 0.1, 0.1, 0],
  a63e4ec4: [0.2, 0.4, 0.5, 1],
  "22996291": [0.2, 0.4, 0.5, 1],
  d2388346: [0.227, 0.69, 1, 0],
  "63aadc70": 300,
  d6a81521: 320,
  babada86: 350,
  "442011f7": [1, 1, 1, 1],
  adf8f6cf: [1, 1, 1, 1],
};

test("a colour is shown as a colour of at most 1 and a strength, and made again with its fourth number kept", () => {
  assert.deepEqual(splitColour([0, 4, 0, 1]), { rgb: [0, 1, 0], strength: 4 });
  // Black has a strength of 0. It keeps the colour that it had before, or white when it had none. The slider brings
  // this colour back.
  assert.deepEqual(splitColour([0, 0, 0, 1]), { rgb: [1, 1, 1], strength: 0 });
  assert.deepEqual(splitColour([0, 0, 0, 1], [1, 0.5, 0]), { rgb: [1, 0.5, 0], strength: 0 });
  assert.deepEqual(joinColour(splitColour([0, 0, 0, 0.7], [1, 0.5, 0]), [0, 0, 0, 0.7]), [0, 0, 0, 0.7]);
  assert.deepEqual(joinColour({ rgb: [1, 0.5, 0], strength: 1.5 }, [0, 0, 0, 0.7]), [1.5, 0.75, 0, 0.7]);
  assert.deepEqual(joinColour({ rgb: [1, 0.5, 0], strength: 2 }, [0.1, 0.1, 0.1, 0]), [2, 1, 0, 0]);
  assert.equal(colourToHex([1, 0.5, 0]), "#ff8000");
  assert.deepEqual(hexToColour("#ff0000"), [1, 0, 0]);
});

test("the distances' slider is logarithmic and goes back to about the same distance", () => {
  for (const distance of [2, 30, 300, 5000]) {
    assert.ok(Math.abs(sliderToDistance(distanceToSlider(distance)) - distance) / distance < 0.01, String(distance));
  }
  assert.equal(distanceToSlider(1), 0);
  assert.equal(distanceToSlider(10000), 1000);
  // The slider of the mist starts at 30. A nearer mist is upside down in the game. A smaller value is shown at 30.
  assert.equal(sliderToDistance(0, MIST_MIN_DISTANCE), 30);
  assert.equal(distanceToSlider(15, MIST_MIN_DISTANCE), 0);
  assert.equal(sliderToDistance(1000, MIST_MIN_DISTANCE), 5000);
});

test("the exposure moves the four values together; the haze's end follows its start; only what changed is kept", () => {
  const brighter = { ...DESERT, ...withExposure(DESERT, 1.5) };
  assert.equal(brighter["709c66b5"], -2.5);
  assert.equal(brighter["0282c513"], -2.25);
  assert.equal(exposureOffset(brighter, DESERT), 1.5);
  assert.deepEqual(withHazeStart(DESERT, 32), { d6a81521: 32, babada86: 35 });
  assert.deepEqual(changedSettings({ ...DESERT, "63aadc70": 30, "75406ed9": [0.996, 0.937, 0.875, 1] }, DESERT), { "63aadc70": 30 });
});

test("the preview: a blue filter leaves only blue; a short mist hides the far cubes in its colour", () => {
  const width = 64;
  const height = 36;
  const mean = (pixels: Uint8ClampedArray, channel: number): number => {
    let sum = 0;
    for (let index = channel; index < pixels.length; index += 4) {
      sum += pixels[index] ?? 0;
    }
    return sum / (pixels.length / 4);
  };
  const plain = drawMoodPreview(DESERT, width, height);
  assert.equal(plain.length, width * height * 4);
  assert.ok(mean(plain, 0) > 40, "some red without a filter");
  const blue = drawMoodPreview({ ...DESERT, "442011f7": [0, 0, 1, 1] }, width, height);
  assert.equal(mean(blue, 0), 0);
  assert.equal(mean(blue, 1), 0);
  assert.ok(mean(blue, 2) > 0);
  // The middle of the picture is a little above the horizon, where the far cubes are. With a red mist at 5 m, it is
  // red.
  const red = drawMoodPreview({ ...DESERT, d2388346: [1, 0, 0, 0], "63aadc70": 5 }, width, height);
  const at = (pixels: Uint8ClampedArray, x: number, y: number, channel: number): number => pixels[(y * width + x) * 4 + channel] ?? 0;
  assert.ok(at(red, 20, 24, 0) > at(red, 20, 24, 2) + 60, "the ground far away takes the mist's colour");
});

test("a picture slider scales the level's value: the contrast's second number follows, saturation's others stay", () => {
  assert.deepEqual(withPictureNumber([2.5, 0.5, 0, 0], 10), [10, 2, 0, 0]);
  assert.deepEqual(withPictureNumber([1, 1, 0, 0], 4), [4, 4, 0, 0]);
  assert.deepEqual(withPictureNumber([1.1, 0, 0, 0], 0), [0, 0, 0, 0]);
  assert.deepEqual(withPictureNumber([0, 0.5, 0, 0], 2), [2, 0.5, 0, 0]);
  assert.equal(pictureNumber([2.5, 0.5, 0, 0]), 2.5);
});

test("no mist, no haze: their distances out of sight, the other settings kept, and the profile's own again", () => {
  assert.equal(hasClearAir(DESERT), false);
  const clear = withClearAir({ "75406ed9": [1, 0.5, 0.2, 1], "63aadc70": 120 }, true);
  assert.ok(hasClearAir({ ...DESERT, ...clear }));
  assert.ok(Object.entries(clear).every(([hash, value]) => isMoodValue(hash, value)));
  assert.deepEqual(withClearAir(clear, false), { "75406ed9": [1, 0.5, 0.2, 1] });
});

test("a preset is recognised only as chosen; toned down, it is none", () => {
  for (const preset of MOOD_PRESETS) {
    assert.equal(presetOf(preset.settings, preset.mood), preset.key);
    assert.ok(Object.entries(preset.settings).every(([hash, value]) => isMoodValue(hash, value)), preset.key);
  }
  assert.equal(presetOf({ "442011f7": [0.3, 0.3, 1, 1] }), null);
  assert.equal(presetOf(undefined), null);
  // A preset that was made on another mood is only this preset on this mood.
  const cinema = MOOD_PRESETS.find((preset) => preset.key === "midnightCinema");
  assert.ok(cinema !== undefined);
  assert.equal(presetOf(cinema.settings), null);
  assert.equal(presetOf(cinema.settings, { environment: "desertlevel", profile: "desertlevel01black" }), "midnightCinema");
});
