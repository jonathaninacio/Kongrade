/**
 * Shows a long text without freezing the page. The patch of a large map has more than 100,000 lines.
 * The page first has the first 50 lines. The next ones come 50 by 50, while the user scrolls down.
 */

import { makeElement } from "../../ui/makeElement.ts";
import { textBlocks } from "../viewer/texts/textBlocks.ts";

/** The next lines come when the end of the text is this near to the screen, so that the user does not see them come. */
const NEAR = "600px";

export class LongText {
  readonly element: HTMLElement;
  readonly #lines = makeElement("div");
  /** It is under the last line of the page. */
  readonly #end = makeElement("div");
  readonly #endSeen = new IntersectionObserver((seen) => this.#drawNext(seen.some(({ isIntersecting }) => isIntersecting)), { scrollMargin: NEAR });
  #blocks: readonly string[] = [];

  constructor(className: string) {
    this.element = makeElement("div", "", className);
    this.element.append(this.#lines, this.#end);
  }

  /** Shows a text. When there is one already, the user stays at the same place, and only what is different is written. */
  show(text: string): void {
    this.#blocks = textBlocks(text);
    const drawn = this.#lines.children;
    while (drawn.length > this.#blocks.length) {
      this.#lines.lastElementChild?.remove();
    }
    [...drawn].forEach((element, index) => {
      const block = this.#blocks[index] ?? "";
      if (element.textContent !== block) {
        element.textContent = block;
      }
    });
    this.#lookForEnd();
  }

  #drawNext(isNear: boolean): void {
    const next = this.#blocks[this.#lines.childElementCount];
    if (isNear && next !== undefined) {
      this.#lines.append(makeElement("div", next, "long-text-block"));
      this.#lookForEnd();
    }
  }

  /** The browser only tells when the end comes near. So it is asked again after each change, because the end can still be near. */
  #lookForEnd(): void {
    this.#endSeen.unobserve(this.#end);
    this.#endSeen.observe(this.#end);
  }
}
