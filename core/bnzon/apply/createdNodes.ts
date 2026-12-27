/**
 * The objects that the patch has created. A later operation can name one by its seed, to link to it.
 */

import { withFields } from "../../formats/byml/bymlEdits.ts";
import type { BymlHash, BymlValue } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { NODE_REFERENCE_KEY } from "../bnzonTypes.ts";
import type { PatchRun } from "./patchRun.ts";

/**
 * Replaces each reference of a value with the object that it names.
 *
 * A reference is an object with the key "$node". Its other fields change that object, in this place only.
 */
export function resolveNodes(run: PatchRun, value: BymlValue): BymlValue {
  if (typeof value === "string" || value.kind === "scalar" || value.kind === "binary") {
    return value;
  }
  if (value.kind === "array") {
    return { kind: "array", items: value.items.map((item) => resolveNodes(run, item)) };
  }
  const fields = [...value.entries]
    .filter(([name]) => name !== NODE_REFERENCE_KEY)
    .map(([name, item]): readonly [string, BymlValue] => [name, resolveNodes(run, item)]);
  const seed = value.entries.get(NODE_REFERENCE_KEY);
  return seed === undefined ? { kind: "hash", entries: new Map(fields) } : withFields(createdNode(run, seed), fields);
}

function createdNode(run: PatchRun, seed: BymlValue): BymlHash {
  if (typeof seed !== "string") {
    throw new Error(`"${NODE_REFERENCE_KEY}" must name the idSeed of an object created earlier in the patch.`);
  }
  const node = run.createdNodes.get(computeUuid5(run.idNamespace, `${seed}/id`));
  if (node === undefined) {
    throw new Error(`no earlier operation of this patch created an object with the seed "${seed}".`);
  }
  return node;
}
