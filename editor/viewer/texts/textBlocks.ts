/**
 * Cuts a long text into blocks of lines. The window adds the blocks one by one, while the user scrolls down.
 */

/** How many lines a block has. The style sheet gives the same height to a block that is not drawn yet. */
export const LINES_PER_BLOCK = 50;

export function textBlocks(text: string, linesPerBlock = LINES_PER_BLOCK): string[] {
  const lines = text.split("\n");
  return Array.from(
    { length: Math.ceil(lines.length / linesPerBlock) },
    (_, index) => lines.slice(index * linesPerBlock, (index + 1) * linesPerBlock).join("\n"),
  );
}
