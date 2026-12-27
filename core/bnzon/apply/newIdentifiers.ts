/**
 * Gives new identifiers to a copied object, and to every object that it holds.
 *
 * An identifier is computed from a seed, which is a text of the patch. So the same mod always makes the same
 * identifiers, and a save stays valid when the mod is installed again.
 */

import { listValue } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, BymlTypeCode, type BymlValue, isBymlScalar } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import type { CopyObjectOperation, FieldPath } from "../bnzonTypes.ts";
import { objectIdOf } from "./bymlFields.ts";
import { renewRail } from "./copiedRails.ts";
import { changeLinkedObjects } from "./objectLinks.ts";
import type { PatchRun } from "./patchRun.ts";

/** An object that got new identifiers. */
export interface RenewedObject {
  readonly originalId: string;
  readonly newId: string;
  readonly original: BymlHash;
}

/** What a copy learns while its objects get new identifiers. */
export interface Renewal {
  /** The copy first, then its linked objects. */
  readonly renewed: RenewedObject[];
  /** The linked objects that an earlier operation of the patch has copied already. They do not change. */
  readonly reused: Set<BymlHash>;
  /** The link paths of the operation's `linkIdSeeds` that were found. */
  readonly usedLinkSeeds: Set<string>;
  /**
   * The seed of each linked object, by its identifier in the game.
   *
   * Several links can hold the same object, such as a switch that one object turns on and that another one reads. It
   * must stay one object, so it gets the same identifiers in each link.
   */
  readonly seedsByOriginal: Map<string, string>;
}

export function startRenewal(): Renewal {
  return { renewed: [], reused: new Set(), usedLinkSeeds: new Set(), seedsByOriginal: new Map() };
}

/**
 * Makes a copy of an object with new identifiers, computed from `seed`. `path` is where the copy of the operation holds
 * this object, and is empty for the copy itself.
 *
 * The objects of its links are copied too. The seed of a linked object comes from `linkIdSeeds`, or from the seed of
 * its holder and the name of the link.
 */
export function renewIdentifiers(
  run: PatchRun,
  object: BymlHash,
  operation: CopyObjectOperation,
  renewal: Renewal,
  seed: string = operation.idSeed,
  path: FieldPath = [],
): BymlHash {
  const earlier = earlierCopyOf(run, object, operation, path);
  if (earlier !== undefined) {
    renewal.reused.add(earlier);
    return earlier;
  }
  const entries = new Map(object.entries);
  renewObjectId(run, entries, object, renewal, seed);
  if (typeof entries.get("Guid") === "string") {
    const guid = computeUuid5(run.idNamespace, `${seed}/guid`);
    entries.set("Guid", guid);
    if (entries.has("PreviousIds")) {
      entries.set("PreviousIds", listValue([guid]));
    }
  }
  renewGuidUInt64(entries, run.idNamespace, seed);
  if (typeof entries.get("PlacementFileName") === "string") {
    entries.set("PlacementFileName", operation.toMap);
  }
  changeLinkedObjects(entries, (linked, link, position) => {
    const linkPath = [...path, "Links", link, position];
    const givenSeed = operation.linkIdSeeds.get(linkPath.join("."));
    if (givenSeed !== undefined) {
      renewal.usedLinkSeeds.add(linkPath.join("."));
    }
    const linkedSeed = givenSeed ?? renewal.seedsByOriginal.get(objectIdOf(linked) ?? "") ?? `${seed}/${link}${position}`;
    return renewIdentifiers(run, linked, operation, renewal, linkedSeed, linkPath);
  });
  renewRail(entries, seed, run.idNamespace, operation.toMap);
  return { kind: "hash", entries };
}

/**
 * The copy of a linked object that an earlier operation made. The new object is linked to it, instead of a second copy.
 *
 * There is none when the operation gives this object a seed of its own, or when the copied object comes from the same
 * map: each copy then has its own linked objects.
 */
function earlierCopyOf(run: PatchRun, object: BymlHash, { fromMap, toMap, linkIdSeeds }: CopyObjectOperation, path: FieldPath): BymlHash | undefined {
  const id = objectIdOf(object);
  const mayBeCopied = path.length > 0 && id !== undefined && fromMap !== toMap && !linkIdSeeds.has(path.join("."));
  return mayBeCopied ? run.copiedNodes.get(copiedNodeKey(fromMap, id)) : undefined;
}

/** The key of an object of the game in `PatchRun.copiedNodes`. */
export function copiedNodeKey(map: string, id: string): string {
  return `${map}\n${id}`;
}

function renewObjectId(run: PatchRun, entries: Map<string, BymlValue>, original: BymlHash, { renewed, seedsByOriginal }: Renewal, seed: string): void {
  const originalId = objectIdOf(original);
  if (originalId === undefined) {
    return;
  }
  const newId = computeUuid5(run.idNamespace, `${seed}/id`);
  entries.set("Id", newId);
  if (!seedsByOriginal.has(originalId)) {
    seedsByOriginal.set(originalId, seed);
  }
  // An object that several links hold is listed once.
  if (!renewed.some((other) => other.newId === newId)) {
    renewed.push({ originalId, newId, original });
  }
}

/**
 * Gives an object a new `GuidUInt64`, if it has one.
 *
 * The game finds the collision of an object by this number. ⚠️ With the number of the original, a copy would have no
 * collision, and DK would go through it.
 */
export function renewGuidUInt64(entries: Map<string, BymlValue>, namespace: string, seed: string): void {
  const current = entries.get("GuidUInt64");
  if (!isBymlScalar(current) || current.typeCode !== BymlTypeCode.uint64) {
    return;
  }
  const digits = computeUuid5(namespace, `${seed}/guid-uint64`).replaceAll("-", "").slice(0, 16);
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(`0x${digits}`), true);
  entries.set("GuidUInt64", { kind: "scalar", typeCode: BymlTypeCode.uint64, bytes });
}
