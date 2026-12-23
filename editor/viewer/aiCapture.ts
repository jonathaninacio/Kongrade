/**
 * The AI in View (the AI may go and capture assets): the game's worlds, the
 * elements of the map open in View, their pictures, and the cards captured from them, as the tools list_maps, open_map,
 * list_map_elements, show_pictures and capture_elements give them. Plain functions on plain data: the window
 * (editor/renderer/viewer.ts `runAiCommand`) opens, draws and captures with the functions its own buttons use.
 */

import { MAP_KINDS, type GameWorld, type MapKind } from "../../core/game/gameWorldTypes.ts";
import type { AssetPicture, CatalogueAsset } from "./assetCatalogue.ts";
import { cardName, cardPicture, isBuildCard, isBuiltInCard, type PlacingCard } from "./assetPlacing.ts";
import { elementKind } from "./elementKind.ts";
import type { SceneObject, Vec3 } from "./sceneData.ts";
import type { Sublayer } from "./sublayers.ts";

/** Why a tool of View is refused without the window. */
export const WINDOW_ONLY = "Only with Kongrade Editor open: its window reads and draws the game's maps. Ask the user to open it.";

/** Up to this many elements found, each one is given with its place; beyond, they are counted by name. */
const MOST_ELEMENTS = 30;
const MOST_GROUPS = 120;
/** How many pictures one call gives at most. */
export const MOST_PICTURES = 12;

/** The map button's list: the maps of one kind ("layers" when none is asked), with their scenarios, and how many there are of each kind. */
export function mapList(worlds: readonly GameWorld[], input: Readonly<Record<string, unknown>>): object {
  const kind = input["kind"] ?? "layers";
  if (typeof kind !== "string" || !(MAP_KINDS as readonly string[]).includes(kind)) {
    throw new Error(`kind must be one of ${MAP_KINDS.join(", ")}.`);
  }
  return {
    kind,
    maps: worlds
      .filter((world) => world.kind === kind)
      .map((world) => ({
        map: world.key,
        stage: world.stage,
        ...(world.layers.length === 0 ? {} : { layers: world.layers }),
        scenarios: world.scenarios.map((scenario) => scenario.number),
      })),
    kinds: Object.fromEntries(MAP_KINDS.map((one: MapKind) => [one, worlds.filter((world) => world.kind === one).length])),
  };
}

/** The map, scenario and sublayer asked for, among those the window's lists offer. */
export function askedMap(
  worlds: readonly GameWorld[],
  input: Readonly<Record<string, unknown>>,
): { readonly stage: string; readonly key: string; readonly scenario: number; readonly sublayer: number | null } {
  const name = typeof input["map"] === "string" ? input["map"].trim().toLowerCase() : "";
  const world = worlds.find((candidate) => candidate.key.toLowerCase() === name || candidate.stage.toLowerCase() === name);
  if (world === undefined) {
    throw new Error("No map has this name: see list_maps.");
  }
  const scenario = input["scenario"] ?? 1;
  if (typeof scenario !== "number" || !world.scenarios.some((entry) => entry.number === scenario)) {
    throw new Error(`${world.key} has the scenarios ${world.scenarios.map((entry) => entry.number).join(", ")}.`);
  }
  const sublayer = input["sublayer"] ?? null;
  if (sublayer !== null && !Number.isInteger(sublayer)) {
    throw new Error("sublayer must be a whole number (1 is the top one).");
  }
  return { stage: world.stage, key: world.key, scenario, sublayer: sublayer as number | null };
}

/** What open_map answers: what is open, and the other sublayers to look into. */
export function openedMap(map: { readonly stage: string; readonly scenario: number }, sublayers: readonly Sublayer[], shown: number | null, elements: number): object {
  return { stage: map.stage, scenario: map.scenario, sublayers: sublayers.map((sublayer) => sublayer.index), shown: shown ?? "all", elements };
}

const tenth = (value: number): number => Math.round(value * 10) / 10;

/**
 * A name as an AI reads it: the element's, or `instead` (its class or its unit) when the game wrote it in Japanese (the
 * AI never reads the game's Japanese texts, the user's rule).
 */
function nameForAi(name: string, instead: string): string {
  return /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(name) ? instead : name;
}

/**
 * View's list, with its search (name, class, unit, Id): each element when few match, else how many of each name, with
 * one of them to look at.
 */
export function mapElementList(objects: readonly SceneObject[], input: Readonly<Record<string, unknown>>): object {
  const query = typeof input["search"] === "string" ? input["search"].trim().toLowerCase() : "";
  const kind = typeof input["kind"] === "string" ? input["kind"].trim().toLowerCase() : "";
  const found = objects.filter(
    (object) =>
      (kind === "" || elementKind(object).toLowerCase() === kind) &&
      (query === "" || [nameForAi(object.label, object.className), object.className, object.unitName, object.id].some((value) => value.toLowerCase().includes(query))),
  );
  if (found.length <= MOST_ELEMENTS) {
    return {
      found: found.length,
      elements: found.map((object) => ({
        id: object.id,
        name: nameForAi(object.label, object.className),
        unit: object.unitName,
        kind: elementKind(object),
        position: object.position.map(tenth),
        scale: object.scale.map(tenth),
        links: object.links.length,
      })),
    };
  }
  const groups = new Map<string, { name: string; unit: string; kind: string; count: number; example: string }>();
  for (const object of found) {
    const key = JSON.stringify([nameForAi(object.label, object.className), object.unitName, elementKind(object)]);
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, { name: nameForAi(object.label, object.className), unit: object.unitName, kind: elementKind(object), count: 1, example: object.id });
    } else {
      group.count++;
    }
  }
  const listed = [...groups.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.unit.localeCompare(b.unit));
  return {
    found: found.length,
    names: listed.slice(0, MOST_GROUPS),
    ...(listed.length > MOST_GROUPS ? { more: `${listed.length - MOST_GROUPS} more names: search, or give a kind.` } : {}),
  };
}

