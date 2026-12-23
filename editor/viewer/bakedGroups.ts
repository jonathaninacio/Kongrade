/**
 * Baked groups, read: a group whose Write blocks are baked together (`ModPlacement.baked`) is one
 * voxel piece in the game, not one per block. Its first block (in the document's order) stands for the piece: the piece's
 * seed and name are its, a script that uses the piece names it. Making and keeping them: bakeTogether.ts.
 *
 * Plain data, without dependencies on the window.
 */

import type { ModDocument, ModPlacement, Vec3 } from "./modDocument.ts";

/** The blocks of a baked group, in the document's order (none: no such group, or not baked). */
export function bakedMembers(placements: readonly ModPlacement[], name: string): ModPlacement[] {
  const members = placements.filter((placement) => placement.group === name);
  return members.length >= 2 && members.every((placement) => placement.baked === true) ? members : [];
}

/** The names of the baked groups, in the order of their first block. */
export function bakedNames(placements: readonly ModPlacement[]): string[] {
  const names = new Set(placements.flatMap((placement) => (placement.baked === true && placement.group !== undefined ? [placement.group] : [])));
  return [...names].filter((name) => bakedMembers(placements, name).length > 0);
}

/** The baked group an element is in, or null. */
export function bakedGroupOf(placements: readonly ModPlacement[], id: string): { readonly name: string; readonly members: readonly ModPlacement[] } | null {
  const placement = placements.find((candidate) => candidate.id === id);
  if (placement?.group === undefined || placement.baked !== true) {
    return null;
  }
  const members = bakedMembers(placements, placement.group);
  return members.length === 0 ? null : { name: placement.group, members };
}

/** Each block of a baked group by its id: the id of the group's first block, which stands for the piece. */
export function bakedLeads(placements: readonly ModPlacement[]): Map<string, string> {
  const leads = new Map<string, string>();
  for (const name of bakedNames(placements)) {
    const members = bakedMembers(placements, name);
    for (const member of members) {
      leads.set(member.id, members[0]!.id);
    }
  }
  return leads;
}

/** The middle of an element, or of the baked group it is in (the mean of its blocks' places). */
function middleOf(placements: readonly ModPlacement[], placement: ModPlacement): Vec3 {
  const members = bakedGroupOf(placements, placement.id)?.members ?? [placement];
  const mean = (axis: 0 | 1 | 2): number => members.reduce((sum, member) => sum + member.position[axis], 0) / members.length;
  return [mean(0), mean(1), mean(2)];
}

/**
 * The document with `to` where `from` stands (a script's "replace" at its place): with its turn and size too, but for a
 * baked group (either one), which is only moved, whole, its middle on the other's.
 */
export function withPlaceOf(document: ModDocument, to: string, from: string, places: readonly ModPlacement[] = document.placements): ModDocument {
  const old = places.find((placement) => placement.id === from);
  const comes = document.placements.find((placement) => placement.id === to);
  if (old === undefined || comes === undefined || to === from) {
    return document;
  }
  const oldGroup = bakedGroupOf(places, from);
  const group = bakedGroupOf(document.placements, to);
  if (oldGroup === null && group === null) {
    return { ...document, placements: document.placements.map((placement) => (placement.id === to ? { ...placement, position: old.position, rotation: old.rotation, scale: old.scale } : placement)) };
  }
  const target = middleOf(places, old);
  const middle = middleOf(document.placements, comes);
  const moved = new Set((group?.members ?? [comes]).map((member) => member.id));
  return {
    ...document,
    placements: document.placements.map((placement) =>
      moved.has(placement.id)
        ? { ...placement, position: [placement.position[0] + target[0] - middle[0], placement.position[1] + target[1] - middle[1], placement.position[2] + target[2] - middle[2]] as Vec3 }
        : placement,
    ),
  };
}
