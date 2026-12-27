/**
 * Shows a long text without freezing the page. The patch of a large map has more than 100,000 lines.
 * The text is cut into blocks of 50 lines, and the browser draws only the ones on the screen. The whole text is in the
 * page, so it can be selected and copied.
 */

import { makeElement } from "../../ui/makeElement.ts";
import { textBlocks } from "../viewer/texts/textBlocks.ts";

/** Shows a text in `host`. When it already shows one, only the parts that are different are written again. */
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
      const made = makeElement("div", block, "long-text-block");
      added.append(made);
    } else if (old.textContent !== block) {
      old.textContent = block;
    }
  });
  host.append(added);
}
