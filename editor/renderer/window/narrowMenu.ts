/**
 * The menu in a narrow window: its texts go away first, then its icons get closer.
 */

import type { MenuIconSize } from "../../viewer/settings/appSettings.ts";
import { element, settingsButton } from "./pageElements.ts";
import { userSettings } from "./userSettings.ts";

/**
 * When the window is narrow, the menu gives up its room step by step, until its last button is inside the window:
 * - the modes keep only their picture;
 * - the icons get smaller;
 * - the long names are cut.
 * The size of icon that the user chose is given up last.
 */
const MENU_STEPS: Readonly<Record<MenuIconSize, readonly string[]>> = {
  auto: ["modes-as-icons", "small-icons", "cut-names"],
  small: ["modes-as-icons", "cut-names"],
  medium: ["modes-as-icons", "cut-names", "small-icons"],
  large: ["modes-as-icons", "cut-names", "small-icons"],
};
const menuBar = element("menu", HTMLElement);

export function fitMenu(): void {
  menuBar.classList.remove("modes-as-icons", "cut-names", "small-icons", "large-icons");
  if (userSettings.menuIcons === "small" || userSettings.menuIcons === "large") {
    menuBar.classList.add(`${userSettings.menuIcons}-icons`);
  }
  const end = menuBar.getBoundingClientRect().right - parseFloat(getComputedStyle(menuBar).paddingRight);
  for (const step of MENU_STEPS[userSettings.menuIcons]) {
    // Half a pixel. In a page that is zoomed, the places are not whole numbers.
    if (settingsButton.getBoundingClientRect().right <= end + 0.5) {
      return;
    }
    menuBar.classList.add(step);
  }
}

/** Runs once, when the window opens. */
export function setUpNarrowMenu(): void {
  // Measured again when the width of the window or the contents of the menu change.
  new ResizeObserver(fitMenu).observe(menuBar);
  new MutationObserver(fitMenu).observe(menuBar, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(fitMenu).observe(document.body, { attributes: true, attributeFilter: ["class"] });
}
