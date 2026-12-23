/**
 * A long text shown in pieces: a large map's patch.bnzon has more than 100 000 lines, and one
 * block of text that long froze Export, when it opened and at each letter typed in the details. The text is cut in blocks
 * of 50 lines; the browser lays out and draws only those on screen, as the page is scrolled (style.css
 * `.long-text-block`). The whole text stays in the page: it can be selected, copied, and scrolled through to its end.
 */

import { textBlocks } from "../viewer/textBlocks.ts";

/** Shows a text in `host`, or changes the one it shows: only the blocks that are not the same are written again. */
export function showLongText(host: HTMLElement, text: string): void {
  const blocks = textBlocks(text);
  const shown = host.children;
  while (shown.length > blocks.length) {
    host.lastElementChild?.remove();
  }
  const added = document.createDocumentFragment();
  blocks.forEach((block, index) => {
    const old = shown[index];
    if (old === undefined) {
      const made = document.createElement("div");
      made.className = "long-text-block";
      made.textContent = block;
      added.append(made);
    } else if (old.textContent !== block) {
      old.textContent = block;
    }
  });
  host.append(added);
}
