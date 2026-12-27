/**
 * The space that Kongrade takes on the computer, as "Storage" shows it in the Parameters. `editor/storage.ts` measures
 * it.
 */

/** The caches, that the user can clear. Kongrade makes them again when it needs them. */
export const CLEARABLE_PARTS = ["textures", "view"] as const;
export type ClearablePart = (typeof CLEARABLE_PARTS)[number];

/** The user can also delete their "models", but Kongrade cannot make those again. */
export const STORAGE_PARTS = ["textures", "apps", "view", "models", "yours"] as const;
export type StoragePart = (typeof STORAGE_PARTS)[number];

/** The size of each part, in bytes. */
export type StorageView = Readonly<Record<StoragePart, number>> & {
  /** The editor is using the cache of the 3D view now. So it will be cleared at the next start. */
  readonly viewAtNextStart: boolean;
};

const MEGABYTE = 1024 * 1024;

/** The parts, from the smallest to the largest. */
export function partsBySize(view: StorageView): StoragePart[] {
  return STORAGE_PARTS.toSorted((a, b) => view[a] - view[b]);
}

export function megabytes(bytes: number): string {
  const whole = Math.round(bytes / MEGABYTE);
  return bytes > 0 && whole === 0 ? "< 1 MB" : `${whole} MB`;
}

/** The share of a part in the whole. */
export function sharePercent(bytes: number, whole: number): string {
  const share = whole === 0 ? 0 : (100 * bytes) / whole;
  return share > 0 && share < 1 ? "< 1 %" : `${Math.round(share)} %`;
}
