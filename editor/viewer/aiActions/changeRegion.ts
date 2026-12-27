/**
 * Changes a region for the AI: its name, its colour, its description and its list of tasks.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { type JsonFields, listOf, oneOf, ownFieldsOf, readText, wholeNumberIn } from "../../../core/formats/jsonReaders.ts";
import { isRegion, REGION_COLOR_NAMES, withRegionColor, withRegionDescription, withRegionNamed } from "../blocks/region/regionBlock.ts";
import { REGION_REFUSALS, REGION_TASKS_MAX, type RegionRefusal } from "../blocks/region/regionRefusals.ts";
import { withRegionTaskAdded, withRegionTaskDone, withRegionTaskRemoved } from "../blocks/region/regionTasks.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { elementOfKind } from "./elements.ts";

type RegionChange = (document: ModDocument, id: string, given: JsonFields) => ModDocument;

/** The numbers of the tasks are those of the list as it was, so the new tasks come last. */
const CHANGES: readonly RegionChange[] = [withNameRead, withColorRead, withDescriptionRead, withTasksDone, withTasksRemoved, withTasksAdded];

/** The number of a task: its place in the list, from 0. */
const readTaskNumbers = listOf(wholeNumberIn([0, REGION_TASKS_MAX - 1]));

export function withRegionChanged(document: ModDocument, id: JsonValue | undefined, given: JsonObject): ModDocument {
  const region = elementOfKind(document, id, isRegion, "a region");
  const fields = ownFieldsOf(given);
  return CHANGES.reduce((mod, change) => change(mod, region.id, fields), document);
}

/** Stops with the sentence that the window shows when it refuses a change. */
function notRefused(made: ModDocument | RegionRefusal): ModDocument {
  if (typeof made === "string") {
    throw new Error(REGION_REFUSALS[made]);
  }
  return made;
}

function withNameRead(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const name = readIfGiven("name", readText);
  return name === undefined ? document : notRefused(withRegionNamed(document, id, name));
}

function withColorRead(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const color = readIfGiven("color", oneOf(REGION_COLOR_NAMES));
  return color === undefined ? document : withRegionColor(document, id, color);
}

function withDescriptionRead(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const description = readIfGiven("description", readText);
  return description === undefined ? document : notRefused(withRegionDescription(document, id, description));
}

function withTasksDone(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const done = (readIfGiven("done", readTaskNumbers) ?? []).map((index) => ({ index, isDone: true }));
  const undone = (readIfGiven("undone", readTaskNumbers) ?? []).map((index) => ({ index, isDone: false }));
  return [...done, ...undone].reduce((mod, { index, isDone }) => notRefused(withRegionTaskDone(mod, id, index, isDone)), document);
}

/** From the last one to the first one: a task that goes away changes the numbers of those after it. */
function withTasksRemoved(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const removed = [...new Set(readIfGiven("removeTasks", readTaskNumbers))].sort((first, second) => second - first);
  return removed.reduce((mod, index) => notRefused(withRegionTaskRemoved(mod, id, index)), document);
}

function withTasksAdded(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const added = readIfGiven("addTasks", listOf(readText)) ?? [];
  return added.reduce((mod, task) => notRefused(withRegionTaskAdded(mod, id, task)), document);
}
