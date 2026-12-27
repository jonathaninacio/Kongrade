/**
 * The order of the names in a BYML document. The game searches a name in a sorted list, so the order must be exactly
 * the one that it expects: the order of the bytes of the names in UTF-8.
 */

/**
 * Compares two texts in this order. The result is less than 0 when `first` comes before `second`.
 *
 * The texts are not turned into bytes, because a large map has too many of them. Comparing the characters gives the
 * same order, with one exception: a character that takes two places in the text always comes after a character that
 * takes one.
 */
export function compareUtf8(first: string, second: string): number {
  const length = Math.min(first.length, second.length);
  for (let index = 0; index < length; index++) {
    const [ofFirst, ofSecond] = [first.charCodeAt(index), second.charCodeAt(index)];
    if (ofFirst === ofSecond) {
      continue;
    }
    if (isHalfCharacter(ofFirst) === isHalfCharacter(ofSecond)) {
      return ofFirst - ofSecond;
    }
    return isHalfCharacter(ofFirst) ? 1 : -1;
  }
  return first.length - second.length;
}

/** The numbers that Unicode keeps for the halves of the characters that take two places. */
const HALF_CHARACTERS = { first: 0xd800, last: 0xdfff } as const;

/** Whether a place of a text has only one half of a character. */
function isHalfCharacter(place: number): boolean {
  return place >= HALF_CHARACTERS.first && place <= HALF_CHARACTERS.last;
}
