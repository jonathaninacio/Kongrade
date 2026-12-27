/**
 * Small changes on objects. A change makes a new object: the old one never changes.
 */

/** The same object, without the fields that are undefined. */
export function withoutUndefined<Fields extends object>(object: Fields): Fields {
  const given = { ...object };
  for (const name in given) {
    if (given[name] === undefined) {
      delete given[name];
    }
  }
  return given;
}

/**
 * The object with these new values. When it has them already, it is the same object. A field that becomes undefined
 * goes away.
 */
export function withFields<Fields extends object>(object: Fields, changes: Partial<Fields>): Fields {
  for (const name in changes) {
    if (changes[name] !== object[name]) {
      return withoutUndefined({ ...object, ...changes });
    }
  }
  return object;
}
