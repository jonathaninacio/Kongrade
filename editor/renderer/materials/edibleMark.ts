/**
 * The small "Edible" mark beside the name of a material.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";
import type { MaterialSource } from "./materialSource.ts";

/** The edible materials of the game, read once. */
const edibleRead = new WeakMap<MaterialSource, Promise<ReadonlySet<string>>>();

/**
 * The mark is hidden until the game has said whether DK eats the material. `sayNo` also shows "Not edible": without it,
 * the mark of such a material stays hidden.
 */
export function edibleMark(source: MaterialSource, material: string | null, sayNo = false): HTMLElement {
  const mark = makeElement("span", "", "edible-mark");
  mark.hidden = true;
  if (material !== null) {
    void edibleMaterials(source).then((edible) => fillMark(mark, edible.has(material), sayNo));
  }
  return mark;
}

function fillMark(mark: HTMLElement, isEdible: boolean, sayNo: boolean): void {
  const words = text.materialPicker;
  mark.textContent = isEdible ? words.edible : words.notEdible;
  mark.title = isEdible ? words.edibleHelp : words.notEdibleHelp;
  mark.classList.toggle("no", !isEdible);
  mark.hidden = !isEdible && !sayNo;
}

function edibleMaterials(source: MaterialSource): Promise<ReadonlySet<string>> {
  const known = edibleRead.get(source);
  if (known !== undefined) {
    return known;
  }
  const read = source.edible().then(
    (materials) => new Set(materials),
    () => new Set<string>(),
  );
  edibleRead.set(source, read);
  return read;
}
