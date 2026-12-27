/**
 * The fields that the properties of several elements share: a name, a place, a size, a direction.
 */

import { AXES } from "../../../core/bnzon/transformEdit.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { readNumber } from "./controls.ts";

/**
 * Keeps what was typed in a field, once the keyboard has moved to the next field. The change draws the Properties
 * again, so the field that has the keyboard is a new one. It is found by its Id, and it gets the keyboard back.
 */
export function keepingFocus(change: () => void): void {
  window.setTimeout(() => {
    const focused = document.activeElement;
    const id = focused instanceof HTMLElement && createDetails.contains(focused) ? focused.id : "";
    change();
    if (id !== "") {
      document.getElementById(id)?.focus();
    }
  }, 0);
}

export interface NameField {
  /** The Id of the field in the page (see `keepingFocus`). */
  readonly id: string;
  readonly name: string;
  readonly longest: number;
  /** Shown when the mouse rests on the field. */
  readonly help?: string;
  /** Tells why a name cannot be given. Null when it can. */
  readonly refusalOf?: (typed: string) => string | null;
  readonly rename: (typed: string) => void;
}

/**
 * The field for the name of an element. The name is kept when the user leaves the field, or presses Enter. A name that
 * cannot be given turns the field red, and the help says why.
 */
export function nameField({ id, name, longest, help = "", refusalOf = () => null, rename }: NameField): HTMLInputElement {
  const field = makeElement("input");
  field.type = "text";
  field.id = id;
  field.maxLength = longest;
  field.value = name;
  field.title = help;
  const isRefused = (): boolean => {
    const refusal = refusalOf(field.value);
    field.classList.toggle("invalid", refusal !== null);
    field.title = refusal ?? help;
    return refusal !== null;
  };
  field.addEventListener("input", isRefused);
  field.addEventListener("change", () =>
    keepingFocus(() => {
      const typed = field.value.trim();
      if (!isRefused() && typed !== name) {
        rename(typed);
      }
    }),
  );
  return field;
}

/** A field under its caption. */
export function captioned(caption: string, field: HTMLInputElement | HTMLTextAreaElement): HTMLLabelElement {
  const label = makeElement("label", caption);
  label.append(field);
  return label;
}

/** The captioned fields of an element, one under the other. */
export function fieldForm(...fields: readonly HTMLElement[]): HTMLDivElement {
  const form = makeElement("div", "", "mod-form");
  form.append(...fields);
  return form;
}

/**
 * Three number fields side by side, for x, y and z. The three numbers are kept as soon as one changes, unless one of
 * them is not a number. With `lettered`, each field shows the letter of its axis.
 */
export function vectorFields(values: Vector3, change: (values: Vector3) => void, lettered = false): HTMLElement {
  const [x, y, z] = [vectorField(values[0], AXES[0]), vectorField(values[1], AXES[1]), vectorField(values[2], AXES[2])];
  const cell = makeElement("dd", "", "vector-fields");
  for (const field of [x, y, z]) {
    field.addEventListener("change", () => {
      const [readX, readY, readZ] = [readNumber(x), readNumber(y), readNumber(z)];
      if (readX !== null && readY !== null && readZ !== null) {
        change([readX, readY, readZ]);
      }
    });
    cell.append(lettered ? withLetter(field) : field);
  }
  return cell;
}

function vectorField(value: number, axis: string): HTMLInputElement {
  const field = makeElement("input", "", "vector-input");
  field.type = "number";
  field.step = "any";
  field.value = String(dataNumber(value));
  field.title = axis;
  field.setAttribute("aria-label", axis);
  return field;
}

function withLetter(field: HTMLInputElement): HTMLLabelElement {
  const letter = makeElement("label", field.title, "vector-letter");
  letter.append(field);
  return letter;
}

/** The size of a box, in metres, under its caption. */
export function sizeField(size: Vector3, change: (size: Vector3) => void): HTMLDivElement {
  const field = makeElement("div", "", "mod-form-field");
  field.append(makeElement("span", text.triggerArea.size), vectorFields(size, change));
  return field;
}

/** The turn of a tunnel around the vertical, in degrees. What is typed is brought back between 0 and 360. */
export function directionField(degrees: number, help: string, change: (degrees: number) => void): HTMLElement {
  const field = makeElement("input", "", "direction-input");
  field.type = "number";
  field.step = "1";
  field.value = String(Math.round(degrees * 100) / 100);
  field.title = help;
  field.addEventListener("change", () => {
    const read = readNumber(field);
    if (read !== null) {
      change(((read % 360) + 360) % 360);
    }
  });
  const cell = makeElement("dd");
  cell.append(field, makeElement("span", " °", "muted"));
  return cell;
}
