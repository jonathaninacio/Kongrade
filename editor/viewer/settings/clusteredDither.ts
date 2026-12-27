/**
 * The pattern of pixels that makes the ground look see-through.
 */

/**
 * The order in which the pixels of the pattern appear when the ground gets less see-through, row by row. The first ones
 * are in the middle. So the drawn pixels make regular clumps, and not noise.
 */
export function clusteredDitherMatrix(size: number): number[] {
  const middle = (size - 1) / 2;
  const cells = Array.from({ length: size * size }, (_, index) => {
    const x = (index % size) - middle;
    const y = Math.floor(index / size) - middle;
    return { index, distance: Math.hypot(x, y), angle: Math.atan2(y, x) };
  });
  const inOrder = cells.toSorted((a, b) => a.distance - b.distance || a.angle - b.angle);
  const orders = new Map(inOrder.map(({ index }, order) => [index, order]));
  return cells.map(({ index }) => orders.get(index) ?? 0);
}
