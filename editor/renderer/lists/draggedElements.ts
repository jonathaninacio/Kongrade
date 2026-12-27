/**
 * The rows that are dragged to the title of a group, to put their elements in this group.
 */

/** The kind of data that a dragged row carries: the Ids of its elements. */
const DRAG_TYPE = "application/x-bnz-copies";

/** The elements that are being dragged now. */
let dragged: readonly string[] = [];

export function dragRow(row: HTMLElement, elementsOf: () => readonly string[]): void {
  row.draggable = true;
  row.addEventListener("dragstart", (event) => {
    dragged = elementsOf();
    event.dataTransfer?.setData(DRAG_TYPE, dragged.join(","));
    row.classList.add("dragged");
  });
  row.addEventListener("dragend", () => {
    dragged = [];
    row.classList.remove("dragged");
  });
}

/** The fold of a group takes the elements dropped on it. Its title is outlined while they are over it. */
export function takeDropped(fold: HTMLElement, title: HTMLElement, take: (ids: readonly string[]) => void): void {
  fold.addEventListener("dragover", (event) => {
    if (dragged.length > 0) {
      event.preventDefault();
      title.classList.add("drop-target");
    }
  });
  fold.addEventListener("dragleave", ({ relatedTarget }) => {
    if (!(relatedTarget instanceof Node) || !fold.contains(relatedTarget)) {
      title.classList.remove("drop-target");
    }
  });
  fold.addEventListener("drop", (event) => {
    title.classList.remove("drop-target");
    if (dragged.length > 0) {
      event.preventDefault();
      const ids = dragged;
      dragged = [];
      take(ids);
    }
  });
}
