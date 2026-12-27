/**
 * Finds elements for the AI in the map of the game that is open.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { listOf, readText } from "../../../core/formats/jsonReaders.ts";
import { roundTo } from "../../../core/formats/numbers.ts";
import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import { cardName } from "../catalogue/placeCard.ts";
import { elementKind } from "../gameMap/elementKind.ts";
import type { SceneObject } from "../gameMap/mapTypes.ts";

/** Up to this many elements, the AI reads each one. When more are found, they are counted by name. */
const MOST_ELEMENTS = 30;
const MOST_NAMES = 120;
const PLACE_DECIMALS = 1;

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

/** The name of an element, for the AI. It never reads a text of the game in Japanese: it reads `instead`. */
export function nameForAi(name: string, instead: string): string {
  return JAPANESE.test(name) ? instead : name;
}

function nameOf({ label, className }: SceneObject): string {
  return nameForAi(label, className);
}

/**
 * The elements that have the text searched for in their name, their class, their unit or their id. `kind` keeps only
 * those of one kind.
 */
export function mapElementList(objects: readonly SceneObject[], { search, kind }: JsonObject): JsonObject {
  const [wantedText, wantedKind] = [lowerText(search), lowerText(kind)];
  const found = objects.filter((object) => {
    const isOfKind = wantedKind === "" || elementKind(object).toLowerCase() === wantedKind;
    return isOfKind && [nameOf(object), object.className, object.unitName, object.id].some((text) => text.toLowerCase().includes(wantedText));
  });
  return { found: found.length, ...(found.length <= MOST_ELEMENTS ? { elements: found.map(elementView) } : countedByName(found)) };
}

function lowerText(value: JsonValue | undefined): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function elementView(object: SceneObject): JsonObject {
  const { id, unitName, position, scale, links } = object;
  const shown = (metres: number): number => roundTo(metres, PLACE_DECIMALS);
  return { id, name: nameOf(object), unit: unitName, kind: elementKind(object), position: position.map(shown), scale: scale.map(shown), links: links.length };
}

/** How many elements have each name. The AI can look at one of them. */
type NameView = { readonly name: string; readonly unit: string; readonly kind: string; readonly count: number; readonly example: string };

function countedByName(objects: readonly SceneObject[]): JsonObject {
  const names = new Map<string, NameView>();
  for (const object of objects) {
    const [name, unit, kind] = [nameOf(object), object.unitName, elementKind(object)];
    const key = JSON.stringify([name, unit, kind]);
    const counted = names.get(key) ?? { name, unit, kind, count: 0, example: object.id };
    names.set(key, { ...counted, count: counted.count + 1 });
  }
  const listed = [...names.values()].sort((first, second) => first.kind.localeCompare(second.kind) || first.unit.localeCompare(second.unit));
  const left = listed.length - MOST_NAMES;
  return { names: listed.slice(0, MOST_NAMES), ...(left > 0 ? { more: `${left} more names: search, or give a kind.` } : {}) };
}

/** The elements that the AI names by their ids. */
export function elementsOfIds(objects: readonly SceneObject[], given: JsonValue | undefined): SceneObject[] {
  const ids = [...new Set(listOf(readText)(given, "ids"))];
  if (ids.length === 0) {
    throw new Error("ids must name at least one element.");
  }
  return ids.map((id) => {
    const object = objects.find((candidate) => candidate.id === id);
    if (object === undefined) {
      throw new Error(`The sublayer that the open map shows has no element ${id}. list_map_elements gives its elements.`);
    }
    return object;
  });
}

/** What the AI reads of a card that it captured. `needed`: how many other elements the links of the card lead to. */
export function capturedCard(asset: CatalogueAsset, needed: number): JsonObject {
  const isAlone = !asset.withDependencies && needed > 0;
  const warning =
    `Captured alone. It is linked to ${needed} other element(s) of the map, and they are left out. This is fine for decoration. ` +
    "For an object that must work, capture it again with withDependencies: true. Without them, it can fail or crash the game.";
  return {
    card: asset.key,
    name: nameForAi(cardName(asset), asset.element.unitName),
    unit: asset.element.unitName,
    elements: asset.parts.length + 1,
    dependencies: asset.dependencies.length,
    ...(isAlone ? { warning } : {}),
  };
}
