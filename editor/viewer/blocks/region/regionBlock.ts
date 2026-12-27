/**
 * The Region block: a box that gives a name to a place of the map. It is only for the people who build the map and for
 * their AI. The game never gets it.
 *
 * The name of a region is the name of its element, and its scale is its size in metres. A region is never turned, so it
 * is easy to know what is inside.
 */

import type { NumberLimits } from "../../../../core/formats/readJson.ts";
import type { Box } from "../../../../core/geometry/box.ts";
import { type Vector3, vectorFrom } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../../document/modDocument.ts";
import { freeName, withPlacementChanged } from "../../document/placementList.ts";
import { middleOfBoxOn, sizeWithin } from "../blockSizes.ts";
import { REGION_DESCRIPTION_MAX, regionNameRefusal, type RegionRefusal } from "./regionRefusals.ts";

export const REGION_KEY = "builtin:Region";
export const REGION_NAME = "Region";

export const REGION_COLOR_NAMES = ["blue", "teal", "green", "amber", "red", "pink", "purple", "slate"] as const;
export type RegionColor = (typeof REGION_COLOR_NAMES)[number];

/** The name of a region is written in white on its colour, so all these colours are dark enough. */
export const REGION_COLORS: Readonly<Record<RegionColor, string>> = {
  blue: "#2563c9",
  teal: "#0f8a80",
  green: "#2e8540",
  amber: "#b86e00",
  red: "#c8372d",
  pink: "#c2387f",
  purple: "#7b4fc9",
  slate: "#5b6475",
};

/** The smallest and the largest side of a region, in metres. */
export const REGION_SIZE_LIMITS: NumberLimits = [1, 5000];
/** The size of a new region, in metres. */
const NEW_SIZE: Vector3 = [40, 20, 40];
const NEW_BELOW = 2;

/** Something to do in the region. The user writes it for himself or for the AI. */
export type RegionTask = {
  readonly text: string;
  readonly done: boolean;
};

export type Region = {
  readonly color: RegionColor;
  readonly description: string;
  readonly tasks: readonly RegionTask[];
};

const DEFAULT_REGION: Region = { color: "blue", description: "", tasks: [] };

export function isRegion({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === REGION_KEY;
}

export function regionOf({ region = DEFAULT_REGION }: Pick<ModPlacement, "region">): Region {
  return region;
}

export function regionsOf({ placements }: ModDocument): ModPlacement[] {
  return placements.filter(isRegion);
}

export function regionSize(size: Vector3): Vector3 {
  return sizeWithin(size, REGION_SIZE_LIMITS);
}

export function regionBox({ position, scale }: Pick<ModPlacement, "position" | "scale">): Box {
  return {
    low: vectorFrom((axis) => position[axis] - Math.abs(scale[axis]) / 2),
    high: vectorFrom((axis) => position[axis] + Math.abs(scale[axis]) / 2),
  };
}

/** `at` is the point where the user clicked. */
export function newRegionPlacement(document: ModDocument, at: Vector3): NewPlacement {
  return {
    assetKey: REGION_KEY,
    label: freeName(REGION_NAME, regionsOf(document)),
    position: middleOfBoxOn(at, NEW_SIZE, NEW_BELOW),
    rotation: [0, 0, 0],
    scale: NEW_SIZE,
    region: { ...DEFAULT_REGION, color: freeColor(document) },
  };
}

/** The first colour that no region has. When all are taken, the colours start again. */
function freeColor(document: ModDocument): RegionColor {
  const regions = regionsOf(document);
  const taken = new Set(regions.map((region) => regionOf(region).color));
  return REGION_COLOR_NAMES.find((color) => !taken.has(color)) ?? REGION_COLOR_NAMES[regions.length % REGION_COLOR_NAMES.length] ?? DEFAULT_REGION.color;
}

/** The mod with some of the settings of a region changed. */
export function withRegionSet(document: ModDocument, id: string, change: Partial<Region>): ModDocument {
  return withPlacementChanged(document, id, (placement) => (isRegion(placement) ? { ...placement, region: { ...regionOf(placement), ...change } } : placement));
}

export function withRegionColor(document: ModDocument, id: string, color: RegionColor): ModDocument {
  return withRegionSet(document, id, { color });
}

export function withRegionDescription(document: ModDocument, id: string, description: string): ModDocument | RegionRefusal {
  return description.length > REGION_DESCRIPTION_MAX ? "descriptionLong" : withRegionSet(document, id, { description });
}

export function withRegionNamed(document: ModDocument, id: string, name: string): ModDocument | RegionRefusal {
  const label = name.trim();
  return regionNameRefusal(name) ?? withPlacementChanged(document, id, (placement) => (isRegion(placement) ? { ...placement, label } : placement));
}

/** The mod without its regions. The export starts from it. */
export function withoutRegions(document: ModDocument): ModDocument {
  return document.placements.some(isRegion) ? { ...document, placements: document.placements.filter((placement) => !isRegion(placement)) } : document;
}
