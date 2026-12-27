/**
 * Reads the rails of a minecart.
 *
 * The link "GraphRail" of the minecart has a graph. Each node of the graph has a place, and each edge goes from a node
 * to another one along a curve. The link "Minecart_Station" has the stations.
 */

import { itemsOf, objectsOf } from "../../../core/formats/byml/bymlEdits.ts";
import { vectorOf } from "../../../core/formats/byml/bymlNumbers.ts";
import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { positionOf, targetsOf, textIn } from "./objectFields.ts";
import type { RailEdge, RailGraph } from "./rails.ts";

/** Null: the object has no rails. */
export function railGraphOf(object: BymlHash): RailGraph | null {
  const graph = targetsOf(object, "GraphRail")[0];
  if (graph === undefined) {
    return null;
  }
  const nodes = objectsOf(graph.entries.get("Nodes"));
  const edges = edgesOf(graph, nodes);
  return { nodes: nodes.map(positionOf), edges, junctions: junctionsOf(nodes.length, edges), stations: targetsOf(object, "Minecart_Station").map(positionOf) };
}

/** An edge without its two nodes or its two points is left out. */
function edgesOf(graph: BymlHash, nodes: readonly BymlHash[]): RailEdge[] {
  const guids = nodes.map((node) => textIn(node, "Guid"));
  const nodeAt = (edge: BymlHash, end: "From" | "To"): number => {
    const guid = textIn(edge, end);
    return guid === null ? -1 : guids.lastIndexOf(guid);
  };
  return objectsOf(graph.entries.get("Edges")).flatMap((edge) => {
    const from = nodeAt(edge, "From");
    const to = nodeAt(edge, "To");
    const [first, second, ...others] = itemsOf(edge.entries.get("ControlPoints")).map((point): Vector3 => vectorOf(point) ?? [0, 0, 0]);
    return from < 0 || to < 0 || first === undefined || second === undefined || others.length > 0 ? [] : [{ from, to, controls: [first, second] }];
  });
}

/** The nodes with two edges that start there, or two edges that end there. */
function junctionsOf(nodeCount: number, edges: readonly RailEdge[]): number[] {
  const isJunction = (node: number): boolean => edges.filter(({ from }) => from === node).length > 1 || edges.filter(({ to }) => to === node).length > 1;
  return Array.from({ length: nodeCount }, (_, node) => node).filter(isJunction);
}
