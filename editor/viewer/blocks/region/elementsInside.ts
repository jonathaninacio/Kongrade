/**
 * Finds the elements of a mod that are inside its regions. An element is inside a region when its place is in the box
 * of the region.
 */

import { type Box, boxesOverlap } from "../../../../core/geometry/box.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, TunnelName } from "../../document/modDocument.ts";
import { placementWithId } from "../../document/placementList.ts";
import { TUNNEL_IN_NAME, TUNNEL_OUT_NAME } from "../blockKeys.ts";
import { isRegion, regionBox, regionsOf } from "./regionBlock.ts";

export type ElementInside = {
  /** The id of the element, or "arrival" and "exit" for the two tunnels of a sublayer. */
  readonly id: string;
  readonly name: string;
};

interface Element extends ElementInside {
  readonly position: Vector3;
}

/** The elements of the mod that are not regions. The tunnels of a sublayer are first. */
function elementsOf(document: ModDocument): Element[] {
  const tunnel = (id: TunnelName, name: string): Element[] => (document.kind === "sublayer" ? [{ id, name, position: document[id].position }] : []);
  const copies = document.placements.filter((placement) => !isRegion(placement)).map(({ id, label, position }) => ({ id, name: label, position }));
  return [...tunnel("arrival", TUNNEL_IN_NAME), ...tunnel("exit", TUNNEL_OUT_NAME), ...copies];
}

function isInside(point: Vector3, box: Box): boolean {
  return boxesOverlap({ low: point, high: point }, box);
}

/** Empty when the mod does not have this region. */
export function elementsInside(document: ModDocument, regionId: string): ElementInside[] {
  const region = placementWithId(document, regionId);
  if (region === undefined || !isRegion(region)) {
    return [];
  }
  const box = regionBox(region);
  return elementsOf(document).filter(({ position }) => isInside(position, box)).map(({ id, name }) => ({ id, name }));
}

/** The ids of the elements, region by region. An element that is in two regions is there twice. */
export interface ElementsByRegion {
  readonly regions: readonly { readonly id: string; readonly inside: readonly string[] }[];
  /** The elements that are in no region. */
  readonly outside: readonly string[];
}

export function elementsByRegion(document: ModDocument): ElementsByRegion {
  const regions = regionsOf(document).map(({ id }) => ({ id, inside: elementsInside(document, id).map((element) => element.id) }));
  const inside = new Set(regions.flatMap((region) => region.inside));
  return { regions, outside: elementsOf(document).flatMap(({ id }) => (inside.has(id) ? [] : [id])) };
}
