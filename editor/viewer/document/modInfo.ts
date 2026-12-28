/**
 * What a mod says about itself: its name, its author and its other details. The export writes them at the top of the
 * patch.
 */

import type { ModDocument } from "./modDocument.ts";

export type ModInfo = {
  readonly name: string;
  readonly layerCount: number;
  /** The name of each layer. A layer without a name has an empty text. */
  readonly sublayerNames: readonly string[];
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  /** What changes in this version. The patcher shows it when it updates the mod. */
  readonly releaseNotes: string | null;
};

export const EMPTY_MOD_INFO: ModInfo = {
  name: "",
  layerCount: 1,
  sublayerNames: [],
  author: "",
  version: null,
  description: null,
  contact: null,
  website: null,
  releaseNotes: null,
};

/** The mod with new details. */
export function withModInfo(document: ModDocument, info: ModInfo): ModDocument {
  return {
    ...document,
    info: {
      ...info,
      version: filledOrNull(info.version),
      description: filledOrNull(info.description),
      contact: filledOrNull(info.contact),
      website: filledOrNull(info.website),
      releaseNotes: filledOrNull(info.releaseNotes),
    },
  };
}

function filledOrNull(text: string | null): string | null {
  return text === null || text.trim() === "" ? null : text;
}

/** True when the mod has what an export needs: a name, an author and one layer or more. */
export function isModInfoValid({ name, author, layerCount }: ModInfo): boolean {
  return name.trim() !== "" && author.trim() !== "" && Number.isInteger(layerCount) && layerCount >= 1;
}
