/**
 * Why a change of a region is refused. The window shows the sentence on the field, and the AI reads it.
 */

/** The longest name of a region. */
export const REGION_NAME_MAX = 60;
export const REGION_DESCRIPTION_MAX = 2000;
/** The longest task, and the most tasks that a region can have. */
export const REGION_TASK_MAX = 300;
export const REGION_TASKS_MAX = 100;

export const REGION_REFUSALS = {
  nameEmpty: "A region needs a name.",
  nameLong: `A region's name has ${REGION_NAME_MAX} characters at most.`,
  descriptionLong: `A region's description has ${REGION_DESCRIPTION_MAX} characters at most.`,
  taskEmpty: "A task needs a text.",
  taskLong: `A task has ${REGION_TASK_MAX} characters at most.`,
  tooManyTasks: `A region keeps ${REGION_TASKS_MAX} tasks at most.`,
  noTask: "The region has no task at this place in its list.",
} as const;

export type RegionRefusal = keyof typeof REGION_REFUSALS;

/** Null: the name is right. */
export function regionNameRefusal(name: string): RegionRefusal | null {
  const { length } = name.trim();
  if (length === 0) {
    return "nameEmpty";
  }
  return length > REGION_NAME_MAX ? "nameLong" : null;
}

/** Null: the task is right. */
export function regionTaskRefusal(task: string): RegionRefusal | null {
  const { length } = task.trim();
  if (length === 0) {
    return "taskEmpty";
  }
  return length > REGION_TASK_MAX ? "taskLong" : null;
}
