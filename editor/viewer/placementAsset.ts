/**
 * A copy's asset, and ungrouping a copy of a group.
 *
 * A group (a catalogue asset of several elements) is copied as one: the copy places its first element, and the others
 * keep their place, turn and stretch relative to it (as Create draws them: copy · first⁻¹ · element). "Ungroup" (Create's
 * right-click menu) turns such a copy into one copy per element, each where it was: the first element keeps the copy
 * (its id, its dialogue, its cell size…), the others become new copies. The catalogue does not change: an ungrouped
 * copy names the one element of its asset it places (`ModPlacement.element`), and `placementAsset` gives that element
 * as an asset of its own (the first one keeps the group's dependencies).
 *
 * Plain data, without dependencies on the window (tested in tests/viewer/placementAsset.test.ts).
 */

import type { CapturedElement, CatalogueAsset } from "./assetCatalogue.ts";
import { withPlacement, type ModDocument, type ModPlacement, type Vec3 } from "./modDocument.ts";
import { affineOf, chainAffine, invertAffine, type Affine } from "../../core/voxel/carve.ts";

/** The asset a copy places: the catalogue's asset, or, for an ungrouped copy, its one element as an asset of its own. */
export function placementAsset(asset: CatalogueAsset, placement: Pick<ModPlacement, "element">): CatalogueAsset | undefined {
  if (placement.element === undefined) {
    return asset;
  }
  const element = [asset.element, ...asset.parts].find((candidate) => candidate.id === placement.element);
  if (element === undefined) {
    return undefined;
  }
  const isFirst = element === asset.element;
  return {
    ...asset,
    key: `${asset.key}#${element.id}`,
    element,
    parts: [],
    withDependencies: isFirst && asset.withDependencies,
    dependencies: isFirst ? asset.dependencies : [],
  };
}

const DEGREES = 180 / Math.PI;

/**
 * The place, turn (degrees, Z · Y · X as the game and `affineOf`) and stretch of an affine transform without shear. A
 * transform with shear (a part turned inside a copy stretched unevenly) gets the nearest turn and stretch.
 */
export function transformOfAffine(matrix: Affine): { position: Vec3; rotation: Vec3; scale: Vec3 } {
  const m = (index: number): number => matrix[index] ?? 0;
  const column = (k: number): Vec3 => [m(k), m(4 + k), m(8 + k)];
  const length = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
  const columns = [column(0), column(1), column(2)];
  const scale = columns.map(length) as unknown as [number, number, number];
  // A mirror (negative determinant) is kept on X.
  const [a, b, c] = columns as [Vec3, Vec3, Vec3];
  const determinant = a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);
  if (determinant < 0) {
    scale[0] = -scale[0];
  }
  const r = (row: number, k: number): number => (columns[k]?.[row] ?? 0) / (scale[k] || 1);
  // R = Rz · Ry · Rx: r20 = −sin y, r21 = cos y sin x, r22 = cos y cos x, r10 = sin z cos y, r00 = cos z cos y.
  const sinY = Math.max(-1, Math.min(1, -r(2, 0)));
  const y = Math.asin(sinY);
  let x: number;
  let z: number;
  if (Math.abs(sinY) < 0.999999) {
    x = Math.atan2(r(2, 1), r(2, 2));
    z = Math.atan2(r(1, 0), r(0, 0));
  } else {
    // Straight up or down: only x − z (or x + z) is known; z is 0.
    x = Math.atan2(-r(1, 2), r(1, 1));
    z = 0;
  }
  const clean = (value: number): number => (Math.abs(value) < 1e-9 ? 0 : value);
  return {
    position: [m(3), m(7), m(11)],
    rotation: [clean(x * DEGREES), clean(y * DEGREES), clean(z * DEGREES)],
    scale: [scale[0], scale[1], scale[2]],
  };
}

/** Where an element of a group copy is in the map: copy · first⁻¹ · element. */
export function elementTransform(placement: Pick<ModPlacement, "position" | "rotation" | "scale">, first: CapturedElement, element: CapturedElement): { position: Vec3; rotation: Vec3; scale: Vec3 } {
  if (element === first) {
    return { position: placement.position, rotation: placement.rotation, scale: placement.scale };
  }
  const toCopy = affineOf({ position: placement.position, rotation: placement.rotation, scale: placement.scale });
  const fromFirst = invertAffine(affineOf({ position: first.position, rotation: first.rotation, scale: first.scale }));
  const ownPlace = affineOf({ position: element.position, rotation: element.rotation, scale: element.scale });
  return transformOfAffine(chainAffine(chainAffine(ownPlace, fromFirst), toCopy));
}

/** True when a copy can be ungrouped: a copy of a group, not ungrouped yet. */
export function canUngroup(asset: CatalogueAsset | undefined, placement: Pick<ModPlacement, "element">): boolean {
  return asset !== undefined && placement.element === undefined && asset.parts.length > 0;
}

/**
 * The document with a group copy ungrouped (by its id): the copy now places only the group's first element, and each
 * other element becomes a new copy where it was (with its own dig depth, when it had one). Unknown id or not a group:
 * unchanged.
 */
export function withPlacementUngrouped(document: ModDocument, id: string, asset: CatalogueAsset): ModDocument {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined || !canUngroup(asset, placement)) {
    return document;
  }
  const first = asset.element;
  const depthOf = (element: CapturedElement): Pick<ModPlacement, "digDepths"> => {
    const depth = placement.digDepths?.[element.id];
    return depth === undefined ? {} : { digDepths: { [element.id]: depth } };
  };
  const { digDepths: _groupDepths, ...kept } = placement;
  let result: ModDocument = {
    ...document,
    placements: document.placements.map((candidate) => (candidate.id === id ? { ...kept, label: first.label, ...depthOf(first), element: first.id } : candidate)),
  };
  for (const part of asset.parts) {
    result = withPlacement(result, {
      assetKey: placement.assetKey,
      label: part.label,
      ...elementTransform(placement, first, part),
      element: part.id,
      ...depthOf(part),
    });
  }
  return result;
}
