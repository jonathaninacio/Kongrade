/**
 * The form with the details of a mod: its name, its author, its version... Create and Export show the same one.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ModInfo } from "../../viewer/document/modInfo.ts";
import { text } from "../strings.ts";

/** The details that have one field each. */
type DetailKey = Exclude<keyof ModInfo, "sublayerNames" | "idKey">;

interface DetailField {
  readonly key: DetailKey;
  readonly kind: "text" | "number" | "textarea";
  readonly isNeeded?: true;
}

const COUNT_FIELD: DetailField = { key: "layerCount", kind: "number" };

const FIELDS_AFTER_NAMES: readonly DetailField[] = [
  { key: "author", kind: "text", isNeeded: true },
  { key: "version", kind: "text" },
  { key: "releaseNotes", kind: "textarea" },
  { key: "description", kind: "textarea" },
  { key: "contact", kind: "text" },
  { key: "website", kind: "text" },
];

/** The form shows this many names at most, even while the user types a very large number of strata. */
const MAX_SHOWN_NAMES = 99;
const TEXT_ROWS = 4;

/** The details that the form holds now. Each letter that the user types changes them. */
interface EditedDetails {
  now: ModInfo;
  readonly change: (next: ModInfo) => void;
}

/** `changed` receives the details after each letter. `afterName` is shown under the name. */
export function modDetailsForm(shown: ModInfo, changed: (next: ModInfo) => void, afterName: HTMLElement | null = null): HTMLElement[] {
  const details: EditedDetails = {
    now: shown,
    change: (next) => {
      details.now = next;
      changed(next);
    },
  };
  const names = makeElement("div", "", "mod-form-names");
  const showNames = (): void => names.replaceChildren(...nameFields(details));
  showNames();
  const form = makeElement("div", "", "mod-form");
  form.append(
    detailField(details, { key: "name", kind: "text", isNeeded: true }),
    ...(afterName === null ? [] : [afterName]),
    detailField(details, COUNT_FIELD, showNames),
    names,
    ...FIELDS_AFTER_NAMES.map((field) => detailField(details, field)),
  );
  return [form];
}

/** One name for each stratum of the mod. */
function nameFields(details: EditedDetails): HTMLElement[] {
  const { layerCount } = details.now;
  const count = isCount(layerCount) ? Math.min(layerCount, MAX_SHOWN_NAMES) : 0;
  return Array.from({ length: count }, (_, index) => {
    const input = textInput();
    input.id = `mod-sublayerName-${index + 1}`;
    input.value = details.now.sublayerNames[index] ?? "";
    input.addEventListener("input", () => {
      const old = details.now.sublayerNames;
      const sublayerNames = Array.from({ length: Math.max(count, old.length) }, (__, at) => (at === index ? input.value : (old[at] ?? "")));
      details.change({ ...details.now, sublayerNames });
    });
    return labelled(text.modFacts.sublayerName(index + 1), input);
  });
}

function detailField(details: EditedDetails, { key, kind, isNeeded }: DetailField, afterChange: () => void = () => {}): HTMLElement {
  const input = INPUTS[kind]();
  input.id = `mod-${key}`;
  input.value = String(details.now[key] ?? "");
  input.addEventListener("input", () => {
    const value = kind === "number" ? Number(input.value) : input.value;
    const isWrong = typeof value === "number" ? !isCount(value) : isNeeded === true && value.trim() === "";
    input.classList.toggle("invalid", isWrong);
    details.change({ ...details.now, [key]: value });
    afterChange();
  });
  return labelled(text.modFacts[key], input);
}

function isCount(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

/** Makes the input of each kind of field. */
const INPUTS: Readonly<Record<DetailField["kind"], () => HTMLInputElement | HTMLTextAreaElement>> = {
  text: textInput,
  number: () => {
    const input = makeElement("input");
    input.type = "number";
    input.min = "1";
    input.step = "1";
    return input;
  },
  textarea: () => {
    const area = makeElement("textarea");
    area.rows = TEXT_ROWS;
    return area;
  },
};

function textInput(): HTMLInputElement {
  const input = makeElement("input");
  input.type = "text";
  return input;
}

function labelled(words: string, input: HTMLElement): HTMLElement {
  const label = makeElement("label", words);
  label.append(input);
  return label;
}
