/**
 * The controls of the Parameters page. Each one has its name on the left.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";

export interface SettingChoice<Value> {
  readonly value: Value;
  readonly name: string;
}

/** A name, then its control. */
export function settingRow(name: string, ...controls: readonly HTMLElement[]): HTMLElement {
  const row = makeElement("div", "", "setting");
  row.append(makeElement("div", name, "setting-label"), ...controls);
  return row;
}

/** A line of help under a setting. */
export function settingHelp(help: string): HTMLElement {
  return makeElement("p", help, "muted");
}

/** A button for each choice. The current one is pressed. */
export function settingChoices<Value>(name: string, choices: readonly SettingChoice<Value>[], current: Value, choose: (value: Value) => void): HTMLElement {
  const group = makeElement("div", "", "choices row");
  group.append(
    ...choices.map((choice) => {
      const button = makeElement("button", choice.name);
      button.setAttribute("aria-pressed", String(choice.value === current));
      button.addEventListener("click", () => choose(choice.value));
      return button;
    }),
  );
  return settingRow(name, group);
}

/** The two choices "Off" and "On". */
export function settingSwitch(name: string, isOn: boolean, choose: (isOn: boolean) => void): HTMLElement {
  const { off, on } = text.settingsPage;
  const choices = [
    { value: false, name: off },
    { value: true, name: on },
  ];
  return settingChoices(name, choices, isOn, choose);
}

/** A box to tick, then what it does. */
export function settingBox(id: string, name: string, help: string, isTicked: boolean, choose: (isTicked: boolean) => void): HTMLElement {
  const box = makeElement("input");
  box.type = "checkbox";
  box.id = id;
  box.checked = isTicked;
  box.addEventListener("change", () => choose(box.checked));
  const line = makeElement("label", "", "setting-check");
  line.append(box, makeElement("span", name));
  const row = makeElement("div", "", "setting");
  row.append(line, settingHelp(help));
  return row;
}

export interface SettingSlider {
  readonly id: string;
  readonly range: { readonly min: number; readonly max: number; readonly step: number };
  readonly value: number;
  /** The value in words, beside the slider. */
  readonly inWords: (value: number) => string;
  /** While the slider moves. */
  readonly moved?: (value: number) => void;
  /** Once the slider is let go. */
  readonly choose: (value: number) => void;
}

export interface SliderParts {
  readonly input: HTMLInputElement;
  readonly line: HTMLElement;
}

export function settingSlider({ id, range, value, inWords, moved, choose }: SettingSlider): SliderParts {
  const input = makeElement("input");
  input.type = "range";
  input.id = id;
  input.min = String(range.min);
  input.max = String(range.max);
  input.step = String(range.step);
  input.value = String(value);
  const shown = makeElement("span", inWords(value), "zoom-speed-value");
  input.addEventListener("input", () => {
    shown.textContent = inWords(Number(input.value));
    moved?.(Number(input.value));
  });
  input.addEventListener("change", () => choose(Number(input.value)));
  const line = makeElement("div", "", "zoom-speed");
  line.append(input, shown);
  return { input, line };
}

/** A folder with its "Change" button. The button is grey when the folder cannot be changed. */
export function settingFolder(name: string, path: string | null, choose: (() => void) | null): HTMLElement {
  const button = makeElement("button", text.change);
  button.disabled = choose === null;
  if (choose !== null) {
    button.addEventListener("click", choose);
  }
  const line = makeElement("div", "", "folder-line");
  line.append(makeElement("span", path ?? text.settingsPage.notChosen, "folder-path"), button);
  const row = settingRow(name, line);
  row.classList.toggle("disabled", choose === null);
  return row;
}
