/**
 * The list of the info window: elements with the same name go together in one fold (the game has hundreds of
 * "BreakMapParts"), so that the whole list fits and can be shown without a limit.
 */

export interface NameGroup<T> {
  readonly name: string;
  readonly items: readonly T[];
}

/** Groups the items by name, in the order of the first item of each name (the order of the list stays the same). */
export function groupByName<T>(items: readonly T[], nameOf: (item: T) => string): NameGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = nameOf(item);
    const group = groups.get(name);
    if (group === undefined) {
      groups.set(name, [item]);
    } else {
      group.push(item);
    }
  }
  return [...groups].map(([name, grouped]) => ({ name, items: grouped }));
}
