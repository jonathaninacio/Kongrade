/**
 * Reads the settings of a World mood block.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, readYesOrNo, textLike } from "../../../../core/formats/jsonReaders.ts";
import { requireJsonObject } from "../../../../core/formats/readJson.ts";
import { isMoodValue, type MoodValues } from "../../../../core/game/moodSettings.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import type { WorldReset, WorldResetMood } from "../../mood/worldMood.ts";

const readMoodName = textLike(/^[A-Za-z0-9_]{1,64}$/, "the name of a mood of the game");
const readEffect = textLike(/^(none|EnvEffect[A-Za-z0-9_]{1,64})$/, '"none" or an ambient effect of the game, such as "EnvEffectIceLevelBlizzard"');

export function readWorldMood(value: JsonValue | undefined, where: string): WorldReset {
  const { read, readIfGiven } = fieldsOf(value, where);
  return withoutUndefined({
    fog: read("fog", readYesOrNo),
    actorDecor: read("actorDecor", readYesOrNo),
    glow: readIfGiven("glow", readYesOrNo),
    envEffect: readIfGiven("envEffect", readEffect),
    // "look" is the name of this field in older sessions.
    mood: readIfGiven("mood", readMood) ?? readIfGiven("look", readMood),
  });
}

function readMood(value: JsonValue | undefined, where: string): WorldResetMood {
  const { read, readIfGiven } = fieldsOf(value, where);
  return withoutUndefined({
    environment: read("environment", readMoodName),
    profile: read("profile", readMoodName),
    settings: readIfGiven("settings", readMoodValues),
  });
}

function readMoodValues(value: JsonValue | undefined, where: string): MoodValues {
  const settings = Object.entries(requireJsonObject(value, where, "an object"));
  return Object.fromEntries(
    settings.map(([hash, setting]) => {
      if (!isMoodValue(hash, setting)) {
        throw new Error(`${where}.${hash} must be a number, or 4 numbers for a colour.`);
      }
      return [hash, setting];
    }),
  );
}
