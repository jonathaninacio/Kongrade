/**
 * Changes the "To do" list of a region. `index` is the place of a task in the list: the first one is 0.
 */

import { withItemAt, withoutItemAt } from "../../../../core/lists.ts";
import type { ModDocument } from "../../document/modDocument.ts";
import { placementWithId } from "../../document/placementList.ts";
import { isRegion, regionOf, type RegionTask, withRegionSet } from "./regionBlock.ts";
import { REGION_TASKS_MAX, type RegionRefusal, regionTaskRefusal } from "./regionRefusals.ts";

/** The mod with one more task at the end of the list, or why it cannot have it. */
export function withRegionTaskAdded(document: ModDocument, id: string, task: string): ModDocument | RegionRefusal {
  const tasks = tasksOf(document, id);
  const refusal = regionTaskRefusal(task);
  if (refusal !== null) {
    return refusal;
  }
  return tasks.length >= REGION_TASKS_MAX ? "tooManyTasks" : withRegionSet(document, id, { tasks: [...tasks, { text: task.trim(), done: false }] });
}

export function withRegionTaskDone(document: ModDocument, id: string, index: number, done: boolean): ModDocument | RegionRefusal {
  const tasks = tasksOf(document, id);
  const task = tasks[index];
  return task === undefined ? "noTask" : withRegionSet(document, id, { tasks: withItemAt(tasks, index, { ...task, done }) });
}

export function withRegionTaskRemoved(document: ModDocument, id: string, index: number): ModDocument | RegionRefusal {
  const tasks = tasksOf(document, id);
  return tasks[index] === undefined ? "noTask" : withRegionSet(document, id, { tasks: withoutItemAt(tasks, index) });
}

function tasksOf(document: ModDocument, id: string): readonly RegionTask[] {
  const region = placementWithId(document, id);
  return region === undefined || !isRegion(region) ? [] : regionOf(region).tasks;
}
