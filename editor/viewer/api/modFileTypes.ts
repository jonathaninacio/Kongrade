/**
 * What the window knows of the files of the user: their mods and their sessions.
 */

import type { EditorSession } from "../document/editorSession.ts";

/** What the author writes about a mod. Null: the author wrote nothing there. */
export interface ModDetails {
  readonly name: string;
  /** How many sublayers the mod makes. */
  readonly layerCount: number;
  /** The names of the sublayers. An empty text is a sublayer without a name. */
  readonly sublayerNames: readonly string[];
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  /** What is new in this version. Kongrade Patcher shows it when the user updates the mod. */
  readonly releaseNotes: string | null;
}

/** A mod that the user chose in the dialog. */
export interface PatchSummary extends ModDetails {
  readonly path: string;
  /** The map that the mod changes. */
  readonly map: string;
  /** The scenario to open. */
  readonly scenario: number;
  /** True: the mod changes what the game itself has in the map. The window warns the user before it opens the mod. */
  readonly risky: boolean;
}

export interface SessionFile {
  /** The name of the file, without its folder. */
  readonly name: string;
  readonly session: EditorSession;
}
