/**
 * What a mod says about itself: its name, its author and its other details. The export writes them at the top of the
 * patch.
 */

import { withoutUndefined } from "../../../core/objects.ts";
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
  /**
   * The identity of the mod, which never changes after the first export. Everything that the mod adds to the game gets
   * its Id from it. So the user can rename the mod: the player keeps the bananas that he has, and the patcher knows
   * that it is the same mod.
   */
  readonly idKey?: string | undefined;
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

/** The identity of a mod. A mod that was never exported gets it from its author and its name. */
export function modIdKey({ idKey, author, name }: Pick<ModInfo, "name" | "author" | "idKey">): string {
  return idKey ?? `${author.trim()}/${name.trim()}`;
}

/** The mod with an identity that does not change any more. Without its name or its author, the mod stays as it is. */
export function withFrozenIdKey(document: ModDocument): ModDocument {
  const { info } = document;
  return info === undefined || info.idKey !== undefined || !isModInfoValid(info) ? document : { ...document, info: { ...info, idKey: modIdKey(info) } };
}

/** The mod with new details. It keeps its identity. */
export function withModInfo(document: ModDocument, info: ModInfo): ModDocument {
  return {
    ...document,
    info: withoutUndefined({
      ...info,
      idKey: info.idKey ?? document.info?.idKey,
      version: filledOrNull(info.version),
      description: filledOrNull(info.description),
      contact: filledOrNull(info.contact),
      website: filledOrNull(info.website),
      releaseNotes: filledOrNull(info.releaseNotes),
    }),
  };
}

function filledOrNull(text: string | null): string | null {
  return text === null || text.trim() === "" ? null : text;
}

/** True when the mod has what an export needs: a name, an author and one layer or more. */
export function isModInfoValid({ name, author, layerCount }: ModInfo): boolean {
  return name.trim() !== "" && author.trim() !== "" && Number.isInteger(layerCount) && layerCount >= 1;
}
