/** Operations that the patcher makes by itself for a mod, such as its tunnels. */

import type { BnzonOperation } from "./bnzonTypes.ts";
import { parseBnzon } from "./parseBnzon.ts";
import type { BnzonPatch } from "./patchTypes.ts";
import type { WrittenOperation } from "./writtenOperations.ts";
import { patchText } from "./writtenPatch.ts";

/**
 * Writes the operations as the text of a patch, and reads this text. So they are checked exactly as those of a patch
 * are.
 */
export function checkedOperations(
  patch: BnzonPatch,
  place: { readonly map: string; readonly scenario: number },
  operations: readonly WrittenOperation[],
): readonly BnzonOperation[] {
  const text = patchText({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: patch.recompVersion,
    game: patch.game,
    gameVersion: patch.gameVersion,
    tool: patch.tool,
    name: patch.name,
    author: patch.author,
    idNamespace: patch.idNamespace,
    ...place,
    operations,
  });
  return parseBnzon(text).operations;
}
