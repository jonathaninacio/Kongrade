/** The value of a key. It is made the first time that it is asked for, then it is kept. */
export function remember<Key, Value extends NonNullable<unknown> | null>(kept: Map<Key, Value>, key: Key, make: () => Value): Value {
  const known = kept.get(key);
  if (known !== undefined) {
    return known;
  }
  const made = make();
  kept.set(key, made);
  return made;
}
