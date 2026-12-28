/**
 * A card of the catalogue: its picture, its name and a few lines about it.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type Build, isBakedBuild } from "../../viewer/catalogue/builds/build.ts";
import type { AssetPicture, CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import { cardName } from "../../viewer/catalogue/placeCard.ts";
import { text } from "../strings.ts";
import type { BuiltInAsset, ModelAsset, Placeable } from "./builtInCards.ts";
import { turningPicture } from "./turningPicture.ts";

/** The kind of data that a dragged card carries: its key. */
export const ASSET_DRAG_TYPE = "application/x-bnz-asset";

export interface CardUse {
  /** The keys of the cards that the open mod uses. Each of them has a small red dot. */
  readonly used: ReadonlySet<string>;
  /** Called with the card that was clicked. Null in View, where nothing is placed. */
  readonly pick: ((item: Placeable) => void) | null;
  /** The card that a click in the view places. */
  readonly armedKey: string | null;
  readonly remove: (key: string) => void;
}

/** The card of a block of the editor. */
export function builtInCard(item: BuiltInAsset, use: CardUse): HTMLElement {
  const lines = [cardLine("asset-unit", item.origin ?? text.builtIns.madeHere), cardLine("asset-from", item.detail)];
  const card = cardOf(item, use, { image: null, iconName: item.iconName, lines });
  card.dataset["builtIn"] = item.key;
  return card;
}

/** The card of a 3D model of the user. Its copies in the maps stay when the card is removed. */
export function modelCard(item: ModelAsset, use: CardUse): HTMLElement {
  const card = builtInCard(item, use);
  card.title = item.name;
  card.append(removeButton(card, text.confirmRemoveModel, () => use.remove(item.key)));
  return card;
}

/** The card of a build that the user made. Its copies in the mod stay when the card is removed. */
export function buildCard(build: Build, use: CardUse): HTMLElement {
  const count = build.placements.length;
  const lines = [cardLine("asset-unit", isBakedBuild(build) ? text.myBuilds.baked(count) : text.myBuilds.group(count))];
  const card = cardOf(build, use, { image: build.picture, iconName: "group", lines });
  card.dataset["build"] = build.key;
  card.title = build.name;
  card.append(removeButton(card, text.confirmRemoveAsset, () => use.remove(build.key)));
  return card;
}

/** The card of an element that the user captured from a map. */
export function capturedCard(asset: CatalogueAsset, use: CardUse): HTMLElement {
  const card = gameCard(asset, use, text.assetDependencies(asset.dependencies.length));
  card.dataset["key"] = asset.key;
  card.append(removeButton(card, use.used.has(asset.key) ? text.confirmRemoveUsedAsset : text.confirmRemoveAsset, () => use.remove(asset.key)));
  return card;
}

/** The card of a character of the game. The user cannot remove it. */
export function characterCard(asset: CatalogueAsset, use: CardUse): HTMLElement {
  return gameCard(asset, use, text.gameNpcs.card);
}

function gameCard(asset: CatalogueAsset, use: CardUse, lastLine: string): HTMLElement {
  const { element, stage, scenario, withDependencies, resources } = asset;
  const lines = [cardLine("asset-unit", element.unitName), cardLine("asset-from", text.assetFrom(stage, scenario)), cardLine("asset-dependencies", lastLine)];
  const card = cardOf(asset, use, { image: asset.picture, iconName: "object", lines });
  const about = [
    text.assetDetails(element.id, element.className, element.unitName),
    withDependencies ? "" : text.capturedAlone,
    resources === null ? "" : neededText(asset, resources),
  ];
  card.title = about.filter((line) => line !== "").join(" · ");
  return card;
}

/** What the element needs from the files of the game. */
function neededText({ linkedTargets }: CatalogueAsset, { cameraTickets, preloadPaths, texts, bananaRows }: NonNullable<CatalogueAsset["resources"]>): string {
  const tickets = cameraTickets.reduce((sum, { count }) => sum + count, 0);
  return text.assetNeeds(linkedTargets.length, tickets, preloadPaths.length, texts.length, bananaRows.length);
}

interface CardContents {
  readonly image: AssetPicture | null;
  /** Shows when there is no picture. */
  readonly iconName: IconName;
  readonly lines: readonly HTMLElement[];
}

function cardOf(item: Placeable, { used, pick, armedKey }: CardUse, { image, iconName, lines }: CardContents): HTMLElement {
  const card = makeElement("div", "", "asset-card");
  card.append(turningPicture(card, image, iconName), cardLine("asset-name", cardName(item)), ...lines, ...(used.has(item.key) ? [usedDot()] : []));
  if (pick !== null) {
    makePickable(card, item.key, () => pick(item));
    card.classList.toggle("armed", item.key === armedKey);
  }
  return card;
}

function cardLine(className: string, content: string): HTMLElement {
  return makeElement("div", content, className);
}

function usedDot(): HTMLElement {
  const dot = makeElement("span", "", "asset-used");
  dot.title = text.assetUsed;
  return dot;
}

/** In Create, a click on a card chooses it. A card can also be dragged into the view. */
function makePickable(card: HTMLElement, key: string, pick: () => void): void {
  card.classList.add("pickable");
  card.draggable = true;
  card.addEventListener("dragstart", ({ dataTransfer }) => {
    if (dataTransfer !== null) {
      dataTransfer.setData(ASSET_DRAG_TYPE, key);
      dataTransfer.effectAllowed = "copy";
    }
    card.classList.add("dragged");
  });
  card.addEventListener("dragend", () => card.classList.remove("dragged"));
  card.addEventListener("click", ({ target }) => {
    const isRemoving = target instanceof Element && target.closest(".asset-remove, .asset-confirm") !== null;
    if (!isRemoving) {
      pick();
    }
  });
}

/** The cross of a card. It covers the card with a question, and only the answer "Remove" removes the card. */
function removeButton(card: HTMLElement, question: string, remove: () => void): HTMLElement {
  const button = makeElement("button", "", "asset-remove");
  button.append(icon("close", 14));
  button.title = text.removeAsset;
  button.addEventListener("click", () => {
    const cover = makeElement("div", "", "asset-confirm");
    const yes = makeElement("button", text.remove, "danger");
    const no = makeElement("button", text.cancel, "asset-confirm-cancel");
    yes.addEventListener("click", remove);
    no.addEventListener("click", () => cover.remove());
    cover.append(makeElement("p", question), yes, no);
    card.append(cover);
    no.focus();
  });
  return button;
}
