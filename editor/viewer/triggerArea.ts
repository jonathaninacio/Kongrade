/**
 * The Trigger area block of Create: an invisible box; a script can start when DK enters it (the
 * Script block's "entered" event).
 *
 * A trigger area is a copy of Create (a `ModPlacement` whose card is `TRIGGER_AREA_KEY`): its name is the copy's label,
 * its box is centred on the copy's place and its scale is its size in metres (as a region's box). It may be turned: most
 * of the game's own areas are.
 *
 * At export it is a copy of one of the game's "SwitchOnArea" (a box of 10 m at scale 1): it turns its switch on once DK
 * is inside, for good. An area no script waits for writes nothing.
 * Plain data: the window, the AI's tools and the tests use it.
 */

import type { ModDocument, ModPlacement, Vec3 } from "./modDocument.ts";

/** The catalogue key of the Trigger area block. */
export const TRIGGER_AREA_KEY = "builtin:TriggerArea";
/** Its name in the catalogue, and the start of a new area's name ("Trigger area 1", "Trigger area 2"…). */
export const TRIGGER_AREA_NAME = "Trigger area";
/** Its colour in the view (DESIGN.md, the areas' markers). */
export const TRIGGER_AREA_COLOR = "#3b82d9";

/** The longest name (characters), as a region's. */
export const TRIGGER_AREA_NAME_MAX = 60;
/** The smallest and largest side of its box (metres). */
export const TRIGGER_AREA_SIZE_LIMITS = [1, 1000] as const;
/** A new area's box (metres): DK cannot walk past it, nor jump over it. Its bottom is a little under the point clicked. */
const NEW_SIZE: Vec3 = [10, 8, 10];
const NEW_BELOW = 1;

/**
 * The area of the game it is copied from: a "SwitchOnArea" of the Lagoon, a straight box centred on its place, 10 m at
 * scale 1, with one link only (checked against the game in tests/game).
 */
export const TRIGGER_AREA_MODEL = { map: "LakeLevelStage", list: "AreaList", id: "b9694fa1-871b-49cd-b7ee-ee9b8b4d9c23", metres: 10, remove: ["Links.SwitchAreaOn"] } as const;

export function isTriggerArea(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === TRIGGER_AREA_KEY;
}

/** The trigger areas of a document, in its order. */
export function triggerAreasOf(document: Pick<ModDocument, "placements">): ModPlacement[] {
  return document.placements.filter(isTriggerArea);
}

/** The idSeed of the game area a trigger area becomes. */
export function triggerAreaSeed(placement: Pick<ModPlacement, "id">): string {
  return `${placement.id}/trigger-area`;
}

/** A size kept within `TRIGGER_AREA_SIZE_LIMITS` on each side (the scale tool and the fields can ask for anything). */
export function triggerAreaSize(size: Vec3): Vec3 {
  const [low, high] = TRIGGER_AREA_SIZE_LIMITS;
  const kept = (value: number): number => (Number.isFinite(value) ? Math.min(high, Math.max(low, Math.abs(value))) : low);
  return [kept(size[0]), kept(size[1]), kept(size[2])];
}

/** The first "Trigger area n" no area of the document is named yet. */
export function nextTriggerAreaName(document: Pick<ModDocument, "placements">): string {
  const used = new Set(triggerAreasOf(document).map((placement) => placement.label));
  let number = 1;
  while (used.has(`${TRIGGER_AREA_NAME} ${number}`)) {
    number++;
  }
  return `${TRIGGER_AREA_NAME} ${number}`;
}

/** A new trigger area over `at` (the point clicked). */
export function newTriggerArea(document: Pick<ModDocument, "placements">, at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  return {
    assetKey: TRIGGER_AREA_KEY,
    label: nextTriggerAreaName(document),
    position: [at[0], at[1] - NEW_BELOW + NEW_SIZE[1] / 2, at[2]],
    rotation: [0, 0, 0],
    scale: NEW_SIZE,
  };
}

/** Why a name is refused (trimmed first; the window marks its field, the AI reads it), or null. */
export function triggerAreaNameRefusal(name: string): string | null {
  const trimmed = name.trim();
  return trimmed === "" ? "A trigger area needs a name." : trimmed.length > TRIGGER_AREA_NAME_MAX ? `A trigger area's name has ${TRIGGER_AREA_NAME_MAX} characters at most.` : null;
}
