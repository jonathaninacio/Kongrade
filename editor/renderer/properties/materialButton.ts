/**
 * The material of an element in its Properties: a square and a name, which open the material window.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { materialOfSlot } from "../../viewer/materials/paletteSlots.ts";
import { modScenePalettes, showWithPalettes } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { openMaterialWindow } from "../materials/gameMaterials.ts";
import type { MaterialChoice } from "../materials/materialEntries.ts";
import { materialFold, materialLabel, materialSquare } from "../materials/materialLabels.ts";
import type { MaterialRequest } from "../materials/materialWindow.ts";
import { setModDocument } from "../window/actions.ts";

export interface MaterialShown {
  /** The slot of the palette that the element takes. */
  readonly slot: string;
  /** Null when the palette is not known. */
  readonly palette: string | null;
  /** The material of the game, when no palette tells it. */
  readonly knownMaterial?: string | null;
  /** Shown after the name, in grey. */
  readonly note?: string;
}

export interface MaterialButton {
  readonly square: HTMLElement;
  readonly button: HTMLButtonElement;
  /** What the material does in the game, in a fold to put under the button. */
  readonly facts: HTMLElement;
}

export function materialButton({ slot, palette, knownMaterial = null, note }: MaterialShown, open: () => void): MaterialButton {
  const square = makeElement("span", "", "piece-material-square");
  const button = makeElement("button", "", "piece-material-choice");
  button.title = palette === null ? slot : `${slot} · ${palette}`;
  const facts = materialFold();
  showWithPalettes((palettes) => {
    const material = palettes === null || palette === null ? knownMaterial : materialOfSlot(palettes, palette, slot);
    button.replaceChildren(...materialLabel(material, slot), ...(note === undefined ? [] : [makeElement("span", note, "muted")]));
    square.replaceChildren(materialSquare(slot, material));
    facts.show(material, slot, palette);
  });
  button.addEventListener("click", (event) => {
    // The button is inside a label, which would click it a second time.
    event.preventDefault();
    open();
  });
  return { square, button, facts: facts.element };
}

/** The square and the button, as the control of a line. */
export function materialCell({ square, button }: MaterialButton): HTMLDivElement {
  const cell = makeElement("div", "", "rain-material");
  cell.append(square, button);
  return cell;
}

/** A row for one of the materials of an element that has several, then what this material does. */
export function materialRow(name: string, help: string, shown: MaterialShown, open: () => void): HTMLElement[] {
  const { square, button, facts } = materialButton(shown, open);
  const row = makeElement("label", "", "shown-as piece-material");
  if (help !== "") {
    row.title = help;
  }
  row.append(square, makeElement("span", name), button);
  return [row, facts];
}

/** What the choice of a material changes. */
interface MaterialTrial {
  readonly tryIt: (choice: MaterialChoice) => void;
  /** Called when the window is closed without a choice. */
  readonly giveUp: () => void;
  /** Called with the material that is chosen. It is one step of Undo. */
  readonly keep: (choice: MaterialChoice) => void;
}

/** Opens the material window. A material that is tried shows at once, and it makes no step of Undo. */
export async function tryMaterials(asked: Omit<MaterialRequest, "apply">, { tryIt, giveUp, keep }: MaterialTrial): Promise<void> {
  modState.tryingMaterial = true;
  let choice: MaterialChoice | null;
  try {
    choice = await openMaterialWindow({ ...asked, apply: tryIt });
  } finally {
    modState.tryingMaterial = false;
  }
  if (choice === null) {
    giveUp();
  } else {
    keep(choice);
  }
}

/** What the material window opens for, and the mod once a material is chosen. */
export interface MaterialQuestion extends Omit<MaterialRequest, "scenePalettes" | "apply"> {
  readonly withChoice: (choice: MaterialChoice) => ModDocument;
  /** Called after the user chose, and not when they only try a material. */
  readonly whenChosen?: () => void;
}

/**
 * Opens the material window for an element of the mod. Nothing changes when it is closed without a choice.
 *
 * `ask` gives null when the element is no longer there.
 */
export async function chooseMaterial(ask: (mod: ModDocument, scenePalettes: readonly string[]) => MaterialQuestion | null): Promise<void> {
  if (modState.modDocument === null) {
    return;
  }
  const scenePalettes = await modScenePalettes(modState.modDocument);
  const mod = modState.modDocument;
  const question = ask(mod, scenePalettes);
  if (question === null) {
    return;
  }
  const { withChoice, whenChosen, ...asked } = question;
  await tryMaterials({ ...asked, scenePalettes }, {
    tryIt: (tried) => setModDocument(withChoice(tried), "history"),
    giveUp: () => setModDocument(mod, "history"),
    keep: (choice) => {
      setModDocument(withChoice(choice), "edit");
      whenChosen?.();
    },
  });
}
