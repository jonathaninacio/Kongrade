/**
 * The colours and the sliders of the settings of a mood.
 */

import { MOOD_HASHES, type MoodValue, type MoodValues } from "../../../core/game/moodSettings.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { colourToHex, hexToColour, joinColour, splitColour, type SplitColour } from "../../viewer/mood/moodColours.ts";
import {
  DISTANCE_RANGE,
  distanceToSlider,
  exposureOffset,
  MIST_MIN_DISTANCE,
  type MoodControl,
  numberOf,
  pictureNumber,
  sliderToDistance,
  withExposure,
  withHazeStart,
  withPictureNumber,
} from "../../viewer/mood/moodControls.ts";
import { text } from "../strings.ts";
import { slider } from "./controls.ts";

/** A mood while the user changes its settings. */
export interface MoodEditor {
  /** The Id of the World mood block. */
  readonly id: string;
  /** The settings of the game, before any change. */
  readonly gameValues: MoodValues;
  /** The settings with the changes made by hand. */
  values: MoodValues;
  /** No mist and no haze: their lines are greyed. */
  readonly isClear: boolean;
  /** Draws the preview again. */
  readonly draw: () => void;
  /** Changes some settings, and draws the preview again. */
  readonly set: (changes: MoodValues) => void;
  /** Keeps the settings in the mod. */
  readonly keep: () => void;
}

/** What a line of the settings holds. */
export interface MoodInputs {
  readonly inputs: readonly HTMLInputElement[];
  /** The values written at the end of the line. */
  readonly shown: readonly (HTMLElement | Text)[];
  /** Puts the inputs and the values written back in step with the settings. */
  readonly refresh: () => void;
}

export function moodInputs(editor: MoodEditor, control: MoodControl): MoodInputs {
  switch (control.kind) {
    case "colour":
      return colourAndSlider(editor, control.key, control.hashes, strengthSetting(editor, control.key, control.hashes, control.maxStrength));
    case "colourDistance":
      return colourAndSlider(editor, control.key, [control.colour], mistSetting(editor, control.distance));
    case "haze":
      return settingSlider(editor, hazeSetting(editor));
    case "picture":
      return settingSlider(editor, pictureSetting(editor, control.hash, control.max));
    case "exposure":
      return settingSlider(editor, exposureSetting(editor));
    case "angles":
      return angleSliders(editor);
  }
}

// ---------- The settings that a slider changes ----------

/** What a slider changes, and how its value is written. */
interface SliderSetting {
  readonly low: number;
  readonly high: number;
  readonly step: number;
  /** Where the slider stands for the current settings. */
  readonly position: () => number;
  /** The settings to change when the slider stands at `position`. */
  readonly at: (position: number) => MoodValues;
  readonly written: () => string;
}

function strengthSetting(editor: MoodEditor, key: string, hashes: readonly string[], maxStrength: number): SliderSetting {
  const strength = (): number => colourOf(editor, key, hashes).strength;
  return {
    low: 0,
    high: maxStrength,
    step: 0.05,
    position: strength,
    at: (position) => withColour(editor, hashes, { rgb: colourOf(editor, key, hashes).rgb, strength: position }),
    written: () => `×${strength().toFixed(2)}`,
  };
}

function mistSetting(editor: MoodEditor, hash: string): SliderSetting {
  const distance = (): number => numberOf(editor.values[hash]);
  return {
    low: 0,
    high: DISTANCE_RANGE.steps,
    step: 1,
    position: () => distanceToSlider(distance(), MIST_MIN_DISTANCE),
    at: (position) => ({ [hash]: sliderToDistance(position, MIST_MIN_DISTANCE) }),
    written: () => writtenDistance(editor, distance()),
  };
}

function hazeSetting(editor: MoodEditor): SliderSetting {
  const [startHash] = MOOD_HASHES.hazeDistances;
  const start = (): number => numberOf(editor.values[startHash]);
  return {
    low: 0,
    high: DISTANCE_RANGE.steps,
    step: 1,
    position: () => distanceToSlider(start()),
    at: (position) => withHazeStart(editor.gameValues, sliderToDistance(position)),
    written: () => writtenDistance(editor, start()),
  };
}

function writtenDistance(editor: MoodEditor, distance: number): string {
  return editor.isClear ? text.createInfo.moodClearAirValue : `${Math.round(distance)} m`;
}

