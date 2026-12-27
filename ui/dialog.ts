/**
 * A window in the middle of the screen. The rest of the page waits until it is closed.
 *
 * Its look and its rules are in docs/DESIGN.md, under "Dialogs".
 */

import { makeElement } from "./makeElement.ts";

export interface DialogLook {
  readonly title: string;
  readonly className: string;
  /** "alertdialog" for a question or a message that needs an answer first. */
  readonly role?: "dialog" | "alertdialog";
}

/** Makes the card of a window, with its title. */
export function dialogCard<Tag extends "div" | "form">(tag: Tag, { title, className, role = "dialog" }: DialogLook): HTMLElementTagNameMap[Tag] {
  const card = makeElement(tag, "", `card dialog ${className}`);
  const heading = makeElement("h2", title);
  heading.id = `${className}-title`;
  card.setAttribute("role", role);
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", heading.id);
  card.append(heading);
  return card;
}

/** The buttons of a window, in a row at its bottom right. */
export function dialogButtons(...buttons: readonly HTMLButtonElement[]): HTMLElement {
  const row = makeElement("div", "", "dialog-buttons");
  row.append(...buttons);
  return row;
}

export function dialogButton(words: string, className = ""): HTMLButtonElement {
  const button = makeElement("button", words, className);
  button.type = "button";
  return button;
}

/** Opens the window. Escape and a click beside it call `dismiss`. The function given back closes the window. */
export function openDialog(card: HTMLElement, dismiss: () => void): () => void {
  const backdrop = makeElement("div", "", "dialog-backdrop");
  const listening = new AbortController();
  backdrop.append(card);
  backdrop.addEventListener("pointerdown", (event) => {
    if (event.target === backdrop) {
      dismiss();
    }
  });
  // The window reads the keys first, so that Escape only closes the window.
  const readKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      dismiss();
    }
  };
  document.addEventListener("keydown", readKey, { capture: true, signal: listening.signal });
  document.body.append(backdrop);
  return () => {
    backdrop.remove();
    listening.abort();
  };
}
