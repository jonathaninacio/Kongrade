/**
 * The cards that the AI can place.
 */

import type { JsonObject, JsonValue } from "../../../../core/formats/json.ts";
import { isBakedBuild } from "../../catalogue/builds/build.ts";
import { cardName, isBuildCard, isBuiltInCard, type PlacingCard } from "../../catalogue/placeCard.ts";

/** The cards whose name has the text searched for. All of them without a search. */
export function cardList(cards: readonly PlacingCard[], search: JsonValue | undefined): JsonObject[] {
  const wanted = typeof search === "string" ? search.trim().toLowerCase() : "";
  return cards.filter((card) => cardName(card).toLowerCase().includes(wanted)).map(cardView);
}

function cardView(card: PlacingCard): JsonObject {
  const { key } = card;
  const name = cardName(card);
  if (isBuiltInCard(card)) {
    return { key, name, from: card.model === undefined ? "built in" : "My models" };
  }
  if (isBuildCard(card)) {
    return { key, name, from: "My builds", elements: card.placements.length, ...(isBakedBuild(card) ? { baked: true } : {}) };
  }
  return { key, name, unit: card.element.unitName, from: `${card.stage} scenario ${card.scenario}`, category: card.category, elements: card.parts.length + 1 };
}
