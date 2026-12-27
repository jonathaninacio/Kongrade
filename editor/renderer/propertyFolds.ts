/**
 * Each title of the Properties opens and closes what is under it. A click on the title does it, or the keys Enter and
 * Space.
 * A fold has a title and all that follows it, up to the next title. An `h2`, an empty `h3` or an element with
 * `data-unfolded` also ends a fold.
 * Many files fill the panels. So this file watches the panels, and makes the folds each time their contents change.
 * A title that the user closed stays closed on every element, as long as the editor runs.
 */

import { makeElement } from "../../ui/makeElement.ts";

const shutTitles = new Set<string>();

/** Unfolds or folds the title that has this text. It stays so until the user clicks on it. */
export function setFoldShut(title: string, shut: boolean): void {
  if (shut) {
    shutTitles.add(title);
  } else {
    shutTitles.delete(title);
  }
}

function showFold(fold: HTMLElement, heading: HTMLElement, body: HTMLElement, shut: boolean): void {
  fold.classList.toggle("shut", shut);
  heading.setAttribute("aria-expanded", String(!shut));
  body.hidden = shut;
}

/** Makes a fold with this title. The fold takes the place of the title, and is still empty. */
function makeFold(heading: HTMLElement): HTMLElement {
  const title = heading.textContent ?? "";
  const fold = makeElement("div", "", "fold");
  const body = makeElement("div", "", "fold-body");
  heading.before(fold);
  fold.append(heading, body);
  heading.classList.add("fold-title");
  heading.tabIndex = 0;
  heading.setAttribute("role", "button");
  showFold(fold, heading, body, heading.dataset["foldShut"] === "true" || shutTitles.has(title));
  const toggle = (): void => {
    const shut = !fold.classList.contains("shut");
    setFoldShut(title, shut);
    showFold(fold, heading, body, shut);
  };
  heading.addEventListener("click", (event) => {
    // A control in the title, such as the checkbox of the relief, does its own work and does not fold the title.
    if (event.target instanceof HTMLElement && event.target.closest("input, button, select, label") !== null) {
      return;
    }
    toggle();
  });
  heading.addEventListener("keydown", (event) => {
    if (event.target === heading && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      toggle();
    }
  });
  return body;
}

/** Makes the titles of a panel foldable. What comes after a title goes in its fold. */
function foldSections(panel: HTMLElement): void {
  let body: HTMLElement | null = null;
  for (const child of Array.from(panel.children)) {
    if (!(child instanceof HTMLElement)) {
      continue;
    }
    if (child.classList.contains("fold")) {
      body = child.querySelector<HTMLElement>(":scope > .fold-body");
    } else if (child.tagName === "H3" && (child.textContent ?? "").trim() !== "") {
      body = makeFold(child);
    } else if (child.tagName === "H2" || child.tagName === "H3" || child.dataset["unfolded"] !== undefined) {
      body = null;
    } else if (body !== null) {
      body.append(child);
    }
  }
}

/** Makes the titles of a panel foldable each time that its content changes. */
export function watchFolds(panel: HTMLElement): void {
  let queued = false;
  new MutationObserver(() => {
    if (!queued) {
      queued = true;
      queueMicrotask(() => {
        queued = false;
        foldSections(panel);
      });
    }
  }).observe(panel, { childList: true });
  foldSections(panel);
}