/** The elements of these Ids, among those View shows. */
export function elementsOfIds(objects: readonly SceneObject[], ids: unknown): SceneObject[] {
  const wanted = idList(ids, "ids");
  if (wanted.length === 0) {
    throw new Error("ids must name at least one element.");
  }
  return wanted.map((id) => {
    const object = objects.find((candidate) => candidate.id === id);
    if (object === undefined) {
      throw new Error(`The open map (or its sublayer shown) has no element ${id}: see list_map_elements.`);
    }
    return object;
  });
}

function idList(value: unknown, what: string): string[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || !value.every((id) => typeof id === "string")) {
    throw new Error(`${what} must be a list of texts.`);
  }
  return [...new Set(value as string[])];
}

/** A picture for the AI: what it shows, and its views side by side (null: nothing is drawn for it). */
export interface AiPicture {
  readonly of: string;
  readonly name: string;
  readonly image: string | null;
  /** Its width, height and depth in the map, in metres (absent: not known, a card's). */
  readonly size?: Vec3;
  /** From where it is seen, in words (absent: from all around). */
  readonly seen?: string;
}

/** What show_pictures was asked for, within its limit. */
export function askedPictures(input: Readonly<Record<string, unknown>>): { readonly cards: readonly string[]; readonly elements: readonly string[] } {
  const asked = { cards: idList(input["cards"], "cards"), elements: idList(input["elements"], "elements") };
  const count = asked.cards.length + asked.elements.length;
  if (count === 0 || count > MOST_PICTURES) {
    throw new Error(`Ask for 1 to ${MOST_PICTURES} pictures: cards (keys of list_catalogue) or elements (ids of list_map_elements).`);
  }
  return asked;
}

/** An element's picture: most have the same name ("BreakMapParts"), so its unit, which says the model, goes with it. */
export function elementPicture(key: string, element: { readonly label: string; readonly unitName: string }, picture: AssetPicture | null, size: Vec3 | null): AiPicture {
  const label = nameForAi(element.label, element.unitName);
  const name = label === element.unitName ? label : `${label}, ${element.unitName}`;
  return { of: key, name, image: picture?.image ?? null, ...(size === null ? {} : { size }) };
}

/** The pictures the catalogue shows on these cards. */
export function cardPictures(cards: readonly PlacingCard[], keys: readonly string[]): AiPicture[] {
  return keys.map((key) => {
    const card = cards.find((candidate) => candidate.key === key);
    if (card === undefined) {
      throw new Error(`No card has the key ${key}: see list_catalogue.`);
    }
    return isBuiltInCard(card) || isBuildCard(card) ? { of: key, name: card.name, image: cardPicture(card)?.image ?? null } : elementPicture(key, { label: cardName(card), unitName: card.element.unitName }, card.picture, null);
  });
}

/** What capture_elements answers: the new card, and what a capture alone left out (some objects need it to work). */
export function capturedCard(asset: CatalogueAsset, needed: number): object {
  const left = asset.withDependencies ? 0 : needed;
  return {
    card: asset.key,
    name: nameForAi(cardName(asset), asset.element.unitName),
    unit: asset.element.unitName,
    elements: asset.parts.length + 1,
    dependencies: asset.dependencies.length,
    ...(left === 0 ? {} : { warning: `Captured alone: its links lead to ${left} other element(s) of the map, left out. An object that needs them can fail or crash in game: capture it again withDependencies for one that works, not only for decoration.` }),
  };
}

/** One part of an MCP answer. */
export type AnswerPart = { readonly type: "text"; readonly text: string } | { readonly type: "image"; readonly data: string; readonly mimeType: string };

/** A tool's answer as MCP gives it: its text, then each of its `pictures` as an image under its name. */
export function answerParts(result: object): AnswerPart[] {
  const { pictures, ...rest } = result as { readonly pictures?: readonly AiPicture[] };
  if (pictures === undefined) {
    return [{ type: "text", text: JSON.stringify(result, null, 2) }];
  }
  const parts: AnswerPart[] = Object.keys(rest).length === 0 ? [] : [{ type: "text", text: JSON.stringify(rest, null, 2) }];
  for (const { of, name, image, size, seen = "seen from all around" } of pictures) {
    const found = image === null ? null : /^data:(image\/[a-z]+);base64,(.+)$/s.exec(image);
    parts.push({ type: "text", text: `${name} (${of})${size === undefined ? "" : `, ${size.map(tenth).join(" x ")} m (width, height, depth)`}${found === null ? ": no picture" : `, ${seen}:`}` });
    if (found?.[1] !== undefined && found[2] !== undefined) {
      parts.push({ type: "image", data: found[2], mimeType: found[1] });
    }
  }
  return parts;
}
