/**
 * Finds the elements and the groups that the AI names.
 */

import type { JsonValue } from "../../../core/formats/json.ts";
import { listOf, readText } from "../../../core/formats/jsonReaders.ts";
import { groupMembers } from "../document/groups.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { placementWithId } from "../document/placementList.ts";

export function elementOf(document: ModDocument, id: JsonValue | undefined): ModPlacement {
  const placement = typeof id === "string" ? placementWithId(document, id) : undefined;
  if (placement === undefined) {
    throw new Error(`The mod has no element ${String(id)}: see describe_mod.`);
  }
  return placement;
}

/** An element that must be of one kind. `kind` ends the sentence of the refusal: "a region". */
export function elementOfKind(document: ModDocument, id: JsonValue | undefined, isOfKind: (placement: ModPlacement) => boolean, kind: string): ModPlacement {
  const placement = elementOf(document, id);
  if (!isOfKind(placement)) {
    throw new Error(`${placement.label} is not ${kind}.`);
  }
  return placement;
}

/** The ids of some elements of the mod: one at least. */
export function idsOf(document: ModDocument, given: JsonValue | undefined): string[] {
  const ids = listOf(readText)(given, "ids");
  if (ids.length === 0) {
    throw new Error("ids must name one element at least.");
  }
  ids.forEach((id) => elementOf(document, id));
  return ids;
}

/** The name of a group of the mod. */
export function groupOf(document: ModDocument, name: JsonValue | undefined): string {
  if (typeof name !== "string" || groupMembers(document, name).length === 0) {
    throw new Error(`The mod has no group ${String(name)}.`);
  }
  return name;
}

/** What a change of the mod gives: the mod, and the group that it made or changed. */
export interface ChangedGroup {
  readonly document: ModDocument;
  readonly name: string;
  readonly members: readonly string[];
}
