/**
 * Puts elements in groups for the AI, takes them out, and keeps a group among the builds of the user.
 */

import type { JsonValue } from "../../../core/formats/json.ts";
import { groupProblem, joinProblem, refuseProblem } from "../bake/bakeProblems.ts";
import type { Build } from "../catalogue/builds/build.ts";
import { buildOfGroup } from "../catalogue/builds/buildOfGroup.ts";
import { groupMembers, groupOfSelection, withAddedToGroup, withGroup, withoutGroup } from "../document/groups.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { type ChangedGroup, elementOf, groupOf, idsOf } from "./elements.ts";

/** The mod with a new group. An element that is in a group brings the whole group. */
export function withElementsGrouped(document: ModDocument, given: JsonValue | undefined): ChangedGroup {
  const ids = idsOf(document, given);
  const oldGroup = groupOfSelection(document, ids);
  if (oldGroup !== null) {
    throw new Error(`These elements are already the group ${oldGroup}.`);
  }
  refuseProblem(groupProblem(document, ids));
  const made = withGroup(document, ids);
  if (made === null) {
    throw new Error("A group needs two elements or more.");
  }
  return { ...made, members: groupMembers(made.document, made.name) };
}

/** The mod with more elements in a group. `added`: how many were not in it. */
export function withElementsAdded(document: ModDocument, ids: JsonValue | undefined, group: JsonValue | undefined): ChangedGroup & { readonly added: number } {
  const name = groupOf(document, group);
  const joining = idsOf(document, ids).filter((id) => elementOf(document, id).group !== name);
  if (joining.length === 0) {
    throw new Error(`These elements are already in the group ${name}.`);
  }
  refuseProblem(joinProblem(document, joining, name));
  const made = withAddedToGroup(document, joining, name);
  return { document: made, name, members: groupMembers(made, name), added: joining.length };
}

/** The mod without a group. Its elements stay where they are. */
export function withGroupEnded(document: ModDocument, group: JsonValue | undefined): Pick<ChangedGroup, "document" | "name"> {
  const name = groupOf(document, group);
  return { document: withoutGroup(document, name), name };
}

/** A group, as a build of the catalogue. It has no picture yet. */
export function buildToAdd(document: ModDocument, group: JsonValue | undefined, addedAt: string): Build {
  const build = typeof group === "string" ? buildOfGroup(document, group, addedAt) : null;
  if (build === null) {
    throw new Error("group must be the name of a group of the mod. describe_mod shows them. To make one, use group_elements or bake_together.");
  }
  return build;
}
