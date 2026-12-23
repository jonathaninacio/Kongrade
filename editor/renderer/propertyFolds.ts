/**
 * The Properties' titles as accordions: each `h3` that is a direct child of a Properties panel
 * (View's `#details`, Create's `#create-details`), with everything after it up to the next title, goes into a fold
 * (`div.fold`: the title, then `div.fold-body`). A click on the title (or Enter / Space) folds it shut or opens it; the
 * chevron, as the catalogue's, points right when shut, down when open.
 *
 * The panels are filled in many places, so the folds are made by watching each panel: whenever its children change,
 * the new titles are folded (the panel's code stays as it is). What ends a fold: another title, an `h2`, an empty
 * `h3` (a gap, no title), or an element marked `data-unfolded` (kept out of every fold, such as Bake block). An element
 * added after a fold goes into it, as it showed under its title.
 *
 * A title folded shut stays so (by its text) while the editor runs, on every element that has it; all open at first.
 * A title marked `data-fold-shut` shows shut each time it is drawn (the relief while it is off).
 */

const shutTitles = new Set<string>();

/** Opens or shuts a title from now on (by its text), as a click on it does. */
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

/** A title made a fold's head; its fold, still empty, put where it was. */
function makeFold(heading: HTMLElement): HTMLElement {
  const title = heading.textContent ?? "";
  const fold = document.createElement("div");
  fold.className = "fold";
  const body = document.createElement("div");
  body.className = "fold-body";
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
    // A control in the title (the relief's checkbox) does its own work.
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

/** Folds a panel's titles not yet folded, and puts what came after each into its fold. */
export function foldSections(panel: HTMLElement): void {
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

/** Keeps a panel's titles folded as its code fills it. */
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
