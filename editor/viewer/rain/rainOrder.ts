/**
 * The rains of a mod: which element makes each one, and in which order they are painted.
 */

import { affineOf, applyAffine, invertAffine } from "../../../core/geometry/affine.ts";
import { mapVector, type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import { isOneOf } from "../../../core/lists.ts";
import { ANY_MATERIAL, RAINFALL_AREA_MODELS, type RainfallPaint } from "../../../core/voxel/rain/rainfallAreas.ts";
import { customRainOf, isCustomRain } from "../blocks/customRain.ts";
import type { CapturedElement } from "../catalogue/capturedAsset.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { readRainfall } from "./rainfall.ts";

/** A custom rain without a slope of its own reaches the walls: up to 90 degrees from flat. */
const DEFAULT_SLOPE = 90;
/** An area thinner than this, in metres, would hold no rain. */
const THINNEST_AREA = 0.01;

/** A rain, and when it is painted: the lower priorities come first. */
export interface OrderedRain {
  readonly rain: RainfallPaint;
  readonly priority: number;
}

/** What makes a rain in a copy: its elements. The first one is where the copy is. */
export interface RainSource {
  readonly element: CapturedElement;
  readonly parts: readonly CapturedElement[];
}

/** The rains painted on an element: all those of the mod, unless its author keeps it out of the rain. */
export function rainsOn(placement: Pick<ModPlacement, "notAffectedByRain">, rains: readonly RainfallPaint[]): readonly RainfallPaint[] {
  return placement.notAffectedByRain === true ? [] : rains;
}

/** The rain that an element of a copy makes. Null when the element is not a rain that Kongrade can paint. */
export function rainOf(element: CapturedElement, first: CapturedElement, placement: ModPlacement): RainfallPaint | null {
  const settings = readRainfall(element);
  const model = element.fields["ModelName"];
  if (settings?.effect !== "paint" || settings.material === null || settings.target === null || !isOneOf(RAINFALL_AREA_MODELS, model)) {
    return null;
  }
  const digDepth = placement.digDepths?.[element.id] ?? 0;
  return {
    model,
    ...areaOf(element, first, placement),
    material: settings.material,
    target: settings.target,
    shapeWidth: settings.width,
    shapeHeight: settings.height,
    shapeWidthRandomRange: settings.widthJitter,
    shapeHeightRandomRange: settings.heightJitter,
    interval: settings.interval,
    intervalRandomRange: settings.intervalJitter,
    seed: `${placement.id}/${element.id}`,
    ...(digDepth > 0 ? { digDepth } : {}),
  };
}

/** Where the rain of an element falls. The other elements of a copy keep their place from the first one. */
function areaOf(element: CapturedElement, first: CapturedElement, placement: ModPlacement): Pick<RainfallPaint, "center" | "rotation" | "scale"> {
  const { position, rotation, scale } = placement;
  if (element === first) {
    return { center: position, rotation, scale };
  }
  const toCopy = affineOf({ position, rotation, scale });
  const fromFirst = invertAffine(affineOf({ position: first.position, rotation: first.rotation, scale: first.scale }));
  const center: Vector3 = applyAffine(toCopy, applyAffine(fromFirst, element.position));
  return {
    center,
    rotation: vectorFrom((axis) => rotation[axis] + element.rotation[axis] - first.rotation[axis]),
    scale: vectorFrom((axis) => (scale[axis] * element.scale[axis]) / (first.scale[axis] || 1)),
  };
}

/** The rain that a custom rain block makes. */
function customRainPaint(placement: ModPlacement): RainfallPaint {
  const rain = customRainOf(placement);
  return {
    model: rain.model,
    center: placement.position,
    rotation: placement.rotation,
    scale: mapVector(placement.scale, (value) => Math.max(THINNEST_AREA, Math.abs(value))),
    material: rain.material,
    target: rain.target ?? ANY_MATERIAL,
    shapeWidth: rain.width,
    shapeHeight: rain.height,
    shapeWidthRandomRange: rain.widthJitter,
    shapeHeightRandomRange: rain.heightJitter,
    interval: rain.interval,
    intervalRandomRange: rain.intervalJitter,
    seed: `${placement.id}/custom/${rain.seed}`,
    ...(rain.behaviour === "dig" ? { digDepth: rain.digDepth } : {}),
    ...(rain.behaviour === "onTop" ? { onTop: true } : {}),
    ...(rain.slopeLimit === DEFAULT_SLOPE ? {} : { slopeLimit: rain.slopeLimit }),
  };
}

/** The rains that the elements of a mod make, in the order of the elements. */
export function modRains(placements: readonly ModPlacement[], sourceOf: (placement: ModPlacement) => RainSource | undefined): OrderedRain[] {
  return placements.flatMap((placement) => {
    if (isCustomRain(placement)) {
      return [{ rain: customRainPaint(placement), priority: customRainOf(placement).priority }];
    }
    const source = sourceOf(placement);
    const elements = source === undefined ? [] : [source.element, ...source.parts];
    return elements.flatMap((element) => {
      const rain = rainOf(element, elements[0] ?? element, placement);
      return rain === null ? [] : [{ rain, priority: 0 }];
    });
  });
}

/**
 * The rains in the order they are painted. The lower priorities come first. At the same priority, a rain that falls on
 * a material comes after the rains that paint this material: grass on rock, then soil on that grass.
 */
export function orderedModRains(rains: readonly OrderedRain[]): RainfallPaint[] {
  const depthOf = rainDepths(rains.map(({ rain }) => rain));
  return rains
    .map((entry, index) => ({ ...entry, index, depth: depthOf(entry.rain) }))
    .sort((first, second) => first.priority - second.priority || first.depth - second.depth || first.index - second.index)
    .map(({ rain }) => rain);
}

/**
 * How many rains must be painted before each one, at least: 0 for a rain that no other one prepares the ground for.
 * When two rains wait for each other, no order is right, and either one can come first.
 */
function rainDepths(rains: readonly RainfallPaint[]): (rain: RainfallPaint) => number {
  const known = new Map<RainfallPaint, number>();
  const depthOf = (rain: RainfallPaint, waiting: ReadonlySet<RainfallPaint>): number => {
    const found = known.get(rain);
    if (found !== undefined) {
      return found;
    }
    const before = rains.filter((other) => other !== rain && other.material === rain.target && !waiting.has(other));
    const depth = Math.max(0, ...before.map((other) => depthOf(other, new Set([...waiting, rain])) + 1));
    known.set(rain, depth);
    return depth;
  };
  return (rain) => depthOf(rain, new Set([rain]));
}
