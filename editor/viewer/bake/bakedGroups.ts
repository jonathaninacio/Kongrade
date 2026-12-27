/**
 * The groups that are baked: all their Write blocks make one piece in the game.
 *
 * The first block of the group stands for the piece. The Id of the piece is made from the id of this block, and a
 * script that uses the piece has this id.
 */

import { type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withEachPlacement } from "../document/placementList.ts";

export interface BakedGroup {
  readonly name: string;
  readonly members: readonly ModPlacement[];
}

/** The blocks of a baked group. Empty when there is no such group, or when it is not baked. */
export function bakedMembers(placements: readonly ModPlacement[], name: string): ModPlacement[] {
  const members = placements.filter(({ group }) => group === name);
  return members.length >= 2 && members.every(({ baked }) => baked === true) ? members : [];
}

export function bakedNames(placements: readonly ModPlacement[]): string[] {
  const names = new Set(placements.flatMap(({ baked, group }) => (baked === true && group !== undefined ? [group] : [])));
  return [...names].filter((name) => bakedMembers(placements, name).length > 0);
}

/** The baked group of an element. Null when it is in none. */
export function bakedGroupOf(placements: readonly ModPlacement[], id: string): BakedGroup | null {
  const name = placements.find((placement) => placement.id === id)?.group;
  const members = name === undefined ? [] : bakedMembers(placements, name);
  return name === undefined || members.length === 0 ? null : { name, members };
}

/** For each block of a baked group, the id of the first block of its group. */
export function bakedLeads(placements: readonly ModPlacement[]): Map<string, string> {
  return new Map(
    bakedNames(placements).flatMap((name) => {
      const members = bakedMembers(placements, name);
      return members.map(({ id }): [string, string] => [id, members[0]?.id ?? id]);
    }),
  );
}

/** "Bake apart": the mod where each block of the group makes its own piece again. They are still a group. */
export function withBakedApart(document: ModDocument, name: string): ModDocument {
  return withEachPlacement(document, (placement) => (placement.group === name ? { ...placement, baked: undefined } : placement));
}

/** The middle of several elements. */
function middleOf(members: readonly ModPlacement[]): Vector3 {
  return vectorFrom((axis) => members.reduce((sum, { position }) => sum + position[axis], 0) / members.length);
}

/**
 * The mod with the element `to` where the element `from` is. A script can put an element in place of another one like
 * this. `places` says where the elements are, when it is not where the mod has them.
 *
 * The element also gets the turn and the size of the other one. But when one of them is a baked group, the element is
 * only moved.
 */
export function withPlaceOf(document: ModDocument, to: string, from: string, places: readonly ModPlacement[] = document.placements): ModDocument {
  const old = places.find(({ id }) => id === from);
  const next = document.placements.find(({ id }) => id === to);
  if (old === undefined || next === undefined || to === from) {
    return document;
  }
  const oldGroup = bakedGroupOf(places, from);
  const nextGroup = bakedGroupOf(document.placements, to);
  if (oldGroup === null && nextGroup === null) {
    const { position, rotation, scale } = old;
    return withEachPlacement(document, (placement) => (placement === next ? { ...placement, position, rotation, scale } : placement));
  }
  const members = nextGroup?.members ?? [next];
  const [target, middle] = [middleOf(oldGroup?.members ?? [old]), middleOf(members)];
  const moved = (position: Vector3): Vector3 => vectorFrom((axis) => position[axis] + target[axis] - middle[axis]);
  return withEachPlacement(document, (placement) => (members.includes(placement) ? { ...placement, position: moved(placement.position) } : placement));
}
