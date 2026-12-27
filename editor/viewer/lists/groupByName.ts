/**
 * Puts the elements that have the same name together. The list of a map can have hundreds of them, and it shows each
 * name once.
 */

export interface NameGroup<Item> {
  readonly name: string;
  readonly items: readonly Item[];
}

/** The groups are in the order of their first items. */
export function groupByName<Item>(items: readonly Item[], nameOf: (item: Item) => string): NameGroup<Item>[] {
  return [...Map.groupBy(items, nameOf)].map(([name, grouped]) => ({ name, items: grouped }));
}
