/**
 * The menu of the right button. It opens at the mouse, and closes after a choice, a click elsewhere or Escape.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { contextMenu } from "../window/pageElements.ts";

export interface MenuLine {
  readonly label: string;
  readonly icon?: IconName;
  /** What the line does. When the line cannot be chosen, why it cannot. */
  readonly help?: string | Promise<string> | undefined;
  readonly isDisabled?: boolean;
  /** True for the line that is already the current choice. */
  readonly isCurrent?: boolean;
  /** What a click on the line does, or the lines of the list that it opens beside it. */
  readonly choose: (() => void) | readonly MenuLine[];
}

/** A line, or a separator across the menu. */
export type MenuItem = MenuLine | "separator";

/** The space kept between a menu and the sides of the window, in pixels. */
const WINDOW_MARGIN = 4;
/** How far a list opens from the line that it belongs to, in pixels. */
const LIST_GAP = 2;
/** How far above its line a list opens, so that its first line is beside it. */
const LIST_RISE = 4;

/** The list that a line opens beside it. */
const sideMenu = makeElement("div", "", "popover context-menu");

export function closeMenu(): void {
  contextMenu.hidden = true;
  sideMenu.hidden = true;
}

/** Opens the menu at the mouse. Without any line, no menu opens. */
export function openMenu(items: readonly MenuItem[], { clientX, clientY }: Pick<MouseEvent, "clientX" | "clientY">): void {
  closeMenu();
  if (items.length > 0) {
    contextMenu.replaceChildren(...items.map((item) => (item === "separator" ? makeElement("span", "", "menu-separator") : menuLine(item))));
    placeMenu(contextMenu, clientX, clientY);
  }
}

/** Shows a menu at a point, and keeps it inside the window. */
function placeMenu(menu: HTMLElement, x: number, y: number): void {
  const inside = (place: number, size: number, space: number): number => Math.max(WINDOW_MARGIN, Math.min(place, space - size - WINDOW_MARGIN));
  menu.hidden = false;
  menu.style.left = `${inside(x, menu.offsetWidth, window.innerWidth)}px`;
  menu.style.top = `${inside(y, menu.offsetHeight, window.innerHeight)}px`;
}

function menuLine(item: MenuLine): HTMLElement {
  const line = makeElement("button", "", "menu-item");
  line.setAttribute("role", "menuitem");
  line.disabled = item.isDisabled === true;
  void Promise.resolve(item.help ?? "").then((help) => {
    line.title = help;
  });
  line.classList.toggle("pressed", item.isCurrent === true);
  line.append(...(item.icon === undefined ? [] : [icon(item.icon, 15)]), makeElement("span", item.label, "menu-item-label"));
  const { choose } = item;
  if (typeof choose !== "function") {
    openListFrom(line, choose);
    return line;
  }
  line.addEventListener("click", () => {
    closeMenu();
    choose();
  });
  // The mouse on another line of the menu closes the list.
  line.addEventListener("pointerenter", () => {
    if (line.parentElement === contextMenu) {
      closeList();
    }
  });
  return line;
}

function closeList(): void {
  sideMenu.hidden = true;
  contextMenu.querySelector("[aria-haspopup]")?.classList.remove("pressed");
}

/** The line opens a list when the mouse goes over it, and when it is clicked. */
function openListFrom(line: HTMLElement, items: readonly MenuLine[]): void {
  const arrow = icon("chevronRight", 14);
  arrow.classList.add("menu-item-arrow");
  line.setAttribute("aria-haspopup", "menu");
  line.append(arrow);
  const open = (): void => {
    line.classList.add("pressed");
    sideMenu.replaceChildren(...items.map(menuLine));
    const { right, top } = line.getBoundingClientRect();
    placeMenu(sideMenu, right + LIST_GAP, top - LIST_RISE);
    // Without enough room on the right, the list opens on the left of the menu.
    if (sideMenu.getBoundingClientRect().left < right) {
      placeMenu(sideMenu, contextMenu.getBoundingClientRect().left - sideMenu.offsetWidth - LIST_GAP, top - LIST_RISE);
    }
  };
  line.addEventListener("pointerenter", open);
  line.addEventListener("click", open);
}

/** Runs once, when the window opens. */
export function setUpContextMenu(): void {
  sideMenu.setAttribute("role", "menu");
  sideMenu.hidden = true;
  document.body.append(sideMenu);
  document.addEventListener("pointerdown", ({ target }) => {
    if (target instanceof Node && !contextMenu.contains(target) && !sideMenu.contains(target)) {
      closeMenu();
    }
  });
}
