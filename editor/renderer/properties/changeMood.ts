/**
 * How the Properties change a World mood block.
 */

import { type MoodValues, OWN_MOOD } from "../../../core/game/moodSettings.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withWorldReset, type WorldReset, type WorldResetMood, worldResetOf } from "../../viewer/mood/worldMood.ts";
import { changeMod } from "../create/changeMod.ts";

export function changeWorldReset(placement: ModPlacement, change: (reset: WorldReset) => WorldReset): void {
  changeMod((mod) => {
    const current = mod.placements.find(({ id }) => id === placement.id) ?? placement;
    return withWorldReset(mod, placement.id, change(worldResetOf(current)));
  });
}

/** Tells whether this is the mood of the level above. The mod only names it when one of its settings was changed. */
export function isOwnMood({ environment, profile }: WorldResetMood): boolean {
  return environment === OWN_MOOD.environment && profile === OWN_MOOD.profile;
}

/**
 * Keeps the settings of the mood that were changed by hand. `changed` holds only what differs from the game's values.
 */
export function changeMoodSettings(placement: ModPlacement, mood: WorldResetMood, changed: MoodValues): void {
  const { environment, profile } = mood;
  const hasChanges = Object.keys(changed).length > 0;
  const next = { environment, profile, ...(hasChanges ? { settings: changed } : {}) };
  changeWorldReset(placement, (reset) => ({ ...reset, mood: isOwnMood(mood) && !hasChanges ? undefined : next }));
}
