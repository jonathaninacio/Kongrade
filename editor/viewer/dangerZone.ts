/**
 * The Death zone and Survive zone blocks of Create: invisible boxes. DK dies as soon as he enters
 * a Death zone, even far above the ground; inside a Survive zone no Death zone kills him, the sublayer's own included.
 * A tower: a Death zone around it, a Survive zone on its stairs.
 *
 * Each is a copy of Create (a `ModPlacement` whose card is `DEATH_ZONE_KEY` or `SURVIVE_ZONE_KEY`): its name is the copy's
 * label, its box is centred on the copy's place and its scale is its size in metres. It may be turned.
 *
 * At export both are copies of the Rhinodrome's "DeathArea" (a box of 10 m at scale 1). The game itself makes the
 * places where DK survives with the same area, its "IsIgnoreArea" on and a higher priority (221 boxes read in its maps,
 * 39 of them at 1000, as here; the shafts of our own tunnels have one).
 * The sublayer's own death zone, under all of it, is one of its floor boxes (modDocument.ts `FLOOR_BOX_NAMES`).
 * Plain data: the window, the AI's tools and the tests use it.
 */

import type { ModDocument, ModPlacement, Vec3 } from "./modDocument.ts";

/** The catalogue keys of the two blocks. */
export const DEATH_ZONE_KEY = "builtin:DeathZone";
export const SURVIVE_ZONE_KEY = "builtin:SurviveZone";
/** Their names in the catalogue, and the start of a new zone's name ("Death zone 1", "Survive zone 1"…). */
export const DEATH_ZONE_NAME = "Death zone";
export const SURVIVE_ZONE_NAME = "Survive zone";
/** Their colours in the view (DESIGN.md): the danger's red, the success's green; and the invisible wall's grey. */
export const DEATH_ZONE_COLOR = "#e5322d";
export const SURVIVE_ZONE_COLOR = "#2fa35a";
export const WORLD_WALL_COLOR = "#6b7280";

/** The smallest and largest side of a zone (metres): the largest of the game's own is 20 km wide. */
export const DANGER_ZONE_SIZE_LIMITS = [1, 20000] as const;
/** A new zone's box (metres). Its bottom is a little under the point clicked. */
const NEW_SIZE: Vec3 = [20, 8, 20];
const NEW_BELOW = 1;

/** The game's area both are copied from, and what a Survive zone changes in it. */
export const DEATH_AREA_MODEL = { map: "RaceLevelStage", list: "AreaList", id: "bf6fee4e-0789-4304-9b28-6e1a3b9ad0b7", metres: 10 } as const;
export const SURVIVE_CHANGES = { IsIgnoreArea: { $bool: true }, Priority: { $i32: 1000 } } as const;

export function isDeathZone(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === DEATH_ZONE_KEY;
}

export function isSurviveZone(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === SURVIVE_ZONE_KEY;
}

/** Whether a copy is a Death zone or a Survive zone (not the sublayer's own death zone, a floor box). */
export function isDangerZone(placement: Pick<ModPlacement, "assetKey">): boolean {
  return isDeathZone(placement) || isSurviveZone(placement);
}

/** The idSeed of the game area a zone becomes. */
export function dangerZoneSeed(placement: Pick<ModPlacement, "id">): string {
  return `${placement.id}/danger-zone`;
}

/** A size kept within `DANGER_ZONE_SIZE_LIMITS` on each side (the scale tool and the fields can ask for anything). */
export function dangerZoneSize(size: Vec3): Vec3 {
  const [low, high] = DANGER_ZONE_SIZE_LIMITS;
  const kept = (value: number): number => (Number.isFinite(value) ? Math.min(high, Math.max(low, Math.abs(value))) : low);
  return [kept(size[0]), kept(size[1]), kept(size[2])];
}

/** A new zone of the card `key` over `at` (the point clicked), named "Death zone n" or "Survive zone n", the first free. */
export function newDangerZone(document: Pick<ModDocument, "placements">, key: typeof DEATH_ZONE_KEY | typeof SURVIVE_ZONE_KEY, at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  const start = key === DEATH_ZONE_KEY ? DEATH_ZONE_NAME : SURVIVE_ZONE_NAME;
  const used = new Set(document.placements.map((placement) => placement.label));
  let number = 1;
  while (used.has(`${start} ${number}`)) {
    number++;
  }
  return { assetKey: key, label: `${start} ${number}`, position: [at[0], at[1] - NEW_BELOW + NEW_SIZE[1] / 2, at[2]], rotation: [0, 0, 0], scale: NEW_SIZE };
}
