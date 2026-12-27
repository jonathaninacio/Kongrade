/**
 * The settings of a sublayer's mood, changed by hand: a small preview, then one line for each setting.
 *
 * A slider that moves draws the preview again. Once it is let go, the mod keeps the settings that differ from the
 * game's.
 */

import type { MoodValue, MoodValues } from "../../../core/game/moodSettings.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changedSettings, hasClearAir, withClearAir } from "../../viewer/mood/changedSettings.ts";
import { drawMoodPreview } from "../../viewer/mood/drawMoodPreview.ts";
import { hashesOf, MOOD_CONTROLS, type MoodControl } from "../../viewer/mood/moodControls.ts";
import type { WorldResetMood } from "../../viewer/mood/worldMood.ts";
import { text } from "../strings.ts";
import { api } from "../window/viewerApi.ts";
import { changeMoodSettings } from "./changeMood.ts";
import { mutedText, tickBox } from "./controls.ts";
import { type MoodEditor, moodInputs } from "./moodInputs.ts";

const PREVIEW_WIDTH = 192;
const PREVIEW_HEIGHT = 108;

/** The values of the moods of the game, by "environment/profile". Each one is read once. */
const gameValuesRead = new Map<string, MoodValues>();

export function moodSettingsBlock(placement: ModPlacement, mood: WorldResetMood): HTMLElement {
  const words = text.createInfo;
  const block = makeElement("div", "", "mood-settings");
  const title = makeElement("div", words.moodSettings, "mood-settings-title");
  title.title = words.moodSettingsHelp;
  const preview = makeElement("canvas", "", "mood-preview");
  preview.width = PREVIEW_WIDTH;
  preview.height = PREVIEW_HEIGHT;
  preview.title = words.moodPreviewHelp;
  const lines = makeElement("div", "", "mood-lines");
  block.append(title, preview, lines);
  const fill = (gameValues: MoodValues): void => fillLines(lines, newEditor(placement, mood, gameValues, preview));
  const key = `${mood.environment}/${mood.profile}`;
  const known = gameValuesRead.get(key);
  if (known !== undefined) {
    // The Properties are drawn again at each change. The lines are there at once, so nothing moves on the screen.
    fill(known);
    return block;
  }
  void api.moodValues(mood.environment, mood.profile).then(
    (gameValues) => {
      gameValuesRead.set(key, gameValues);
      fill(gameValues);
    },
    () => lines.append(mutedText(words.moodValuesMissing)),
  );
  return block;
}

function newEditor(placement: ModPlacement, mood: WorldResetMood, gameValues: MoodValues, preview: HTMLCanvasElement): MoodEditor {
  const editor: MoodEditor = {
    id: placement.id,
    gameValues,
    values: { ...gameValues, ...mood.settings },
    isClear: hasClearAir({ ...gameValues, ...mood.settings }),
    draw: () => drawPreview(preview, editor.values),
    set: (changes) => {
      editor.values = { ...editor.values, ...changes };
      editor.draw();
    },
    keep: () => keepingScroll(preview, () => changeMoodSettings(placement, mood, changedSettings(editor.values, gameValues))),
  };
  return editor;
}

function drawPreview(preview: HTMLCanvasElement, values: MoodValues): void {
  const pixels = drawMoodPreview(values, preview.width, preview.height);
  preview.getContext("2d")?.putImageData(new ImageData(pixels, preview.width, preview.height), 0, 0);
}

/** Changes the mod without moving the Properties: they are drawn again, then scrolled back to where they were. */
function keepingScroll(inside: HTMLElement, change: () => void): void {
  const panel = scrollingParentOf(inside);
  const scrolled = panel?.scrollTop ?? 0;
  change();
  if (panel !== null) {
    panel.scrollTop = scrolled;
  }
}

function scrollingParentOf(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    const overflow = getComputedStyle(parent).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
  }
  return null;
}

// ---------- The lines ----------

function fillLines(lines: HTMLElement, editor: MoodEditor): void {
  const refreshes: (() => void)[] = [];
  const refreshAll = (): void => refreshes.forEach((refresh) => refresh());
  for (const control of MOOD_CONTROLS) {
    if (control.kind === "colourDistance") {
      lines.append(clearAirBox(editor));
    }
    const { line, refresh } = settingLine(editor, control, refreshAll);
    lines.append(line);
    refreshes.push(refresh);
  }
  refreshAll();
  editor.draw();
}

/** "No mist, no haze", just above the lines of the mist and of the haze. */
function clearAirBox(editor: MoodEditor): HTMLElement {
  const words = text.createInfo;
  const box = { name: words.moodClearAir, note: words.moodClearAirHelp, isTicked: editor.isClear, className: "mood-clear-air" };
  return tickBox(box, (isClear) => {
    editor.values = { ...editor.gameValues, ...withClearAir(changedSettings(editor.values, editor.gameValues), isClear) };
    editor.keep();
  });
}

/**
 * One setting: its name, its colour or its sliders, its value, and the button that gives back the value of the game.
 */
function settingLine(editor: MoodEditor, control: MoodControl, refreshAll: () => void): { readonly line: HTMLElement; readonly refresh: () => void } {
  const [name = "", help = ""] = text.createInfo.moodControls[control.key];
  const { inputs, shown, refresh } = moodInputs(editor, control);
  const line = makeElement("div", "", control.kind === "angles" ? "mood-line mood-angles-line" : "mood-line");
  line.title = help;
  const cell = makeElement("div", "", "mood-inputs");
  cell.append(...inputs);
  const value = makeElement("span", "", "mood-value");
  value.append(...shown);
  line.append(makeElement("span", name, "mood-name"), cell, value, resetButton(editor, control, refreshAll));
  if (editor.isClear && (control.kind === "colourDistance" || control.kind === "haze")) {
    line.classList.add("disabled");
    for (const input of line.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")) {
      input.disabled = true;
    }
  }
  return { line, refresh };
}

function resetButton(editor: MoodEditor, control: MoodControl, refreshAll: () => void): HTMLElement {
  const button = makeElement("button", "", "icon-button mood-reset");
  button.type = "button";
  button.title = text.createInfo.moodReset;
  button.append(icon("undo", 14));
  button.addEventListener("click", () => {
    const { gameValues, values } = editor;
    const given: readonly (readonly [string, MoodValue])[] = hashesOf(control).map((hash) => [hash, gameValues[hash] ?? values[hash] ?? 0]);
    editor.set(Object.fromEntries(given));
    refreshAll();
    editor.keep();
  });
  return button;
}
