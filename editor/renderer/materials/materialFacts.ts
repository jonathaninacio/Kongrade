/**
 * What the game says of a material, in words: its colour, how it breaks, what DK can do on it, what hurts him.
 *
 * The window of the materials, the Properties and the Voxelize page show these facts. The AI reads the same words.
 */

import type { VoxelMaterialLook, VoxelMaterialSheet } from "../../../core/voxel/materials/materialTypes.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { NamedColour } from "../../viewer/materials/materialColour.ts";
import { describedMaterial, type MaterialDescription, type MeasuredColours } from "../../viewer/materials/materialDescription.ts";
import { type Fact, factList } from "../properties/controls.ts";
import { text } from "../strings.ts";
import type { MaterialChoice } from "./materialEntries.ts";
import type { MaterialSource } from "./materialSource.ts";

const colours: MeasuredColours = new Map();

/** The element is empty until the game is read. `ready` tells when it is filled. */
export interface MaterialFacts {
  readonly element: HTMLElement;
  readonly ready: Promise<void>;
}

export function materialFacts(source: MaterialSource, material: string, slot: MaterialChoice | null): MaterialFacts {
  const element = makeElement("div", "", "material-facts");
  const ready = Promise.all([source.look(material), describedMaterial(source, material, colours)]).then(
    ([look, { sheet, description }]) => {
      element.replaceChildren(factList(mainFacts(description)), makeElement("h4", text.materialPicker.more), factList(otherFacts(look, sheet, slot)));
    },
    // A material that cannot be read shows without its facts.
    () => undefined,
  );
  return { element, ready };
}

function mainFacts({ colour, whenDug, breaking, dk, feel, danger, other }: MaterialDescription): Fact[] {
  const words = text.materialPicker;
  return [
    ...(colour === null ? [] : [[words.colour, colourSquare(colour, colour.name)] as const]),
    [words.whenDug, whenDugFact(whenDug)],
    [words.breaking, sentences(breaking)],
    ...(dk.length === 0 ? [] : [[words.dk, sentences(dk)] as const]),
    ...(feel.length === 0 ? [] : [[words.feel, sentences(feel)] as const]),
    [words.danger, danger.length === 0 ? words.noDanger : sentences(danger)],
    ...(other.length === 0 ? [] : [[words.other, sentences(other)] as const]),
  ];
}

function whenDugFact(whenDug: MaterialDescription["whenDug"]): Fact[1] {
  if (typeof whenDug === "string") {
    return whenDug;
  }
  const { material, colour } = whenDug;
  return colour === null ? material : colourSquare(colour, `${colour.name} (${material})`);
}

function otherFacts(look: VoxelMaterialLook, sheet: VoxelMaterialSheet, slot: MaterialChoice | null): Fact[] {
  const words = text.materialPicker;
  return [
    [words.type, sheet.type ?? words.none],
    [words.texture, look.texture ?? words.none],
    ...(look.tint === null ? [] : [[words.tint, look.tint.map((value) => value.toFixed(2)).join(", ")] as const]),
    ...(slot === null ? [] : [[words.slot, words.slotIn(slot.slot, slot.palette)] as const]),
  ];
}

/** The value of a fact about a colour: a small square of this colour, then its name. */
function colourSquare({ rgb }: NamedColour, name: string): HTMLElement {
  const square = makeElement("span", "", "material-swatch");
  square.style.background = `rgb(${rgb.map((value) => Math.round(Math.min(1, Math.max(0, value)) * 255)).join(",")})`;
  const value = makeElement("dd");
  value.append(square, name);
  return value;
}

function sentences(lines: readonly string[]): string {
  return lines.join(". ");
}