function pictureSetting(editor: MoodEditor, hash: string, max: number): SliderSetting {
  const number = (): number => pictureNumber(editor.values[hash]);
  return {
    low: 0,
    high: max,
    step: 0.05,
    position: number,
    at: (position) => ({ [hash]: withPictureNumber(editor.gameValues[hash], position) }),
    written: () => number().toFixed(2),
  };
}

/** How far the exposure is from the one of the game, darker or brighter. */
const EXPOSURE_RANGE = 4;

function exposureSetting(editor: MoodEditor): SliderSetting {
  const offset = (): number => exposureOffset(editor.values, editor.gameValues);
  return {
    low: -EXPOSURE_RANGE,
    high: EXPOSURE_RANGE,
    step: 0.05,
    position: offset,
    at: (position) => withExposure(editor.gameValues, position),
    written: () => `${offset() >= 0 ? "+" : ""}${offset().toFixed(2)}`,
  };
}

function angleSetting(editor: MoodEditor, hash: string): SliderSetting {
  const degrees = (): number => numberOf(editor.values[hash]);
  return {
    low: -180,
    high: 180,
    step: 1,
    position: degrees,
    at: (position) => ({ [hash]: position }),
    written: () => `${Math.round(degrees())}°`,
  };
}

// ---------- The inputs ----------

function settingSlider(editor: MoodEditor, setting: SliderSetting, shown: HTMLElement | Text = document.createTextNode("")): MoodInputs {
  const input = slider(0, setting);
  const write = (): void => {
    shown.textContent = setting.written();
  };
  input.addEventListener("input", () => {
    editor.set(setting.at(Number(input.value)));
    write();
  });
  input.addEventListener("change", editor.keep);
  const refresh = (): void => {
    input.value = String(setting.position());
    write();
  };
  return { inputs: [input], shown: [shown], refresh };
}

/**
 * The three angles of the sun, one slider under the other. Each value has a width of its own, so that nothing moves.
 */
function angleSliders(editor: MoodEditor): MoodInputs {
  const sliders = MOOD_HASHES.sunAngles.map((hash) => settingSlider(editor, angleSetting(editor, hash), makeElement("span", "", "mood-angle")));
  return {
    inputs: sliders.flatMap(({ inputs }) => inputs),
    shown: sliders.flatMap(({ shown }) => shown),
    refresh: () => sliders.forEach(({ refresh }) => refresh()),
  };
}

/** A colour, with a slider for its strength or for its distance. */
function colourAndSlider(editor: MoodEditor, key: string, hashes: readonly string[], setting: SliderSetting): MoodInputs {
  const { inputs, shown, refresh } = settingSlider(editor, setting);
  const picker = makeElement("input");
  picker.type = "color";
  picker.addEventListener("input", () => {
    const { strength } = colourOf(editor, key, hashes);
    const rgb = hexToColour(picker.value);
    lastColours.set(`${editor.id}/${key}`, rgb);
    editor.set(withColour(editor, hashes, { rgb, strength }));
  });
  picker.addEventListener("change", editor.keep);
  return {
    inputs: [picker, ...inputs],
    shown,
    refresh: () => {
      picker.value = colourToHex(colourOf(editor, key, hashes).rgb);
      refresh();
    },
  };
}

// ---------- The colours ----------

/**
 * The last colour of each setting, by "block/setting". A colour with a strength of 0 is black, and black does not tell
 * which colour it was. This one comes back when the strength goes up again.
 */
const lastColours = new Map<string, SplitColour["rgb"]>();

function colourOf(editor: MoodEditor, key: string, hashes: readonly string[]): SplitColour {
  const place = `${editor.id}/${key}`;
  const colour = splitColour(firstValue(editor, hashes), lastColours.get(place));
  if (colour.strength > 0) {
    lastColours.set(place, colour.rgb);
  }
  return colour;
}

/** The same colour for all the settings of the line. */
function withColour(editor: MoodEditor, hashes: readonly string[], colour: SplitColour): MoodValues {
  const value = joinColour(colour, firstValue(editor, hashes));
  return Object.fromEntries(hashes.map((hash) => [hash, value]));
}

function firstValue(editor: MoodEditor, hashes: readonly string[]): MoodValue | undefined {
  return editor.values[hashes[0] ?? ""];
}
