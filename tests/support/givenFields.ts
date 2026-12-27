/**
 * The fields of an object that have a value.
 *
 * An optional field that nobody gave is `undefined`. A strict comparison sees it as different from a field that is not
 * there, but for Kongrade the two are the same.
 */
export function givenFields(object: object | null | undefined): object {
  return Object.fromEntries(Object.entries(object ?? {}).filter(([, value]) => value !== undefined));
}
