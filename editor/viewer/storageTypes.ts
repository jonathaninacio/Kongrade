/** The space Kongrade takes, in bytes, as the Parameters' "Storage" shows it (measured by editor/storage.ts). */

/** The parts that can be cleared: they are made again when needed. */
export const CLEARABLE_PARTS = ["textures", "view"] as const;
export type ClearablePart = (typeof CLEARABLE_PARTS)[number];

/** The parts. */
export const STORAGE_PARTS = ["textures", "apps", "view", "yours"] as const;
export type StoragePart = (typeof STORAGE_PARTS)[number];

export type StorageView = Readonly<Record<StoragePart, number>> & {
  /** The 3D view's cache is cleared before the next start (it is in use now). */
  readonly viewAtNextStart: boolean;
};

/** The parts from the smallest to the largest, as they are shown (a large one between two small ones cut the bar). */
export function partsBySize(view: StorageView): StoragePart[] {
  return [...STORAGE_PARTS].sort((a, b) => view[a] - view[b]);
}

export function isClearablePart(part: unknown): part is ClearablePart {
  return CLEARABLE_PARTS.some((known) => known === part);
}

const MEGABYTE = 1024 * 1024;

/** A part's size, in whole megabytes. */
export function megabytes(bytes: number): string {
  const whole = Math.round(bytes / MEGABYTE);
  return bytes > 0 && whole === 0 ? "< 1 MB" : `${whole} MB`;
}

/** A part's share of the whole, in whole percents. */
export function sharePercent(bytes: number, whole: number): string {
  const share = whole === 0 ? 0 : (100 * bytes) / whole;
  return share > 0 && share < 1 ? "< 1 %" : `${Math.round(share)} %`;
}
