/**
 * Small questions and changes on lists. A change makes a new list: the old one never changes.
 */

export function withItemAt<Item>(list: readonly Item[], index: number, item: Item): Item[] {
  return list.map((old, at) => (at === index ? item : old));
}

export function withoutItemAt<Item>(list: readonly Item[], index: number): Item[] {
  return list.filter((_, at) => at !== index);
}

/** True when `value` is one of `choices`. TypeScript then knows which ones it can be. */
export function isOneOf<Choice extends string | number>(choices: readonly Choice[], value: unknown): value is Choice {
  return choices.some((choice) => choice === value);
}
