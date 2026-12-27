/**
 * The picture of the open mod. The Export page changes it, the session file keeps it, and the .bnzmap has it.
 */

interface ModPreview {
  /** A PNG file. Null when the mod has no picture. */
  png: Uint8Array | null;
}

export const modPreview: ModPreview = { png: null };
