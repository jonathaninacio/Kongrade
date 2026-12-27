/**
 * The materials of the window as small pictures, under the name of their type.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { edibleMark } from "./edibleMark.ts";
import { entryKey, type MaterialEntry, type MaterialType } from "./materialEntries.ts";
import type { MaterialSource } from "./materialSource.ts";
import { showPicture, THUMBNAIL_SIZE } from "./pictures.ts";

export interface GridActions {
  readonly select: (entry: MaterialEntry) => void;
  /** A double click chooses the material at once. */
  readonly choose: (entry: MaterialEntry) => void;
}

/** Fills the grid with these materials. A picture is only made once it is scrolled into view. */
export function fillGrid(grid: HTMLElement, source: MaterialSource, types: readonly MaterialType[], actions: GridActions): void {
  const drawWhenSeen = picturesWhenSeen(grid, source);
  grid.replaceChildren(
    ...types.flatMap(({ type, entries }) => {
      const cells = makeElement("div", "", "material-cells");
      cells.append(...entries.map((entry) => cellOf(entry, source, actions, drawWhenSeen)));
      return [makeElement("h4", type), cells];
    }),
  );
}

/** Shows which material is selected. */
export function markSelected(grid: HTMLElement, selected: MaterialEntry | null): void {
  const key = selected === null ? null : entryKey(selected);
  for (const cell of grid.querySelectorAll<HTMLElement>(".material-cell")) {
    cell.classList.toggle("selected", cell.dataset["key"] === key);
  }
}

type DrawWhenSeen = (holder: HTMLElement, material: string) => void;

function cellOf(entry: MaterialEntry, source: MaterialSource, { select, choose }: GridActions, drawWhenSeen: DrawWhenSeen): HTMLElement {
  const { material, slot } = entry;
  const cell = makeElement("button", "", "material-cell");
  cell.dataset["key"] = entryKey(entry);
  cell.title = slot === null ? material : `${material} · ${slot}`;
  const picture = makeElement("span", "", "material-thumbnail");
  drawWhenSeen(picture, material);
  cell.append(picture, makeElement("span", material, "material-name"), edibleMark(source, material));
  cell.addEventListener("click", () => select(entry));
  cell.addEventListener("dblclick", () => choose(entry));
  return cell;
}

function picturesWhenSeen(grid: HTMLElement, source: MaterialSource): DrawWhenSeen {
  const materials = new Map<Element, { readonly holder: HTMLElement; readonly material: string }>();
  const observer = new IntersectionObserver(
    (changes) => {
      for (const { isIntersecting, target } of changes) {
        const waiting = materials.get(target);
        if (isIntersecting && waiting !== undefined) {
          observer.unobserve(target);
          materials.delete(target);
          showPicture(source, waiting.holder, waiting.material, THUMBNAIL_SIZE);
        }
      }
    },
    { root: grid },
  );
  return (holder, material) => {
    materials.set(holder, { holder, material });
    observer.observe(holder);
  };
}
