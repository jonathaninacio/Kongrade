/**
 * The rail of a copied object. A rail is a line that something follows, such as the water of a waterfall.
 *
 * It has nodes, which are points, and edges. Each edge joins two nodes, and names them by their identifiers. Its
 * control points say how it bends.
 */

import { listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { vectorOf, vectorValue } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { fieldPathOf, getAtPath, setAtPath } from "../fieldPath.ts";
import { asHash } from "./bymlFields.ts";

export interface Rail {
  readonly nodes: readonly BymlValue[];
  readonly edges: readonly BymlValue[];
}

/** The rail among the fields of an object. Null when the object has none. */
function railOf(entries: ReadonlyMap<string, BymlValue>): Rail | null {
  const nodes = entries.get("Nodes");
  const edges = entries.get("Edges");
  return isBymlArray(nodes) && isBymlArray(edges) ? { nodes: nodes.items, edges: edges.items } : null;
}

function setRail(entries: Map<string, BymlValue>, { nodes, edges }: Rail): void {
  entries.set("Nodes", listValue(nodes));
  entries.set("Edges", listValue(edges));
}

/** The two fields of an edge that name its nodes. */
const EDGE_ENDS = ["From", "To"] as const;

/** Gives new identifiers to the nodes and the edges of the rail, if there is one. */
export function renewRail(entries: Map<string, BymlValue>, seed: string, idNamespace: string, toMap: string): void {
  const rail = railOf(entries);
  if (rail === null) {
    return;
  }
  /** The new identifier for each one of the game. */
  const newNames = new Map<string, string>();
  const nodes = rail.nodes.map((node, index) => renewedPart(node, `${seed}/node${index}`, { idNamespace, toMap, newNames }));
  const edges = rail.edges.map((edge, index) => {
    const renewed = renewedPart(edge, `${seed}/edge${index}`, { idNamespace, toMap, newNames });
    return isBymlHash(renewed) ? withFields(renewed, renamedEnds(renewed, newNames)) : renewed;
  });
  setRail(entries, { nodes, edges });
}

interface RailRenewal {
  readonly idNamespace: string;
  readonly toMap: string;
  readonly newNames: Map<string, string>;
}

/** A node or an edge with new identifiers. They are added to `newNames`. */
function renewedPart(part: BymlValue, seed: string, { idNamespace, toMap, newNames }: RailRenewal): BymlValue {
  if (!isBymlHash(part)) {
    return part;
  }
  const entries = new Map(part.entries);
  for (const [field, kind] of [["Id", "id"], ["Guid", "guid"]] as const) {
    const current = entries.get(field);
    if (typeof current === "string") {
      const renewed = computeUuid5(idNamespace, `${seed}/${kind}`);
      newNames.set(current, renewed);
      entries.set(field, renewed);
      if (field === "Guid" && entries.has("PreviousIds")) {
        entries.set("PreviousIds", listValue([renewed]));
      }
    }
  }
  if (typeof entries.get("PlacementFileName") === "string") {
    entries.set("PlacementFileName", toMap);
  }
  return { kind: "hash", entries };
}

function renamedEnds(edge: BymlHash, newNames: ReadonlyMap<string, string>): [string, string][] {
  return EDGE_ENDS.flatMap((end): [string, string][] => {
    const name = edge.entries.get(end);
    const renamed = typeof name === "string" ? newNames.get(name) : undefined;
    return renamed === undefined ? [] : [[end, renamed]];
  });
}

/** Changes the place of the rail, if there is one. `changeNode` changes a node, which is an object with a place. */
export function changeRailPoints(entries: Map<string, BymlValue>, changePoint: (at: Vector3) => Vector3, changeNode: (node: BymlHash) => BymlHash): void {
  const rail = railOf(entries);
  if (rail === null) {
    return;
  }
  const changedControl = (control: BymlValue): BymlValue => {
    const at = vectorOf(control);
    return at === undefined ? control : vectorValue(changePoint(at));
  };
  setRail(entries, {
    nodes: rail.nodes.map((node) => (isBymlHash(node) ? changeNode(node) : node)),
    edges: rail.edges.map((edge) => {
      const controls = isBymlHash(edge) ? edge.entries.get("ControlPoints") : undefined;
      return isBymlHash(edge) && isBymlArray(controls)
        ? withFields(edge, [["ControlPoints", listValue(controls.items.map(changedControl))]])
        : edge;
    }),
  });
}

/**
 * Puts the nodes of a rail on new points. `railPath` is where the copy holds the rail.
 *
 * It only takes straight edges: their two control points are on their two nodes.
 */
export function withRailPoints(copy: BymlHash, railPath: string, points: readonly Vector3[]): BymlHash {
  const path = fieldPathOf(railPath);
  const holder = getAtPath(copy, path);
  const rail = isBymlHash(holder) ? railOf(holder.entries) : null;
  if (!isBymlHash(holder) || rail === null) {
    throw new Error(`railPoints names "${railPath}", but the copied object has no rail there (no "Nodes" and "Edges").`);
  }
  if (rail.nodes.length !== points.length) {
    throw new Error(`railPoints gives ${points.length} points to the rail "${railPath}", which has ${rail.nodes.length} nodes.`);
  }
  const placedNodes = rail.nodes.map((node, index) => (isBymlHash(node) ? withFields(node, [["Translate", vectorValue(points[index] ?? [0, 0, 0])]]) : node));
  const pointByName = pointsByName(rail.nodes, points);
  const placedEdges = rail.edges.map((edge, index) => straightEdge(edge, pointByName, `the edge ${index} of the rail "${railPath}"`));
  return asHash(setAtPath(copy, path, withFields(holder, [["Nodes", listValue(placedNodes)], ["Edges", listValue(placedEdges)]])));
}

/** The new point of each node, by the names that an edge can call it. */
function pointsByName(nodes: readonly BymlValue[], points: readonly Vector3[]): Map<string, Vector3> {
  const named = nodes.flatMap((node, index) => {
    const names = isBymlHash(node) ? [node.entries.get("Guid"), node.entries.get("Id")] : [];
    return names.flatMap((name): [string, Vector3][] => (typeof name === "string" ? [[name, points[index] ?? [0, 0, 0]]] : []));
  });
  return new Map(named);
}

function straightEdge(edge: BymlValue, pointByName: ReadonlyMap<string, Vector3>, where: string): BymlHash {
  const controls = isBymlHash(edge) ? edge.entries.get("ControlPoints") : undefined;
  if (!isBymlHash(edge) || !isBymlArray(controls) || controls.items.length !== 2) {
    throw new Error(`railPoints: ${where} is not a straight one (two control points).`);
  }
  const ends = EDGE_ENDS.map((end) => {
    const name = edge.entries.get(end);
    const point = typeof name === "string" ? pointByName.get(name) : undefined;
    if (point === undefined) {
      throw new Error(`railPoints: ${where} does not join two of its nodes.`);
    }
    return vectorValue(point);
  });
  return withFields(edge, [["ControlPoints", listValue(ends)]]);
}
