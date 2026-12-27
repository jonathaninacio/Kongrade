/**
 * The controls that the Properties are made of: a line with its name, buttons, sliders, fields, menus and facts.
 *
 * Each control only tells what the user chose. The panel that made it changes the mod.
 */

import { shownNumbers } from "../../../core/formats/numbers.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";

/** The end of a line. Its width never changes, so the control beside it never moves. */
export function lineEnd(content = ""): HTMLSpanElement {
  return makeElement("span", content, "rain-value");
}

/**
 * A line: its name, its control, and at its end a value or a button. The help shows when the mouse rests on the line.
 */
export function controlLine(name: string, help: string, control: HTMLElement, end: HTMLElement = lineEnd()): HTMLDivElement {
  const line = makeElement("div", "", "rain-line");
  line.title = help;
  line.append(makeElement("span", name, "rain-name"), control, end);
  return line;
}

export function controlLines(...lines: readonly HTMLElement[]): HTMLDivElement {
  const box = makeElement("div", "", "rain-lines");
  box.append(...lines);
  return box;
}

export interface ButtonChoice<Value> {
  readonly value: Value;
  readonly name: string | HTMLElement;
  readonly help?: string;
}

/** Buttons side by side. The chosen one is pressed. `about` tells a screen reader what they choose. */
export function choiceButtons<Value extends string | boolean>(
  choices: readonly ButtonChoice<Value>[],
  chosen: Value,
  choose: (value: Value) => void,
  about = "",
): HTMLElement {
  const group = makeElement(about === "" ? "div" : "nav", "", "choices");
  if (about !== "") {
    group.setAttribute("aria-label", about);
  }
  for (const { value, name, help = "" } of choices) {
    const button = makeElement("button");
    button.type = "button";
    button.title = help;
    button.append(name);
    button.setAttribute("aria-pressed", String(value === chosen));
    button.addEventListener("click", () => {
      if (value !== chosen) {
        choose(value);
      }
    });
    group.append(button);
  }
  return group;
}

/** The lowest and the highest value of a slider or of a number field, and the step from one value to the next. */
export interface NumberRange {
  readonly low: number;
  readonly high: number;
  readonly step: number;
}

export function slider(value: number, { low, high, step }: NumberRange): HTMLInputElement {
  const input = makeElement("input");
  input.type = "range";
  input.min = String(low);
  input.max = String(high);
  input.step = String(step);
  input.value = String(value);
  return input;
}

/** A line with a slider. The value shown follows the slider. The change is kept once the slider is let go. */
export function sliderLine(
  name: string,
  help: string,
  value: number,
  range: NumberRange & { readonly unit: string },
  change: (value: number) => void,
): HTMLDivElement {
  const shown = (read: number): string => `${read.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${range.unit}`;
  return followedSlider(name, help, slider(value, range), shown, change);
}

/** A line with a slider that has only a few values, in metres. It starts on the nearest one. */
export function stopsLine(name: string, help: string, value: number, stops: readonly number[], change: (value: number) => void): HTMLDivElement {
  const distances = stops.map((stop) => Math.abs(stop - value));
  const nearest = distances.indexOf(Math.min(...distances));
  const stopAt = (index: number): number => stops[index] ?? 0;
  const input = slider(nearest, { low: 0, high: stops.length - 1, step: 1 });
  return followedSlider(name, help, input, (index) => `${stopAt(index)} m`, (index) => change(stopAt(index)));
}

function followedSlider(name: string, help: string, input: HTMLInputElement, shown: (read: number) => string, change: (read: number) => void): HTMLDivElement {
  const end = lineEnd(shown(Number(input.value)));
  input.addEventListener("input", () => {
    end.textContent = shown(Number(input.value));
  });
  input.addEventListener("change", () => change(Number(input.value)));
  return controlLine(name, help, input, end);
}

/**
 * A field for a number. What is not a number, or is out of the range, changes nothing. When the step is a whole number,
 * so is the value.
 */
