/**
 * Lists the maps of the game for the AI, and reads which one it wants to open.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { oneOf, ownFieldsOf } from "../../../core/formats/jsonReaders.ts";
import { type GameWorld, MAP_KINDS } from "../../../core/game/gameWorldTypes.ts";
import type { Sublayer } from "../gameMap/sublayers.ts";

const DEFAULT_KIND = "layers";
const DEFAULT_SCENARIO = 1;

/** The maps of one kind, and how many maps there are of each kind. */
export function mapList(worlds: readonly GameWorld[], given: JsonObject): JsonObject {
  const asked = ownFieldsOf(given).readIfGiven("kind", oneOf(MAP_KINDS)) ?? DEFAULT_KIND;
  return {
    kind: asked,
    maps: worlds.filter(({ kind }) => kind === asked).map(mapView),
    kinds: Object.fromEntries(MAP_KINDS.map((kind) => [kind, worlds.filter((world) => world.kind === kind).length])),
  };
}

function mapView({ key, stage, layers, scenarios }: GameWorld): JsonObject {
  return { map: key, stage, ...(layers.length === 0 ? {} : { layers }), scenarios: scenarios.map(({ number }) => number) };
}

/** A map to open. */
export interface AskedMap {
  readonly stage: string;
  readonly key: string;
  readonly scenario: number;
  /** Null when the AI does not ask for one. */
  readonly sublayer: number | null;
}

/** The AI names a map by its short name or by its stage. */
export function askedMap(worlds: readonly GameWorld[], { map, scenario, sublayer }: JsonObject): AskedMap {
  const name = typeof map === "string" ? map.trim().toLowerCase() : "";
  const world = worlds.find(({ key, stage }) => key.toLowerCase() === name || stage.toLowerCase() === name);
  if (world === undefined) {
    throw new Error("No map has this name: see list_maps.");
  }
  const { key, stage, scenarios } = world;
  const chosen = scenarios.find(({ number }) => number === (scenario ?? DEFAULT_SCENARIO));
  if (chosen === undefined) {
    throw new Error(`${key} has the scenarios ${scenarios.map(({ number }) => number).join(", ")}.`);
  }
  const index = sublayer ?? null;
  if (index !== null && (typeof index !== "number" || !Number.isInteger(index))) {
    throw new Error("sublayer must be a whole number (1 is the top one).");
  }
  return { stage, key, scenario: chosen.number, sublayer: index };
}

/**
 * What the AI reads once a map is open. `shown`: the sublayer that shows, or null for the whole map. `elements`: how
 * many it has.
 */
export function openedMap(
  { stage, scenario }: { readonly stage: string; readonly scenario: number },
  sublayers: readonly Sublayer[],
  shown: number | null,
  elements: number,
): JsonObject {
  return { stage, scenario, sublayers: sublayers.map(({ index }) => index), shown: shown ?? "all", elements };
}
