/**
 * How far a point is from a triangle.
 *
 * The nearest place of the triangle is one of its corners, or a place on one of its sides, or a place inside it. Each
 * case is looked at in turn. The method comes from "Real-Time Collision Detection" by Christer Ericson, chapter 5.1.5.
 */

import { dotProduct, stepBetween, type Vector3 } from "../../geometry/vector3.ts";

export interface Triangle {
  readonly a: Vector3;
  readonly b: Vector3;
  readonly c: Vector3;
  /** The steps from one corner to another. */
  readonly ab: Vector3;
  readonly ac: Vector3;
  readonly bc: Vector3;
}

/** The triangle that starts at this place of the list. */
export function triangleAt(triangles: Float32Array, at: number): Triangle {
  const cornerAt = (place: number): Vector3 => [triangles[place] ?? 0, triangles[place + 1] ?? 0, triangles[place + 2] ?? 0];
  const [a, b, c] = [cornerAt(at), cornerAt(at + 3), cornerAt(at + 6)];
  return { a, b, c, ab: stepBetween(a, b), ac: stepBetween(a, c), bc: stepBetween(b, c) };
}

function distanceBetween(from: Vector3, to: Vector3): number {
  return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
}

/** The place that is `share` of the step away from a point. */
function placeAlong(from: Vector3, step: Vector3, share: number): Vector3 {
  return [from[0] + step[0] * share, from[1] + step[1] * share, from[2] + step[2] * share];
}

export function distanceToTriangle(point: Vector3, { a, b, c, ab, ac, bc }: Triangle): number {
  const fromA = stepBetween(a, point);
  const abFromA = dotProduct(ab, fromA);
  const acFromA = dotProduct(ac, fromA);
  if (abFromA <= 0 && acFromA <= 0) {
    return distanceBetween(point, a);
  }
  const fromB = stepBetween(b, point);
  const abFromB = dotProduct(ab, fromB);
  const acFromB = dotProduct(ac, fromB);
  if (abFromB >= 0 && acFromB <= abFromB) {
    return distanceBetween(point, b);
  }
  // The place that is right under the point is on the other side of a triangle's side when one of these three numbers
  // is less than 0.
  const besideAb = abFromA * acFromB - abFromB * acFromA;
  if (besideAb <= 0 && abFromA >= 0 && abFromB <= 0) {
    return distanceBetween(point, placeAlong(a, ab, abFromA / (abFromA - abFromB)));
  }
  const fromC = stepBetween(c, point);
  const abFromC = dotProduct(ab, fromC);
  const acFromC = dotProduct(ac, fromC);
  if (acFromC >= 0 && abFromC <= acFromC) {
    return distanceBetween(point, c);
  }
  const besideAc = abFromC * acFromA - abFromA * acFromC;
  if (besideAc <= 0 && acFromA >= 0 && acFromC <= 0) {
    return distanceBetween(point, placeAlong(a, ac, acFromA / (acFromA - acFromC)));
  }
  const besideBc = abFromB * acFromC - abFromC * acFromB;
  if (besideBc <= 0 && acFromB - abFromB >= 0 && abFromC - acFromC >= 0) {
    return distanceBetween(point, placeAlong(b, bc, (acFromB - abFromB) / (acFromB - abFromB + (abFromC - acFromC))));
  }
  const scale = 1 / (besideBc + besideAc + besideAb);
  return distanceBetween(point, placeAlong(placeAlong(a, ab, besideAc * scale), ac, besideAb * scale));
}
