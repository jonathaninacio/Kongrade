/**
 * The pictures that the AI asks for: those of the cards, and those of elements of a map.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { listOf, ownFieldsOf, readText } from "../../../core/formats/jsonReaders.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { AssetPicture } from "../catalogue/capturedAsset.ts";
import { cardName, cardPicture, isBuildCard, isBuiltInCard, type PlacingCard } from "../catalogue/placeCard.ts";
import { nameForAi } from "./mapElements.ts";

const MOST_PICTURES = 12;

/** The same element seen from several sides, in one image. */
export type AiPicture = {
  /** The key of the card, or the id of the element. */
  readonly of: string;
  readonly name: string;
  /** Null when nothing is drawn for it. */
  readonly image: string | null;
  /** Its width, its height and its depth in the map, in metres. */
  readonly size?: Vector3;
  /** Where it is seen from, in words. */
  readonly seen?: string;
};

export interface AskedPictures {
  /** The keys of the cards. */
  readonly cards: readonly string[];
  /** The ids of the elements. */
  readonly elements: readonly string[];
}

export function askedPictures(given: JsonObject): AskedPictures {
  const { readIfGiven } = ownFieldsOf(given);
  const read = (name: string): string[] => [...new Set(readIfGiven(name, listOf(readText)))];
  const [cards, elements] = [read("cards"), read("elements")];
  const count = cards.length + elements.length;
  if (count === 0 || count > MOST_PICTURES) {
    throw new Error(`Ask for 1 to ${MOST_PICTURES} pictures. Give cards, the keys of list_catalogue, or elements, the ids of list_map_elements.`);
  }
  return { cards, elements };
}

/** Most of the elements have the same name, "BreakMapParts". The name of the unit says which model it is. */
export function elementPicture(
  of: string,
  { label, unitName }: { readonly label: string; readonly unitName: string },
  picture: AssetPicture | null,
  size: Vector3 | null,
): AiPicture {
  const name = nameForAi(label, unitName);
  return { of, name: name === unitName ? name : `${name}, ${unitName}`, image: picture?.image ?? null, ...(size === null ? {} : { size }) };
}

export function cardPictures(cards: readonly PlacingCard[], keys: readonly string[]): AiPicture[] {
  return keys.map((key) => {
    const card = cards.find((candidate) => candidate.key === key);
    if (card === undefined) {
      throw new Error(`No card has the key ${key}: see list_catalogue.`);
    }
    if (isBuiltInCard(card) || isBuildCard(card)) {
      return { of: key, name: card.name, image: cardPicture(card)?.image ?? null };
    }
    return elementPicture(key, { label: cardName(card), unitName: card.element.unitName }, card.picture, null);
  });
}
