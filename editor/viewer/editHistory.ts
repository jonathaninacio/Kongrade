/**
 * Create's edit history: the mod documents before the one
 * shown (undone with Ctrl+Z or the left arrow), and those undone (redone with Ctrl+Y or the right arrow). The documents
 * are never changed in place (editor/viewer/modDocument.ts), so a step is just the document as it was.
 */

export interface EditHistory<T> {
  /** The documents before the present one, the oldest first. */
  readonly past: readonly T[];
  readonly present: T;
  /** The documents undone, the next one to redo first. */
  readonly future: readonly T[];
}

/** The steps the Parameters offer to keep ("History"), and the default. */
export const HISTORY_STEPS = [20, 50, 100, 200, 500] as const;
export type HistorySteps = (typeof HISTORY_STEPS)[number];
export const DEFAULT_HISTORY_STEPS: HistorySteps = 100;

/** A history that starts at `present`, with nothing to undo or redo (a mod opened or made). */
export function startHistory<T>(present: T): EditHistory<T> {
  return { past: [], present, future: [] };
}

/**
 * The history once `next` is the document: the present one becomes a step to undo (at most `steps` kept, the oldest
 * dropped), and nothing is left to redo. The same document again changes nothing.
 */
export function recorded<T>(history: EditHistory<T>, next: T, steps: number): EditHistory<T> {
  if (next === history.present) {
    return history;
  }
  return { past: [...history.past, history.present].slice(-Math.max(0, steps)), present: next, future: [] };
}

/** One step back, or null when there is none. */
export function undone<T>(history: EditHistory<T>): EditHistory<T> | null {
  const previous = history.past[history.past.length - 1];
  if (history.past.length === 0) {
    return null;
  }
  return { past: history.past.slice(0, -1), present: previous as T, future: [history.present, ...history.future] };
}

/** One step forward again, or null when there is none. */
export function redone<T>(history: EditHistory<T>): EditHistory<T> | null {
  if (history.future.length === 0) {
    return null;
  }
  const [next, ...rest] = history.future;
  return { past: [...history.past, history.present], present: next as T, future: rest };
}

/** The history keeping at most `steps` steps to undo (after the option changed). */
export function trimmed<T>(history: EditHistory<T>, steps: number): EditHistory<T> {
  return history.past.length <= steps ? history : { ...history, past: history.past.slice(-Math.max(0, steps)) };
}
