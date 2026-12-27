/**
 * A list of materials to choose from, each with its picture. A menu of the page cannot show pictures.
 */

import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { materialOfSlot } from "../../viewer/materials/paletteSlots.ts";
import { showWithPalettes } from "../create/modPalettes.ts";
import { materialFold, materialLabel, materialPreview } from "../materials/materialLabels.ts";

export interface MaterialList {
  /** The button that shows the material chosen, with the list that it opens. */
  readonly element: HTMLElement;
  /** What the material chosen does in the game, in a fold to put under the button. */
  readonly facts: HTMLElement;
}

/** `materials` gives the palette of each slot, null when it is not known. */
export function materialList(materials: ReadonlyMap<string, string | null>, chosen: string, choose: (slot: string) => void): MaterialList {
  const button = makeElement("button", "", "piece-material-choice");
  button.title = chosen;
  const list = makeElement("div", "", "popover material-list");
  list.hidden = true;
  const element = makeElement("div", "", "popover-anchor material-list-choice");
  element.append(button, list);
  const facts = materialFold();
  const slots = [...materials.keys()].sort((first, second) => first.localeCompare(second));
  showWithPalettes((palettes) => {
    const nameOf = (slot: string): string | null => gameMaterial(palettes, materials.get(slot) ?? null, slot);
    facts.show(nameOf(chosen), chosen, materials.get(chosen) ?? null);
    button.replaceChildren(...pictureAndName(chosen, nameOf(chosen)));
    list.replaceChildren(
      ...slots.map((slot) =>
        listItem(slot, nameOf(slot), slot === chosen, () => {
          list.hidden = true;
          if (slot !== chosen) {
            choose(slot);
          }
        }),
      ),
    );
  });
  openWithButton(element, button, list);
  return { element, facts: facts.element };
}

function gameMaterial(palettes: VoxelMaterialPresets | null, palette: string | null, slot: string): string | null {
  return palettes === null || palette === null ? null : materialOfSlot(palettes, palette, slot);
}

function pictureAndName(slot: string, material: string | null): HTMLElement[] {
  return [materialPreview(slot, material), ...materialLabel(material, slot)];
}

function listItem(slot: string, material: string | null, isChosen: boolean, choose: () => void): HTMLButtonElement {
  const item = makeElement("button", "", "menu-item material-list-item");
  item.title = slot;
  item.setAttribute("aria-pressed", String(isChosen));
  item.append(...pictureAndName(slot, material));
  item.addEventListener("click", choose);
  return item;
}

/** The button opens the list and closes it. A click anywhere else closes it too. */
function openWithButton(anchor: HTMLElement, button: HTMLButtonElement, list: HTMLElement): void {
  const closeFromOutside = (event: MouseEvent): void => {
    if (!(event.target instanceof Node) || !anchor.contains(event.target)) {
      list.hidden = true;
      document.removeEventListener("mousedown", closeFromOutside);
    }
  };
  button.addEventListener("click", () => {
    list.hidden = !list.hidden;
    if (!list.hidden) {
      document.addEventListener("mousedown", closeFromOutside);
    }
  });
}