export function numberField(value: number, { low, high, step }: NumberRange, change: (value: number) => void, className = "rain-number"): HTMLInputElement {
  const input = makeElement("input", "", className);
  input.type = "number";
  input.min = String(low);
  input.max = String(high);
  input.step = String(step);
  input.value = String(value);
  input.addEventListener("change", () => {
    const read = readNumber(input);
    if (read !== null && read >= low && read <= high && (Number.isInteger(read) || !Number.isInteger(step))) {
      change(read);
    }
  });
  return input;
}

/** The number typed in a field. Null when there is none. */
export function readNumber(input: HTMLInputElement): number | null {
  const read = Number(input.value);
  return input.value === "" || !Number.isFinite(read) ? null : read;
}

export interface TickBox {
  readonly name: string;
  readonly isTicked: boolean;
  readonly className: string;
  /** Shown when the mouse rests on it. */
  readonly help?: string;
  /** Shown after the name, in grey. */
  readonly note?: string;
  readonly id?: string;
}

/** A box to tick, with its name. It is greyed when `change` is null. */
export function tickBox({ name, isTicked, className, help, note, id }: TickBox, change: ((isTicked: boolean) => void) | null): HTMLLabelElement {
  const label = makeElement("label", "", className);
  const box = makeElement("input");
  box.type = "checkbox";
  box.checked = isTicked;
  box.disabled = change === null;
  box.addEventListener("change", () => change?.(box.checked));
  label.append(box, makeElement("span", name));
  if (help !== undefined) {
    label.title = help;
  }
  if (note !== undefined) {
    label.append(makeElement("span", note, "muted"));
  }
  if (id !== undefined) {
    box.id = id;
  }
  return label;
}

export function menu<Value extends string>(
  choices: readonly (readonly [value: Value, name: string])[],
  chosen: string,
  choose: (value: Value) => void,
  className = "",
): HTMLSelectElement {
  const list = makeElement("select", "", className);
  list.append(...choices.map(([value, name]) => makeOption(value, name)));
  list.value = chosen;
  list.addEventListener("change", () => {
    const choice = choices.find(([value]) => value === list.value);
    if (choice !== undefined) {
      choose(choice[0]);
    }
  });
  return list;
}

/** One square for each colour. The chosen one is outlined. */
export function colourSquares<Name extends string>(
  colours: readonly { readonly name: Name; readonly colour: string; readonly title: string }[],
  chosen: Name,
  choose: (name: Name) => void,
): HTMLDivElement {
  const squares = makeElement("div", "", "script-colours");
  for (const { name, colour, title } of colours) {
    const square = makeElement("button", "", "script-colour");
    square.style.background = colour;
    square.title = title;
    square.setAttribute("aria-pressed", String(name === chosen));
    square.addEventListener("click", () => {
      if (name !== chosen) {
        choose(name);
      }
    });
    squares.append(square);
  }
  return squares;
}

/** A fact: its name, then its value. A value that is not a text is a `dd` element. */
export type Fact = readonly [name: string, value: string | HTMLElement];

export function factList(facts: readonly Fact[]): HTMLDListElement {
  const list = makeElement("dl");
  for (const [name, value] of facts) {
    list.append(makeElement("dt", name), typeof value === "string" ? makeElement("dd", value) : value);
  }
  return list;
}

/** Where an element stands, how it is turned and how it is stretched. */
export function placeFacts({ position, rotation, scale }: Placement): Fact[] {
  return [
    [text.position, shownNumbers(position)],
    [text.rotation, shownNumbers(rotation)],
    [text.scale, shownNumbers(scale)],
  ];
}

/** A control after its caption, on one line. The help shows when the mouse rests on the line. */
export function captionedControl(caption: string | HTMLElement, help: string, ...controls: readonly HTMLElement[]): HTMLLabelElement {
  const label = makeElement("label", "", "shown-as");
  label.title = help;
  label.append(caption, ...controls);
  return label;
}

export function mutedText(content: string): HTMLParagraphElement {
  return makeElement("p", content, "muted");
}
