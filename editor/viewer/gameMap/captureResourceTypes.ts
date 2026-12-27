/**
 * What an object of the game needs to work in another map, besides its fields and its links.
 *
 * This file only holds types, because the window and the main program both use them.
 */

export interface CapturedResources {
  /** The objects that have cameras in the map, and how many cameras each one has. */
  readonly cameraTickets: readonly { readonly objectId: string; readonly count: number }[];
  /** The lines of the preload list of the map. */
  readonly preloadPaths: readonly string[];
  /** The texts, by the file that has them and their label there. */
  readonly texts: readonly MessageLabel[];
  /** The bananas that have a line in the lists of bananas of the game. `member` is the list. */
  readonly bananaRows: readonly { readonly member: string; readonly objectId: string }[];
}

export interface MessageLabel {
  readonly file: string;
  readonly label: string;
}

export const NO_RESOURCES: CapturedResources = { cameraTickets: [], preloadPaths: [], texts: [], bananaRows: [] };

/** An object that needs resources. */
export interface ResourceOwner {
  readonly id: string;
  /** Its actor. */
  readonly unitName: string;
  readonly modelName: string | null;
  readonly pieceGeometry: string | null;
}
