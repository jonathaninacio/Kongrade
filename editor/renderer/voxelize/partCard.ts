/**
 * The card of a part of a model: its material, with its picture and the few words that say what it does in the game.
 */

import type { VoxelMaterialSheet } from "../../../core/voxel/materials/materialTypes.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ImportedModelElement } from "../../viewer/document/importedModel.ts";
import { materialTags } from "../../viewer/materials/materialTags.ts";
import { gameMaterials } from "../materials/gameMaterials.ts";
import { materialFacts } from "../materials/materialFacts.ts";
import { showPicture, THUMBNAIL_SIZE } from "../materials/pictures.ts";
import { materialColor } from "../scene/materialColors.ts";
import { windowState } from "../window/windowState.ts";
import type { VoxelizeState } from "./pageState.ts";
import { words } from "./pageState.ts";
import type { PartMaterial } from "./partMaterial.ts";

/** The width and the height of the picture that the arrow opens, in pixels. */
const LARGE_PICTURE_SIZE = 128;

/** What the game says of each material. Each one is read once, so a card that is drawn again has its tags at once. */
const sheets = new Map<string, Promise<VoxelMaterialSheet>>();
/** The facts that a card shows when it is open, by the number of the card and its material, for the same reason. */
const factsShown = new Map<string, HTMLElement>();

export interface PartCard {
  readonly part: ImportedModelElement;
  readonly index: number;
  readonly material: PartMaterial;
}

export interface PartCardActions {
  readonly chooseMaterial: () => void;
  /** Null: the part cannot be taken out. */
  readonly remove: (() => void) | null;
}

export function partCard(page: VoxelizeState, card: PartCard, { chooseMaterial, remove }: PartCardActions): HTMLElement {
  const { part, index, material } = card;
  const box = makeElement("section", "", "part-card");
  const name = makeElement("b", part.name);
  name.title = part.name;
  const choose = makeElement("button", "", "part-material");
  choose.type = "button";
  choose.title = words.materialHelp;
  choose.append(makeElement("span", material.gameMaterial ?? part.material), icon("chevronDown", 14));
  choose.addEventListener("click", chooseMaterial);
  box.append(materialSquare(card), name, remove === null ? makeElement("span") : smallButton("close", words.removePart, remove), choose);
  if (material.gameMaterial !== null) {
    const isOpen = page.openCards.has(index);
    const more = smallButton("chevronDown", words.moreFacts, () => toggleFacts(page, index));
    more.classList.toggle("open", isOpen);
    more.setAttribute("aria-expanded", String(isOpen));
    box.append(tagsOf(material.gameMaterial), more, ...(isOpen ? [factsOf(card, material.gameMaterial)] : []));
  }
  return box;
}

function toggleFacts(page: VoxelizeState, index: number): void {
  if (!page.openCards.delete(index)) {
    page.openCards.add(index);
  }
  page.refresh();
}

/** The picture of the material, or its plain colour while the textures are not shown. */
function materialSquare({ part, material: { gameMaterial } }: PartCard): HTMLElement {
  const square = makeElement("span", "", "part-picture");
  if (gameMaterial !== null && windowState.gameRenderShown) {
    showPicture(gameMaterials, square, gameMaterial, THUMBNAIL_SIZE);
  } else {
    square.style.background = `#${materialColor(part.material).getHexString()}`;
  }
  return square;
}

function smallButton(iconName: "close" | "chevronDown", help: string, act: () => void): HTMLButtonElement {
  const button = makeElement("button", "", "icon-button part-button");
  button.type = "button";
  button.title = help;
  button.setAttribute("aria-label", help);
  button.append(icon(iconName, 14));
  button.addEventListener("click", act);
  return button;
}

function tagsOf(gameMaterial: string): HTMLElement {
  const tags = makeElement("div", "", "tags");
  const sheet = sheets.get(gameMaterial) ?? gameMaterials.sheet(gameMaterial);
  sheets.set(gameMaterial, sheet);
  sheet.then(
    (read) => tags.replaceChildren(...materialTags(read).map(({ name, tone }) => makeElement("span", words.tags[name], `tag ${tone}`))),
    // A material that cannot be read has no tags.
    () => undefined,
  );
  return tags;
}

function factsOf({ part, index, material: { palette } }: PartCard, gameMaterial: string): HTMLElement {
  const key = [index, palette, part.material].join("|");
  const known = factsShown.get(key);
  if (known !== undefined) {
    return known;
  }
  const facts = makeElement("div", "", "part-facts");
  const picture = makeElement("span", "", "part-large-picture");
  showPicture(gameMaterials, picture, gameMaterial, LARGE_PICTURE_SIZE);
  facts.append(picture, materialFacts(gameMaterials, gameMaterial, palette === null ? null : { slot: part.material, palette }).element);
  factsShown.set(key, facts);
  return facts;
}
