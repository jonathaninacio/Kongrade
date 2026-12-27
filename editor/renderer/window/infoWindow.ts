/**
 * The window with the list of elements and the properties of the selected one: its tabs, shown or hidden.
 */

import { updateLabels } from "../labels/showLabels.ts";
import { updateViewCenter } from "../scene/scene3d.ts";
import { updateTitles } from "./buttonTitles.ts";
import { activeInfoPanel, infoToggle, listTab, listTabButton, propertiesTab, propertiesTabButton } from "./pageElements.ts";
import { remember } from "./remembered.ts";
import { windowState } from "./windowState.ts";

/**
 * The info window has two tabs: the list of the elements with its search, and the properties of the selected element.
 */
export type InfoTab = "list" | "properties";

export function setInfoTab(tab: InfoTab): void {
  listTab.hidden = tab !== "list";
  propertiesTab.hidden = tab !== "properties";
  listTabButton.classList.toggle("selected", tab === "list");
  propertiesTabButton.classList.toggle("selected", tab === "properties");
  listTabButton.setAttribute("aria-selected", String(tab === "list"));
  propertiesTabButton.setAttribute("aria-selected", String(tab === "properties"));
}

/** Shows or hides the info window of this environment. The choice made in View is kept for the next start. */
export function setInfoVisible(visible: boolean): void {
  activeInfoPanel().hidden = !visible;
  infoToggle.classList.toggle("pressed", visible);
  updateTitles();
  if (windowState.environment === "view") {
    remember("info", visible ? "shown" : "hidden");
  }
  updateViewCenter();
  updateLabels();
}

/** Runs once, when the window opens. */
export function setUpInfoWindow(): void {
  listTabButton.addEventListener("click", () => setInfoTab("list"));
  propertiesTabButton.addEventListener("click", () => setInfoTab("properties"));
  infoToggle.addEventListener("click", () => setInfoVisible(activeInfoPanel().hidden !== false));
}
