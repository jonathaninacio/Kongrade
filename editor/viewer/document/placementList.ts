/**
 * Finds, adds and changes the elements of a mod.
 */

import { withoutUndefined } from "../../../core/objects.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "./modDocument.ts";

/** What these functions need of a mod. */
type WithPlacements = Pick<ModDocument, "placements">;

export function placementWithId({ placements }: WithPlacements, id: string | undefined): ModPlacement | undefined {
  return placements.find((placement) => placement.id === id);
}

/** The mod with one more element. */
export function withPlacement<Mod extends WithPlacements>(document: Mod, placement: NewPlacement): Mod {
  return withAdded(document, placement, false);
}

/** The mod with one more element, at the top of the list of elements. */
export function withPinnedPlacement<Mod extends WithPlacements>(document: Mod, placement: NewPlacement): Mod {
  return withAdded(document, placement, true);
}

function withAdded<Mod extends WithPlacements>(document: Mod, placement: NewPlacement, pinned: boolean): Mod {
  return { ...document, placements: [...document.placements, withoutUndefined({ ...placement, id: nextPlacementId(document), pinned })] };
}

/** The id that the next element of the mod gets. */
export function nextPlacementId({ placements }: WithPlacements): string {
  return freeId("p", placements);
}

/** An id that none of these things has: "p12". */
export function freeId(letter: string, things: readonly { readonly id: string }[]): string {
  const taken = new Set(things.map(({ id }) => id));
  let number = things.length + 1;
  while (taken.has(`${letter}${number}`)) {
    number++;
  }
  return `${letter}${number}`;
}

/** A name that none of these elements has: "Region 1", or "Region 2" when the first is taken. */
export function freeName(start: string, placements: readonly Pick<ModPlacement, "label">[]): string {
  const taken = new Set(placements.map(({ label }) => label));
  let number = 1;
  while (taken.has(`${start} ${number}`)) {
    number++;
  }
  return `${start} ${number}`;
}

/**
 * The mod with one element changed. When the mod does not have this id, nothing changes. A setting that becomes
 * undefined goes away.
 */
export function withPlacementChanged<Mod extends WithPlacements>(document: Mod, id: string, change: (placement: ModPlacement) => ModPlacement): Mod {
  return withEachPlacement(document, (placement) => (placement.id === id ? change(placement) : placement));
}

/** The mod with some of its elements changed. `change` gives back the same element when it does not change. */
export function withEachPlacement<Mod extends WithPlacements>(document: Mod, change: (placement: ModPlacement) => ModPlacement): Mod {
  const changed = (placement: ModPlacement): ModPlacement => {
    const next = change(placement);
    return next === placement ? placement : withoutUndefined(next);
  };
  return { ...document, placements: document.placements.map(changed) };
}
