/**
 * The worlds of the game as the window receives them (gameWorlds.ts reads them). Plain data, without dependencies.
 */

/** One scenario of a world's map, and the step of the story that opens it, when the game says so. */
export interface WorldScenario {
  readonly number: number;
  /** The step's label as the game names it (the game's own label, often Japanese); null when no step opens it. */
  readonly openedBy: string | null;
  /** Where that step comes in the layer's story: its position (from 1) among the story's steps. */
  readonly step: number | null;
}

/**
 * The kinds of map, as the game's own sheets sort them (the choice "Kind of map" of View, accepted by the user on
 * 2026-12-22): a layer's own map, or one of the maps its sheet names.
 */
export const MAP_KINDS = ["layers", "challenges", "trials", "battles", "bonus", "between"] as const;
export type MapKind = (typeof MAP_KINDS)[number];

export interface GameWorld {
  readonly kind: MapKind;
  /** The layer's key ("Ground", "Lake"…), in the game's order; another map's name without its "Stage" ("HangCeilingLift"). */
  readonly key: string;
  /** The world's own map ("LakeLevelStage"). */
  readonly stage: string;
  /** The keys of the layers whose sheets name the map; none for a layer's own map. */
  readonly layers: readonly string[];
  /** How many steps the layer's story has (0: not a layer's own map). */
  readonly steps: number;
  readonly scenarios: readonly WorldScenario[];
}
