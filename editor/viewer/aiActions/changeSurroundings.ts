/**
 * Changes what surrounds the player for the AI: the World mood, the water and the world limit.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { type JsonFields, oneOf, ownFieldsOf, readThreeNumbers, readYesOrNo, threeNumbersIn } from "../../../core/formats/jsonReaders.ts";
import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import { withWorldLimitChanged, WORLD_LIMIT_SIZE_LIMITS, worldLimitOf } from "../blocks/sublayer/worldLimit.ts";
import { isWaterBlock, WATER_LOOKS, WATER_TYPES, waterOf, withWater } from "../blocks/waterBlock.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { MOOD_PRESETS } from "../mood/moodPresets.ts";
import {
  isWorldResetBlock,
  withMoodPreset,
  withoutMist,
  withTakenAway,
  withWorldReset,
  type WorldReset,
  type WorldResetChoice,
  worldResetOf,
} from "../mood/worldMood.ts";
import { elementOfKind } from "./elements.ts";

/** What a World mood can take away, under the name that the AI gives. */
const TAKEN_AWAY: readonly (readonly [name: string, choice: WorldResetChoice])[] = [
  ["fog", "fog"],
  ["actorDecor", "actorDecor"],
  ["glow", "glow"],
  ["confetti", "effect"],
];
/** The settings that the World mood of a game layer does not have. */
const SUBLAYER_SETTINGS = ["glow", "confetti", "preset", "noMist"];
/** The mood of the level above. */
const NO_PRESET = "none";

export function withWorldMoodChanged(document: ModDocument, id: JsonValue | undefined, given: JsonObject): ModDocument {
  const block = elementOfKind(document, id, isWorldResetBlock, "a World mood block");
  const refused = SUBLAYER_SETTINGS.find((name) => given[name] !== undefined);
  if (document.kind !== "sublayer" && refused !== undefined) {
    throw new Error(`Only a sublayer's World mood has a ${refused}.`);
  }
  const fields = ownFieldsOf(given);
  // A preset has a mist of its own, so the mist comes last.
  return withWorldReset(document, block.id, withMistRead(withPresetRead(withTakenAwayRead(worldResetOf(block), fields), fields), fields));
}

function withTakenAwayRead(reset: WorldReset, { readIfGiven }: JsonFields): WorldReset {
  return TAKEN_AWAY.reduce((changed, [name, choice]) => {
    const isTaken = readIfGiven(name, readYesOrNo);
    return isTaken === undefined ? changed : withTakenAway(changed, choice, isTaken);
  }, reset);
}

function withPresetRead(reset: WorldReset, { readIfGiven }: JsonFields): WorldReset {
  const key = readIfGiven("preset", oneOf([NO_PRESET, ...MOOD_PRESETS.map((preset) => preset.key)]));
  return key === undefined ? reset : withMoodPreset(reset, MOOD_PRESETS.find((preset) => preset.key === key) ?? null);
}

function withMistRead(reset: WorldReset, { readIfGiven }: JsonFields): WorldReset {
  const isClear = readIfGiven("noMist", readYesOrNo);
  return isClear === undefined ? reset : withoutMist(reset, isClear);
}

export function withWaterChanged(document: ModDocument, id: JsonValue | undefined, given: JsonObject): ModDocument {
  const block = elementOfKind(document, id, isWaterBlock, "a Water block");
  const { readIfGiven } = ownFieldsOf(given);
  const { type, look } = waterOf(block);
  return withWater(document, block.id, { type: readIfGiven("type", oneOf(WATER_TYPES)) ?? type, look: readIfGiven("look", oneOf(WATER_LOOKS)) ?? look });
}

export interface WorldLimitChange {
  readonly document: ModDocument;
  /** The limit as it is now, in metres. */
  readonly told: { readonly group: string; readonly center: Vector3; readonly size: Vector3 };
}

/** The mod with its world limit moved or sized, in metres. */
export function withWorldLimitSet(document: ModDocument, given: JsonObject): WorldLimitChange {
  const limit = worldLimitOf(document);
  if (limit === null) {
    throw new Error(
      document.kind === "sublayer"
        ? "The invisible wall is in no group. Change it alone, with transform_element."
        : "Only a sublayer has a world limit.",
    );
  }
  const { readIfGiven } = ownFieldsOf(given);
  const change = { center: readIfGiven("center", readThreeNumbers), size: readIfGiven("size", threeNumbersIn(WORLD_LIMIT_SIZE_LIMITS)) };
  if (change.center === undefined && change.size === undefined) {
    throw new Error("Give center, size, or both.");
  }
  const next = withWorldLimitChanged(document, change);
  const wall = worldLimitOf(next)?.wall ?? limit.wall;
  return { document: next, told: { group: limit.group, center: wall.position, size: mapVector(wall.scale, (side) => side * AREA_METRES) } };
}
