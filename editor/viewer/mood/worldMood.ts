/**
 * The World mood block: the light, the mist and the ambient effect of a sublayer.
 */

import type { JsonValue } from "../../../core/formats/json.ts";
import { type MoodValues, OWN_MOOD } from "../../../core/game/moodSettings.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { WORLD_RESET_KEY, WORLD_RESET_NAME } from "../blocks/blockKeys.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withClearAir } from "./changedSettings.ts";
import type { GameMood, MoodPreset } from "./moodPresets.ts";

/**
 * The key and the names that the block had in older sessions. A block that still has one gets the new one when it is
 * read.
 */
const OLD_WORLD_RESET_KEY = "builtin:DefaultEnvironment";
const OLD_WORLD_RESET_NAMES: readonly (JsonValue | undefined)[] = ["Default environment", "World reset"];

/** The size of a new block, in tens of metres. It is large enough for the two tunnels of a new sublayer. */
const WORLD_RESET_SCALE: Vector3 = [30, 30, 30];

/** The effect of a sublayer where nothing falls from the sky. */
const NO_EFFECT = "none";

/**
 * What a World mood block changes. A mod that takes nothing away and changes nothing has the mood of the level where it
 * is played.
 *
 * The fog is only taken away inside the box of the block. All the rest is for the whole sublayer, wherever the box is.
 */
export type WorldReset = {
  /** True: the fog of the floor above is taken away. */
  readonly fog: boolean;
  /** True: the pieces of ground of the mod have no plants and no stones. */
  readonly actorDecor: boolean;
  /** True: the pale sky of the level does not glow. */
  readonly glow?: boolean | undefined;
  /**
   * What falls from the sky, such as snowflakes or leaves. It is the name of an effect of the game, such as
   * "EnvEffectIceLevelBlizzard", or "none". Undefined: the paper confetti of the level.
   */
  readonly envEffect?: string | undefined;
  /** Undefined: the mood of the level. */
  readonly mood?: WorldResetMood | undefined;
};

/**
 * A mood of the game, with the settings that the user changed. The settings are by the hash of their name
 * (`core/game/moodSettings.ts`).
 */
export type WorldResetMood = GameMood & { readonly settings?: MoodValues | undefined };

/** What a block changes when it says nothing. */
export const DEFAULT_WORLD_RESET: WorldReset = { fog: true, actorDecor: false };
/**
 * What the block of a new sublayer changes: nothing of the level stays, neither its fog, its glow nor its confetti. The
 * block keeps these choices in the session, so an older mod looks the same as before.
 */
export const NEUTRAL_WORLD_RESET: WorldReset = { ...DEFAULT_WORLD_RESET, glow: true, envEffect: NO_EFFECT };

/** What the user can take away. "effect" is what falls from the sky. */
export type WorldResetChoice = "fog" | "actorDecor" | "glow" | "effect";

export function isTakenAway(reset: WorldReset, choice: WorldResetChoice): boolean {
  return choice === "effect" ? reset.envEffect === NO_EFFECT : reset[choice] === true;
}

export function withTakenAway(reset: WorldReset, choice: WorldResetChoice, taken: boolean): WorldReset {
  if (choice !== "effect") {
    return { ...reset, [choice]: taken };
  }
  const { envEffect: _, ...others } = reset;
  return taken ? { ...others, envEffect: NO_EFFECT } : others;
}

/**
 * The choices with a preset of the editor. A preset also takes the glow away, because it was made without it. Null: the
 * mood of the level above.
 */
export function withMoodPreset(reset: WorldReset, preset: MoodPreset | null): WorldReset {
  const { mood: _, ...others } = reset;
  return preset === null ? others : { ...others, glow: true, mood: { ...preset.mood, settings: preset.settings } };
}

/** The choices without mist nor haze when `isClear` is true. Otherwise the mist and the haze of the mood come back. */
export function withoutMist(reset: WorldReset, isClear: boolean): WorldReset {
  const { mood, ...others } = reset;
  const { environment, profile } = mood ?? OWN_MOOD;
  const settings = withClearAir(mood?.settings ?? {}, isClear);
  if (Object.keys(settings).length > 0) {
    return { ...others, mood: { environment, profile, settings } };
  }
  const isOwnMood = environment === OWN_MOOD.environment && profile === OWN_MOOD.profile;
  return isOwnMood ? others : { ...others, mood: { environment, profile } };
}

/** True for the key of a World mood block in a session, new or old. */
export function isWorldResetKey(key: JsonValue | undefined): boolean {
  return key === WORLD_RESET_KEY || key === OLD_WORLD_RESET_KEY;
}

/** True for a name that Kongrade gave to the block in older sessions. */
export function isOldWorldResetName(name: JsonValue | undefined): boolean {
  return OLD_WORLD_RESET_NAMES.includes(name);
}

export function isWorldResetBlock(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === WORLD_RESET_KEY;
}

export function worldResetOf(placement: Pick<ModPlacement, "worldReset">): WorldReset {
  return placement.worldReset ?? DEFAULT_WORLD_RESET;
}

/** A new block, with its middle at `position`. */
export function newWorldResetBlock(position: Vector3, kind: ModDocument["kind"]): Omit<ModPlacement, "id" | "pinned"> {
  const block = { assetKey: WORLD_RESET_KEY, label: WORLD_RESET_NAME, position, rotation: [0, 0, 0], scale: WORLD_RESET_SCALE } as const;
  return kind === "sublayer" ? { ...block, worldReset: NEUTRAL_WORLD_RESET } : block;
}

export function withWorldReset(document: ModDocument, id: string, worldReset: WorldReset): ModDocument {
  const isChanged = (placement: ModPlacement): boolean => placement.id === id && isWorldResetBlock(placement);
  return { ...document, placements: document.placements.map((placement) => (isChanged(placement) ? { ...placement, worldReset } : placement)) };
}
