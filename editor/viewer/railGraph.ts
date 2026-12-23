/**
 * The rails of a minecart: the cart's "GraphRail" link holds a graph whose nodes
 * ("MinecartRail") have a place, and whose edges go from a node to another (by the nodes' Guid) along a cubic Bézier
 * curve: node, two control points, node. A node with two edges going out is a fork, with two coming in a merge. The
 * cart's other links hold its stations ("Minecart_Station") and its switches ("MinecartRailSwitch", which name the fork
 * by its node's number). Read from the map as the game has it; nothing is computed by the game here.
 */

import { isBymlArray, isBymlHash, isBymlScalar, BymlTypeCode, type BymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import type { Vec3 } from "./sceneData.ts";

export interface RailEdge {
  /** Indices in `nodes`. */
  readonly from: number;
  readonly to: number;
  readonly controls: readonly [Vec3, Vec3];
}

export interface RailGraph {
  readonly nodes: readonly Vec3[];
  readonly edges: readonly RailEdge[];
  /** Nodes where the rail splits or joins (two edges out, or two in). */
  readonly junctions: readonly number[];
  readonly stations: readonly Vec3[];
}

function float(value: BymlValue | undefined): number {
  if (!isBymlScalar(value)) {
    return 0;
  }
  const view = new DataView(value.bytes.buffer, value.bytes.byteOffset, value.bytes.length);
  if (value.typeCode === BymlTypeCode.float32) {
    return view.getFloat32(0, true);
  }
  if (value.typeCode === BymlTypeCode.int32) {
    return view.getInt32(0, true);
  }
  return 0;
}

function vector(value: BymlValue | undefined): Vec3 {
  return isBymlHash(value) ? [float(value.entries.get("X")), float(value.entries.get("Y")), float(value.entries.get("Z"))] : [0, 0, 0];
}

function items(hash: BymlHash, key: string): BymlHash[] {
  const value = hash.entries.get(key);
  return isBymlArray(value) ? value.items.filter(isBymlHash) : [];
}

/** The rail graph an object's links hold ("GraphRail", the first one), with its stations; null when it has none. */
export function railGraphOf(object: BymlHash): RailGraph | null {
  const links = object.entries.get("Links");
  if (!isBymlHash(links)) {
    return null;
  }
  const graph = items(links, "GraphRail")[0];
  if (graph === undefined) {
    return null;
  }
  const nodeItems = items(graph, "Nodes");
  const indexOfGuid = new Map<string, number>();
  nodeItems.forEach((node, index) => {
    const guid = node.entries.get("Guid");
    if (typeof guid === "string") {
      indexOfGuid.set(guid, index);
    }
  });
  const edges: RailEdge[] = [];
  for (const edge of items(graph, "Edges")) {
    const from = indexOfGuid.get(String(edge.entries.get("From")));
    const to = indexOfGuid.get(String(edge.entries.get("To")));
    const controls = edge.entries.get("ControlPoints");
    const points = isBymlArray(controls) ? controls.items.map((point) => vector(point)) : [];
    if (from === undefined || to === undefined || points.length !== 2) {
      continue;
    }
    edges.push({ from, to, controls: [points[0] as Vec3, points[1] as Vec3] });
  }
  const outCount = new Map<number, number>();
  const inCount = new Map<number, number>();
  for (const edge of edges) {
    outCount.set(edge.from, (outCount.get(edge.from) ?? 0) + 1);
    inCount.set(edge.to, (inCount.get(edge.to) ?? 0) + 1);
  }
  const junctions = nodeItems.map((_, index) => index).filter((index) => (outCount.get(index) ?? 0) > 1 || (inCount.get(index) ?? 0) > 1);
  return {
    nodes: nodeItems.map((node) => vector(node.entries.get("Translate"))),
    edges,
    junctions,
    stations: items(links, "Minecart_Station").map((station) => vector(station.entries.get("Translate"))),
  };
}

/** A point of a rail edge: t from 0 (its first node) to 1 (its last), on its cubic Bézier curve. */
export function railPoint(graph: RailGraph, edge: RailEdge, t: number): Vec3 {
  const p0 = graph.nodes[edge.from] ?? [0, 0, 0];
  const p3 = graph.nodes[edge.to] ?? [0, 0, 0];
  const [p1, p2] = edge.controls;
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [0, 1, 2].map((axis) => a * (p0[axis] ?? 0) + b * (p1[axis] ?? 0) + c * (p2[axis] ?? 0) + d * (p3[axis] ?? 0)) as unknown as Vec3;
}
