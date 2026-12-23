/**
 * The types of what a captured element needs besides its links (read by editor/viewer/captureResources.ts in the main
 * process; kept apart so that the window can use them without the readers of the game's files).
 */

export interface CapturedResources {
  /** The elements that have camera tickets, and how many each. */
  readonly cameraTickets: readonly { readonly objectId: string; readonly count: number }[];
  /** Lines of the map's preload list (paths as the list writes them, without ".zs"). */
  readonly preloadPaths: readonly string[];
  /** Messages: their message file (in the language archive) and label. */
  readonly texts: readonly { readonly file: string; readonly label: string }[];
  /** Banana list lines: the member of the banana lists and the banana's Id. */
  readonly bananaRows: readonly { readonly member: string; readonly objectId: string }[];
}

export const NO_RESOURCES: CapturedResources = { cameraTickets: [], preloadPaths: [], texts: [], bananaRows: [] };

/** What is read of an element to find its resources. */
export interface ResourceOwner {
  readonly id: string;
  readonly unitName: string;
  readonly modelName: string | null;
  readonly pieceGeometry: string | null;
  /** Other names its settings and fields give (filled by the main process: see editor/viewer/captureResources.ts). */
  readonly names?: readonly string[];
}
