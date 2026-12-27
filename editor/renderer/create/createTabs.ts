/**
 * The tabs of Create's window: the list, the properties, the dialogue.
 */

import { showModItems } from "../window/actions.ts";
import {
  createDialogueTab,
  createDialogueTabButton,
  createListTab,
  createListTabButton,
  createPropertiesTab,
  createPropertiesTabButton,
  createSearch,
} from "../window/pageElements.ts";
import { type CreateInfoTab, modState } from "./modState.ts";

export function setCreateInfoTab(tab: CreateInfoTab): void {
  modState.createInfoTab = tab;
  for (const [name, section, button] of [
    ["list", createListTab, createListTabButton],
    ["properties", createPropertiesTab, createPropertiesTabButton],
    ["dialogue", createDialogueTab, createDialogueTabButton],
  ] as const) {
    section.hidden = tab !== name;
    button.classList.toggle("selected", tab === name);
    button.setAttribute("aria-selected", String(tab === name));
  }
}

/** Runs once, when the window opens. */
export function setUpCreateTabs(): void {
  createListTabButton.addEventListener("click", () => setCreateInfoTab("list"));
  createPropertiesTabButton.addEventListener("click", () => setCreateInfoTab("properties"));
  createDialogueTabButton.addEventListener("click", () => setCreateInfoTab("dialogue"));
  createSearch.addEventListener("input", () => showModItems());
  setCreateInfoTab("list");
}
