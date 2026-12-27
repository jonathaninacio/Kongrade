/**
 * The package that the Export page shows, with the list of its files.
 */

import { PREVIEW_ENTRY_NAME } from "../../../core/bnzmap/previewPicture.ts";
import type { ModDetails } from "../api/modFileTypes.ts";

/** The patch is the first file of every package. */
export const PATCH_FILE = "patch.bnzon";

/** The mod of the session, ready to be a package. */
export interface ModDraft {
  readonly fileName: string;
  readonly patchText: string;
  readonly details: ModDetails;
  /** What the patch leaves out, one line for each kind. */
  readonly pending: readonly string[];
  /** Why the mod cannot be exported. Null when it can. */
  readonly blocker: string | null;
  /** The other files of the package, by their path in its "assets" folder. */
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

/** A file of the package, as the page lists it. */
export interface ExportFile {
  /** Its path in the package. */
  readonly name: string;
  readonly kind: "patch" | "picture" | "other";
  readonly bytes: Uint8Array;
}

/** The package that the page shows: the mod of the session, with the list of its files. */
export interface Shown extends ModDraft {
  readonly files: readonly ExportFile[];
}

/** `preview` is the picture of the mod, as a PNG file. */
export function shownOf(draft: ModDraft, preview: Uint8Array | null): Shown {
  const patch: ExportFile = { name: PATCH_FILE, kind: "patch", bytes: new TextEncoder().encode(draft.patchText) };
  const picture: ExportFile[] = preview === null ? [] : [{ name: PREVIEW_ENTRY_NAME, kind: "picture", bytes: preview }];
  const others = [...draft.assets].map(([path, bytes]): ExportFile => ({ name: `assets/${path}`, kind: "other", bytes }));
  return { ...draft, files: [patch, ...picture, ...others] };
}
