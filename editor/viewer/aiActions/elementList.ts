/**
 * Adds elements to a mod for the AI, deletes them, names them and pins them.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { listOf, readText, readThreeNumbers, readYesOrNo } from "../../../core/formats/jsonReaders.ts";
import { isFixedPlacement } from "../blocks/sublayer/sublayerParts.ts";
import { withBuildPlaced } from "../catalogue/builds/placeBuild.ts";
import { cardName, type CardRefusal, isBuildCard, placedCard, type PlacingCard } from "../catalogue/placeCard.ts";
import { ELEMENT_NAME_MAX, elementName } from "../document/elementNames.ts";
import { groupNames, withGroupRenamed } from "../document/groups.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withPlacementPinned } from "../document/placementSettings.ts";
import { withoutPlacements, withPlacementRenamed } from "../document/removePlacements.ts";
import { isScriptBlock, SCRIPT_NAME_MAX } from "../scripts/scriptBlock.ts";
import { allowedChanges } from "./allowedChanges.ts";
import { elementOf, groupOf } from "./elements.ts";

export interface PlacedCard {
  readonly document: ModDocument;
  /** The id of the new element. For a build, the ids of its elements and the name of its group. */
  readonly made: { readonly added: string | readonly string[]; readonly group?: string };
  readonly name: string;
}

/** The mod with a card placed at a point. */
export function withCardPlaced(document: ModDocument, cards: readonly PlacingCard[], key: JsonValue | undefined, position: JsonValue | undefined): PlacedCard {
  const at = readThreeNumbers(position, "position");
  const card = cards.find((candidate) => candidate.key === key);
  if (card === undefined) {
    throw new Error("No card has this key: see list_catalogue.");
  }
  if (isBuildCard(card)) {
    const { document: next, ids, group } = withBuildPlaced(document, card, at);
    return { document: next, made: { added: ids, group }, name: group };
  }
  const name = cardName(card);
  const placed = placedCard(document, card, name, at);
  if (typeof placed === "string") {
    throw new Error(cardRefusal(placed, name));
  }
  return { document: placed, made: { added: placed.placements.at(-1)?.id ?? "" }, name };
}

function cardRefusal(refusal: CardRefusal, name: string): string {
  switch (refusal) {
    case "exitThere":
      return "The mod has a tunnel OUT already.";
    case "sublayerOnly":
      return `Only a sublayer has a ${name}.`;
    case "alreadyThere":
      return `The mod has its ${name} already.`;
  }
}

/** The mod without some elements. A sublayer always keeps its floor boxes and its intro camera. */
export function withElementsRemoved(document: ModDocument, given: JsonValue | undefined): ModDocument {
  const ids = listOf(readText)(given, "ids");
  const removable = new Set(document.placements.filter((placement) => allowedChanges(placement).delete).map(({ id }) => id));
  const refused = ids.filter((id) => !removable.has(id));
  if (refused.length > 0) {
    throw new Error(`These cannot be deleted: ${refused.join(", ")}. The mod does not have them, or its sublayer always keeps them.`);
  }
  return withoutPlacements(document, ids);
}

export function withElementPinned(document: ModDocument, id: JsonValue | undefined, pinned: JsonValue | undefined): ModDocument {
  return withPlacementPinned(document, elementOf(document, id).id, readYesOrNo(pinned, "pinned"));
}

export interface Renamed {
  readonly document: ModDocument;
  readonly from: string;
  readonly name: string;
}

/** The mod with a new name for an element (`id`) or for a group (`group`). */
export function withRenamed(document: ModDocument, { id, group, name }: JsonObject): Renamed {
  if ((id === undefined) === (group === undefined)) {
    throw new Error("Give either id, the id of an element, or group, the name of a group.");
  }
  return id === undefined ? withNamedGroup(document, groupOf(document, group), name) : withNamedElement(document, elementOf(document, id), name);
}

function withNamedElement(document: ModDocument, placement: ModPlacement, given: JsonValue | undefined): Renamed {
  if (isFixedPlacement(placement)) {
    throw new Error(`${placement.label} is the sublayer's own: it keeps its name.`);
  }
  const name = readName(given, isScriptBlock(placement) ? SCRIPT_NAME_MAX : ELEMENT_NAME_MAX);
  return { document: withPlacementRenamed(document, placement.id, name), from: placement.label, name };
}

function withNamedGroup(document: ModDocument, group: string, given: JsonValue | undefined): Renamed {
  const name = readName(given, ELEMENT_NAME_MAX);
  if (name !== group && groupNames(document).includes(name)) {
    throw new Error(`Another group has the name ${name}.`);
  }
  return { document: withGroupRenamed(document, group, name), from: group, name };
}

export function readName(given: JsonValue | undefined, longest: number): string {
  const name = typeof given === "string" ? elementName(given, longest) : null;
  if (name === null) {
    throw new Error(`name must be a text of 1 to ${longest} characters.`);
  }
  return name;
}
