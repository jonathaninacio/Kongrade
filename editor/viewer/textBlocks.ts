/** A long text cut in blocks of lines, for the page to draw only those on screen (editor/renderer/longText.ts). */

/** How many lines a block holds (style.css gives a block not drawn yet the height of as many lines). */
export const LINES_PER_BLOCK = 50;

/** The text cut in blocks of `lines` lines; joined with a line break, they give the text back. */
export function textBlocks(text: string, lines = LINES_PER_BLOCK): string[] {
  const blocks: string[] = [];
  let start = 0;
  let count = 0;
  for (let end = text.indexOf("\n"); end !== -1; end = text.indexOf("\n", end + 1)) {
    count++;
    if (count === lines) {
      blocks.push(text.slice(start, end));
      start = end + 1;
      count = 0;
    }
  }
  blocks.push(text.slice(start));
  return blocks;
}
