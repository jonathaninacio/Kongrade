/**
 * The elements of the page that the window's code uses, found once by their id.
 */

import { icon, screwAndNutIcon, tagIcon, texturesIcon } from "../../../ui/icons.ts";
import { watchFolds } from "../propertyFolds.ts";
import { text } from "../strings.ts";
import { setEnvironment } from "./actions.ts";
import { setUpEnvironmentMenu } from "./environmentMenu.ts";
import { windowState } from "./windowState.ts";

export function element<T extends HTMLElement>(id: string, kind: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) {
    throw new Error(`The page has no ${kind.name} "${id}".`);
  }
  return found;
}

export const openModButton = element("open-mod", HTMLButtonElement);
export const saveModButton = element("save-mod", HTMLButtonElement);
const installModButton = element("install-mod", HTMLButtonElement);
export const newSessionButton = element("new-session", HTMLButtonElement);
export const openSessionButton = element("open-session", HTMLButtonElement);
export const saveSessionButton = element("save-session", HTMLButtonElement);
export const undoEditButton = element("undo-edit", HTMLButtonElement);
export const redoEditButton = element("redo-edit", HTMLButtonElement);
export const exportBnzmapButton = element("export-bnzmap", HTMLButtonElement);
export const chooseMapButton = element("choose-map", HTMLButtonElement);
export const mapPopover = element("map-popover", HTMLDivElement);
export const chooseScenarioButton = element("choose-scenario", HTMLButtonElement);
export const chooseSublayerButton = element("choose-sublayer", HTMLButtonElement);
export const sublayerPopover = element("sublayer-popover", HTMLDivElement);
export const viewLoadButton = element("view-load", HTMLButtonElement);
export const bakeButton = element("bake", HTMLButtonElement);
export const riskItButton = element("risk-it", HTMLButtonElement);
export const orbitButton = element("camera-orbit", HTMLButtonElement);
export const firstPersonButton = element("camera-first-person", HTMLButtonElement);
export const firstPersonKeys = element("first-person-keys", HTMLElement);
export const scenarioPopover = element("scenario-popover", HTMLDivElement);
export const settingsButton = element("settings-button", HTMLButtonElement);
export const settingsPageElement = element("settings-page", HTMLElement);
export const settingsTopics = element("settings-topics", HTMLElement);
export const settingsBody = element("settings-body", HTMLDivElement);

export const modesBar = element("modes", HTMLElement);
export const infoToggle = element("info-toggle", HTMLButtonElement);
export const labelsToggle = element("labels-toggle", HTMLButtonElement);
export const modToggle = element("mod-toggle", HTMLButtonElement);
export const sliceToggle = element("slice-toggle", HTMLButtonElement);
// "Render" shows the ground with the look of the game, as near as the editor can. Without it, the ground is in blocks
// of colour.
export const renderToggle = element("render-toggle", HTMLButtonElement);
/** Donkey Kong beside a 3D model of the user, in Voxelize. */
export const donkeyKongToggle = element("donkey-kong-toggle", HTMLButtonElement);
export const toolsBar = element("tools", HTMLElement);
export const catalogueElement = element("catalogue", HTMLElement);
export const contextMenu = element("context-menu", HTMLDivElement);
export const view = element("view", HTMLDivElement);
export const infoPanel = element("info", HTMLElement);
// The info window of Create. Each environment has its own menu, tool bar and info window.
const createInfoPanel = element("create-info", HTMLElement);
export const createItems = element("create-items", HTMLDivElement);
export const createSearch = element("create-search", HTMLInputElement);
const createListSort = element("create-list-sort", HTMLElement);
export const createSortName = element("create-sort-name", HTMLButtonElement);
export const createSortRegion = element("create-sort-region", HTMLButtonElement);
export const createListTab = element("create-tab-list", HTMLElement);
export const createPropertiesTab = element("create-tab-properties", HTMLElement);
export const createListTabButton = element("create-tab-list-button", HTMLButtonElement);
export const createPropertiesTabButton = element("create-tab-properties-button", HTMLButtonElement);
export const createDetails = element("create-details", HTMLDivElement);
export const createDialogueTab = element("create-tab-dialogue", HTMLElement);
export const createDialogueTabButton = element("create-tab-dialogue-button", HTMLButtonElement);
export const createDialogue = element("create-dialogue", HTMLDivElement);
export const searchInput = element("search", HTMLInputElement);
export const results = element("results", HTMLDivElement);
export const details = element("details", HTMLDivElement);
// The titles of these panels can be folded (editor/renderer/propertyFolds.ts).
watchFolds(details);
watchFolds(createDetails);
export const listTabButton = element("tab-list-button", HTMLButtonElement);
export const propertiesTabButton = element("tab-properties-button", HTMLButtonElement);
export const listTab = element("tab-list", HTMLElement);
export const propertiesTab = element("tab-properties", HTMLElement);
export const statusMode = element("status-mode", HTMLElement);
export const statusCursor = element("status-cursor", HTMLElement);
export const statusText = element("status-text", HTMLElement);
export const installPanel = element("install", HTMLDivElement);
export const installProblem = element("install-problem", HTMLElement);
export const installSettingsButton = element("install-settings", HTMLButtonElement);

document.title = text.title;

const textByKey = new Map(Object.entries(text));
for (const node of document.querySelectorAll<HTMLElement>("[data-text]")) {
  const value = textByKey.get(node.dataset["text"] ?? "");
  if (typeof value === "string") {
    node.textContent = value;
  }
}
searchInput.placeholder = text.search;
createSearch.placeholder = text.search;
createListSort.setAttribute("aria-label", text.listSort.label);
createSortName.textContent = text.listSort.name;
createSortRegion.textContent = text.listSort.region;
createListTabButton.textContent = text.listTab;
listTabButton.textContent = text.listTab;

for (const [button, name, title] of [
  [openModButton, "folder", text.open],
  [saveModButton, "save", text.save],
  [installModButton, "install", text.install],
  [newSessionButton, "newFile", text.newSessionHelp],
  [openSessionButton, "folder", text.openSession],
  [saveSessionButton, "save", text.saveSessionHelp],
  [undoEditButton, "undo", text.undoEdit],
  [redoEditButton, "redo", text.redoEdit],
  [settingsButton, "gear", text.settings],
] as const) {
  button.append(icon(name, 19));
  button.title = title;
}
infoToggle.append(icon("info", 19));
labelsToggle.append(tagIcon(19));
modToggle.append(screwAndNutIcon(19));
sliceToggle.append(icon("slice", 19));
renderToggle.append(texturesIcon(19));

// The environment menu.
export const showEnvironment = setUpEnvironmentMenu(
  element("environment-button", HTMLButtonElement),
  element("environment-popover", HTMLDivElement),
  "view",
  (chosen) => setEnvironment(chosen),
);
document.body.classList.add("env-view");

/** The info window of the environment in use. The one of the other environments is hidden. */
export function activeInfoPanel(): HTMLElement {
  return windowState.environment === "create" ? createInfoPanel : infoPanel;
}
