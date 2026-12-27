/**
 * What "Undo" and "Redo" go through. A mod never changes: each change makes a new one. So the history keeps the mods as
 * they were.
 */

export interface EditHistory<Mod> {
  /** The mods before the present one. The last one is the first to undo. */
  readonly past: readonly Mod[];
  readonly present: Mod;
  /** The mods that were undone. The first one is the first to redo. */
  readonly future: readonly Mod[];
}

/** How many changes the user can choose to keep. */
export const HISTORY_STEPS = [20, 50, 100, 200, 500] as const;
export type HistorySteps = (typeof HISTORY_STEPS)[number];
export const DEFAULT_HISTORY_STEPS: HistorySteps = 100;

/** A history with nothing to undo. */
export function startHistory<Mod>(present: Mod): EditHistory<Mod> {
  return { past: [], present, future: [] };
}

/**
 * The history after a change. It keeps the last `steps` changes, and nothing can be redone. When the mod is the same
 * object, nothing changes.
 */
export function recorded<Mod>(history: EditHistory<Mod>, next: Mod, steps: number): EditHistory<Mod> {
  return next === history.present ? history : { past: lastOf([...history.past, history.present], steps), present: next, future: [] };
}

/** Null when there is nothing to undo. */
export function undone<Mod>({ past, present, future }: EditHistory<Mod>): EditHistory<Mod> | null {
  const [previous] = past.slice(-1);
  return previous === undefined ? null : { past: past.slice(0, -1), present: previous, future: [present, ...future] };
}

/** Null when there is nothing to redo. */
export function redone<Mod>({ past, present, future }: EditHistory<Mod>): EditHistory<Mod> | null {
  const [next, ...others] = future;
  return next === undefined ? null : { past: [...past, present], present: next, future: others };
}

/** The history with only the last `steps` changes. */
export function trimmed<Mod>(history: EditHistory<Mod>, steps: number): EditHistory<Mod> {
  return history.past.length <= steps ? history : { ...history, past: lastOf(history.past, steps) };
}

function lastOf<Mod>(mods: readonly Mod[], count: number): Mod[] {
  return mods.slice(Math.max(0, mods.length - count));
}
