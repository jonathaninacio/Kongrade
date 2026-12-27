/**
 * What can be measured of the expected work in the mod itself:
 * - the texts that are not in all the languages;
 * - the names that nobody chose;
 * - the blocks that are still bare cubes;
 * - a return cannon that is not under its tunnel.
 */

import { GAME_LANGUAGES, type TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { RETURN_CANNON_KEY } from "../blocks/blockKeys.ts";
import { DEATH_ZONE_KEY, SURVIVE_ZONE_KEY } from "../blocks/dangerZone.ts";
import { TRIGGER_AREA_KEY } from "../blocks/triggerArea.ts";
import { isVoxelSolid, voxelSolidOf } from "../blocks/voxelSolid.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { SCRIPT_KEY, SCRIPT_NAME } from "../scripts/scriptBlock.ts";

/**
 * How far the return cannon may stand from the axis of the arrival tunnel, in metres. In every sublayer that worked in
 * the game it was 0.4 m away at most. Beside the tunnel, its shot hits the rock.
 */
const CANNON_ASIDE = 2;

/** The names that the editor gives by itself: "Trigger area 1", "Death zone 2"… */
const AUTOMATIC_NAMES: Readonly<Record<string, RegExp>> = {
  [SCRIPT_KEY]: new RegExp(`^${SCRIPT_NAME}$`),
  [TRIGGER_AREA_KEY]: /^Trigger area \d+$/,
  [DEATH_ZONE_KEY]: /^Death zone \d+$/,
  [SURVIVE_ZONE_KEY]: /^Survive zone \d+$/,
};

/** What is below the expected work, as sentences for the AI. Empty when all is well. */
export function workReview(mod: ModDocument): string[] {
  const { placements } = mod;
  return [
    ...placements.flatMap(missingTexts),
    ...elementsToChange(
      placements.filter(hasAutomaticName),
      "Elements with their automatic name, to name explicitly (set_block name, set_script name, rename)",
    ),
    ...elementsToChange(placements.filter(isBareCube), "Bare cubes, with neither rounding nor relief (set_block)"),
    ...placements.filter((placement) => placement.assetKey === RETURN_CANNON_KEY).flatMap((cannon) => cannonAside(mod, cannon)),
  ];
}

function elementsToChange(placements: readonly ModPlacement[], problem: string): string[] {
  return placements.length === 0 ? [] : [`${problem}: ${placements.map(({ id }) => id).join(", ")}.`];
}

/** A text that no language has is left unused on purpose, so nothing is said of it. */
function missingTexts({ id, label, bananaName, checkpointName, dialogue }: ModPlacement): string[] {
  const texts: [string, TextsByLanguage | undefined][] = [
    ["its banana name", bananaName?.texts],
    ["its checkpoint name", checkpointName?.texts],
    ...(dialogue?.lines ?? []).map((line): [string, TextsByLanguage] => [`its line ${line.key}`, line.texts]),
    ["the name of the banana it gives", dialogue?.bananaName],
  ];
  return texts.flatMap(([what, given = {}]) => {
    const missing = GAME_LANGUAGES.filter((language) => (given[language] ?? "") === "");
    if (missing.length === 0 || missing.length === GAME_LANGUAGES.length) {
      return [];
    }
    return [`${label} (${id}): ${what} misses ${missing.length} of ${GAME_LANGUAGES.length} languages (${missing.join(", ")}).`];
  });
}

function hasAutomaticName(placement: ModPlacement): boolean {
  if (isVoxelSolid(placement)) {
    const { form, effect } = voxelSolidOf(placement);
    return placement.label.toLowerCase() === `${form} ${effect}`;
  }
  return AUTOMATIC_NAMES[placement.assetKey]?.test(placement.label) === true;
}

function isBareCube(placement: ModPlacement): boolean {
  if (!isVoxelSolid(placement)) {
    return false;
  }
  const { form, effect, rounding, relief } = voxelSolidOf(placement);
  return effect === "write" && form === "cube" && rounding === undefined && relief === undefined;
}

function cannonAside(mod: ModDocument, cannon: ModPlacement): string[] {
  if (mod.kind !== "sublayer") {
    return [];
  }
  const [tunnelX, , tunnelZ] = mod.arrival.position;
  const [x, , z] = cannon.position;
  const aside = Math.hypot(x - tunnelX, z - tunnelZ);
  if (aside <= CANNON_ASIDE) {
    return [];
  }
  return [
    `Return cannon (${cannon.id}): ${Math.round(aside)} m from the arrival tunnel's axis. ` +
      `It must stand exactly under the tunnel (x ${tunnelX}, z ${tunnelZ}), or nobody can go back up.`,
  ];
}
