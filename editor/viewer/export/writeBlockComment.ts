/**
 * The comment that the patch has beside the piece of a Write block. The checks before the export read the name of the
 * block back from it, because the patch has the name nowhere else.
 */

import type { WriteBlockPiece } from "../bake/writeBlockPieces.ts";

/** Every comment of the patch starts with "MOD: ". */
const LABEL = /^MOD: (.*), a Write block/;

export function writeBlockComment({ label, writes, solids }: Pick<WriteBlockPiece, "label" | "writes" | "solids">): string {
  const cuts = solids.length - writes;
  const baked = writes === 1 ? "" : ` (${writes} baked together)`;
  return `${label}, a Write block${baked}${cuts === 0 ? "" : ` cut by ${cuts} block(s)`}`;
}

/** Undefined when it is the comment of something else, as in a package that another program made. */
export function labelInComment(comment: string | null): string | undefined {
  return LABEL.exec(comment ?? "")?.[1];
}
