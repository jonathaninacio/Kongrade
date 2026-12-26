/**
 * What the Export environment's window is shown of the package being prepared (editor/viewer/exportPackage.ts makes
 * it in the main process). Types only, without dependencies: the window's code reads them.
 */

import type { ModDetails } from "./sceneData.ts";

/** What the right side of the window shows a file as. */
export type ExportFileKind = "bnzon" | "vgeob" | "image" | "text" | "other";

/** A file of the package, for the list: its full name in the package, its size (bytes), its kind. */
export interface ExportFile {
  readonly name: string;
  readonly size: number;
  readonly kind: ExportFileKind;
}

/** The creation a remix was made from (core/bnzon/bnzonTypes.ts, `RemixCredit`, as the window reads it). */
export interface ExportRemix {
  readonly name: string;
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  readonly remix: ExportRemix | null;
}

/** What the window shows of the package. */
export interface ExportView {
  /** The name of the .bnzmap imported. */
  readonly fileName: string;
  readonly files: readonly ExportFile[];
  readonly patchText: string;
  readonly details: ModDetails;
  /** The map the patch changes, and its scenarios the mod is in (read only here). */
  readonly map: string;
  readonly scenarios: readonly number[];
  /** Its remix credit (a .bnzmap imported gets one; null: an original creation). */
  readonly remix: ExportRemix | null;
}
