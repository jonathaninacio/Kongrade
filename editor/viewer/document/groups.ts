/**
 * The groups of the elements of a mod. A click on an element of a group selects the whole group.
 *
 * A group has two elements or more: with only one, it is not a group any more. A group is never inside another group.
 */

import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { placementWithId, withEachPlacement } from "./placementList.ts";

/** The name that Kongrade gives to a new group: "Group001". The user can change it. */
export const GROUP_NAME = /^Group(\d{3,})$/;
const GROUP_DIGITS = 3;

/** The name of the next new group. `others` is how many groups will be made before it. */
export function nextGroupName({ placements }: ModDocument, others = 0): string {
  const numbers = placements.map(({ group = "" }) => Number(GROUP_NAME.exec(group)?.[1] ?? 0));
  const highest = numbers.reduce((highestYet, number) => Math.max(highestYet, number), 0);
  return `Group${String(highest + others + 1).padStart(GROUP_DIGITS, "0")}`;
}

/** The ids of the elements of a group. Empty when there is no such group. */
export function groupMembers({ placements }: ModDocument, name: string): string[] {
  const members = placements.filter(({ group }) => group === name).map(({ id }) => id);
  return members.length >= 2 ? members : [];
}

export function groupNames(document: ModDocument): string[] {
  const names = new Set(document.placements.flatMap(({ group }) => group ?? []));
  return [...names].filter((name) => groupMembers(document, name).length > 0);
}

/** The element out of its group. */
function onItsOwn(placement: ModPlacement): ModPlacement {
  return { ...placement, group: undefined, baked: undefined };
}

/** The mod without the groups that have only one element left. */
export function withGroupsTidied(document: ModDocument): ModDocument {
  const names = new Set(groupNames(document));
  const isAlone = ({ group }: ModPlacement): boolean => group !== undefined && !names.has(group);
  return document.placements.some(isAlone) ? withEachPlacement(document, (placement) => (isAlone(placement) ? onItsOwn(placement) : placement)) : document;
}

/**
 * The mod with these elements in a new group. When some of them are in a group already, their whole group goes into the
 * new one. Null when the new group would have fewer than two elements.
 */
export function withGroup(document: ModDocument, ids: readonly string[]): { readonly document: ModDocument; readonly name: string } | null {
  const chosen = document.placements.filter(({ id }) => ids.includes(id));
  const oldGroups = new Set(chosen.flatMap(({ group }) => group ?? []));
  const members = new Set(document.placements.filter((placement) =>
    chosen.includes(placement) || (placement.group !== undefined && oldGroups.has(placement.group))));
  if (members.size < 2) {
    return null;
  }
  const name = nextGroupName(document);
  const grouped = withEachPlacement(document, (placement) => (members.has(placement) ? { ...onItsOwn(placement), group: name } : placement));
  return { document: withGroupsTidied(grouped), name };
}

/** The mod with another name for a group. Two groups cannot have the same name: the caller checks it. */
export function withGroupRenamed(document: ModDocument, from: string, to: string): ModDocument {
  return groupMembers(document, from).length === 0
    ? document
    : withEachPlacement(document, (placement) => (placement.group === from ? { ...placement, group: to } : placement));
}

/** The mod with these elements in a group that exists. When the group is baked, they are baked with it. */
export function withAddedToGroup(document: ModDocument, ids: readonly string[], name: string): ModDocument {
  if (groupMembers(document, name).length === 0) {
    return document;
  }
  const isBaked = document.placements.every(({ group, baked }) => group !== name || baked === true);
  const joined = (placement: ModPlacement): ModPlacement => ({ ...placement, group: name, baked: isBaked ? true : undefined });
  return withGroupsTidied(withEachPlacement(document, (placement) => (ids.includes(placement.id) ? joined(placement) : placement)));
}

/** The mod without this group. Its elements stay where they are. */
export function withoutGroup(document: ModDocument, name: string): ModDocument {
  return withEachPlacement(document, (placement) => (placement.group === name ? onItsOwn(placement) : placement));
}

/**
 * What a click on an element selects: its whole group, or the element alone. The element is the last one, because the
 * Properties show the last one.
 */
export function clickedCopies(document: ModDocument, id: string): string[] {
  const group = placementWithId(document, id)?.group;
  const members = group === undefined ? [] : groupMembers(document, group);
  return [...members.filter((member) => member !== id), id];
}

/** The name of the group that has exactly these elements. Null when there is none. */
export function groupOfSelection(document: ModDocument, ids: readonly string[]): string | null {
  const group = placementWithId(document, ids[0])?.group;
  const members = group === undefined ? [] : groupMembers(document, group);
  return group !== undefined && members.length > 0 && members.length === ids.length && members.every((id) => ids.includes(id)) ? group : null;
}
