/**
 * A material as the panels show it: its square, its name, and what it does in the game.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { materialOfSlot } from "../../viewer/materials/paletteSlots.ts";
import { showWithPalettes } from "../create/modPalettes.ts";
import { materialColor } from "../scene/materialColors.ts";
import { text } from "../strings.ts";
import { windowState } from "../window/windowState.ts";
import { edibleMark } from "./edibleMark.ts";
import { gameMaterials } from "./gameMaterials.ts";
import { materialFacts } from "./materialFacts.ts";
import { materialPicture } from "./pictures.ts";

/**
 * The square of a slot, as the 3D view shows it: the picture of its material with the Render on, or else its colour.
 */
export function materialSquare(slot: string, material: string | null): HTMLElement {
  return windowState.gameRenderShown ? materialPreview(slot, material) : colourSquare(slot);
}

/** The square of a slot, with the picture of its material even when the 3D view does not show it. */
export function materialPreview(slot: string, material: string | null): HTMLElement {
  if (material === null) {
    return colourSquare(slot);
  }
  const picture = materialPicture(gameMaterials, material, "swatch material-swatch-picture");
  picture.title = material;
  return picture;
}

function colourSquare(slot: string): HTMLElement {
  const square = makeElement("span", "", "swatch");
  square.style.background = `#${materialColor(slot).getHexString()}`;
  return square;
}

/** The name of a material and whether DK eats it. The slot stands for a material that is not known. */
export function materialLabel(material: string | null, slot: string): HTMLElement[] {
  return [makeElement("span", material ?? slot), edibleMark(gameMaterials, material, true)];
}

export interface MaterialFold {
  readonly element: HTMLElement;
  /** Shows the facts of a material. The fold is hidden for none. */
  readonly show: (material: string | null, slot: string, palette: string | null) => void;
}

/** A fold with the facts of a material. It is open at first, except in a long list. */
export function materialFold(isOpen = true): MaterialFold {
  const fold = makeElement("details", "", "material-info");
  fold.open = isOpen;
  fold.hidden = true;
  let shown: string | null = null;
  const show: MaterialFold["show"] = (material, slot, palette) => {
    if (material === shown) {
      return;
    }
    shown = material;
    fold.hidden = material === null;
    fold.replaceChildren(...(material === null ? [] : factsOf(material, slot, palette)));
  };
  return { element: fold, show };
}

function factsOf(material: string, slot: string, palette: string | null): HTMLElement[] {
  const { element } = materialFacts(gameMaterials, material, palette === null ? null : { slot, palette });
  return [makeElement("summary", text.materialPicker.about(material)), element];
}

/** The facts of the material that a slot has in a palette, once the palettes of the game are read. */
export function slotFacts(slot: string, palette: string | null): HTMLElement {
  const fold = materialFold();
  showWithPalettes((palettes) => {
    fold.show(palettes === null || palette === null ? null : materialOfSlot(palettes, palette, slot), slot, palette);
  });
  return fold.element;
}

/** Whether DK eats the material that a slot has in a palette, once the palettes of the game are read. */
export function slotEdibleMark(slot: string, palette: string | null): HTMLElement {
  const holder = makeElement("span", "", "edible-holder");
  showWithPalettes((palettes) => {
    holder.replaceChildren(edibleMark(gameMaterials, palettes === null || palette === null ? null : materialOfSlot(palettes, palette, slot), true));
  });
  return holder;
}
