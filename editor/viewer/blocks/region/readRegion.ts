/**
 * Reads the settings of a region from a session.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, listOf, oneOf, readYesOrNo, textUpTo } from "../../../../core/formats/jsonReaders.ts";
import { type Region, REGION_COLOR_NAMES, type RegionTask } from "./regionBlock.ts";
import { REGION_DESCRIPTION_MAX, REGION_TASK_MAX, REGION_TASKS_MAX, regionTaskRefusal } from "./regionRefusals.ts";

export function readRegion(value: JsonValue | undefined, where: string): Region {
  const { read } = fieldsOf(value, where);
  return {
    color: read("color", oneOf(REGION_COLOR_NAMES)),
    description: read("description", textUpTo(REGION_DESCRIPTION_MAX)),
    tasks: read("tasks", listOf(readTask, REGION_TASKS_MAX)),
  };
}

function readTask(value: JsonValue | undefined, where: string): RegionTask {
  const { read } = fieldsOf(value, where);
  return { text: read("text", readTaskText), done: read("done", readYesOrNo) };
}

function readTaskText(value: JsonValue | undefined, where: string): string {
  if (typeof value !== "string" || regionTaskRefusal(value) !== null) {
    throw new Error(`${where} must be a text of 1 to ${REGION_TASK_MAX} characters.`);
  }
  return value;
}
