/**
 * The buttons of the toolbar, and which of them can be used now.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { SOLID_TOOL_ASSETS } from "../catalogue/builtInCards.ts";
import { removeAsset } from "../catalogue/captureObject.ts";
import { catalogueButton, cataloguePanel, keepCatalogue } from "../catalogue/catalogueCards.ts";
import { readGameNpcs } from "../catalogue/gameCharacters.ts";
import { modState } from "../create/modState.ts";
import { placeCopy } from "../creator/placeCopy.ts";
import { copyHandles } from "../handles/copyHandles.ts";
import { updateCopyTools } from "../handles/copyTools.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { mapState } from "../map/mapState.ts";
import { isolateButton } from "../scene/isolatedElements.ts";
import { elementHandles, handleStandIn } from "../scene/moveHandles.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { updateViewCenter } from "../scene/scene3d.ts";
import { slice } from "../slice/slicePlane.ts";
import { text } from "../strings.ts";
import { armAsset, canMoveSelected, setTool, solidToolButtons, TOOL_HANDLES, toolButtons } from "./chosenTool.ts";
import { toolsBar } from "./pageElements.ts";
import { setBoxesShown } from "./renderOptions.ts";
import { windowState } from "./windowState.ts";

// The button that isolates an element is not a tool, so a line separates it from them (see `setIsolated`).
const toolSeparator = makeElement("span", "", "tool-separator");
// The tools Write, Erase and Dig of Create. A click on one takes its block. Each click in the view then places one,
// until the user presses Escape or clicks the tool again.
const solidToolSeparator = makeElement("span", "", "tool-separator");
solidToolSeparator.dataset["env"] = "create";

// The "+" opens the catalogue. Another line separates it from the buttons above (see `captureObjects`).
const catalogueSeparator = makeElement("span", "", "tool-separator");

/**
 * The button of the catalogue is an open book. In Create it also has a "+", because the user can add copies there. The
 * assets can be removed, or put in another category, in View too.
 */
export function showCatalogueButton(): void {
  const adds = windowState.environment === "create";
  catalogueButton.replaceChildren(icon(adds ? "catalogueAdd" : "catalogue", 17));
  catalogueButton.title = adds ? text.tools.catalogueAdd : text.tools.catalogue;
}

/**
 * Shows the tools and the handles. The handles are on the slice while it is selected. Else they are on the selected
 * element, except in the action mode or with the select tool.
 */
export function refreshTools(): void {
  if (windowState.environment === "create") {
    updateCopyTools();
    return;
  }
  copyHandles.detach();
  const onSlice = slice.isSelected;
  const usable = onSlice || canMoveSelected();
  for (const [name, button] of toolButtons) {
    button.classList.toggle("pressed", name === windowState.currentTool && modState.armedAsset === null);
    button.disabled = name !== "select" && !usable;
    button.title = onSlice ? text.sliceTools[name] : text.tools[name];
  }
  slice.setHandle(windowState.currentTool === "select" ? null : TOOL_HANDLES[windowState.currentTool]);
  if (onSlice || windowState.currentTool === "select" || !canMoveSelected() || mapState.selected === null) {
    elementHandles.detach();
    return;
  }
  placeCopy(handleStandIn, mapState.selected);
  // An element moves along the axes of the world. It turns and stretches along its own axes.
  elementHandles.setSpace(windowState.currentTool === "move" ? "world" : "local");
  elementHandles.setMode(TOOL_HANDLES[windowState.currentTool]);
  elementHandles.attach(handleStandIn);
}

/** Runs once, when the window opens. */
export function setUpToolbar(): void {
  for (const tool of ["select", "move", "rotate", "scale"] as const) {
    const button = makeElement("button", "", "icon-button");
    button.id = `tool-${tool}`;
    // View has only the select tool. The other ones belong to Create.
    if (tool !== "select") {
      button.dataset["env"] = "create";
    }
    button.append(icon(tool, 17));
    button.addEventListener("click", () => setTool(tool));
    toolsBar.append(button);
    toolButtons.set(tool, button);
  }
  isolateButton.className = "icon-button toggle";
  isolateButton.id = "tool-isolate";
  isolateButton.append(icon("isolate", 17));
  toolsBar.append(solidToolSeparator);
  for (const asset of SOLID_TOOL_ASSETS) {
    const button = makeElement("button", "", "icon-button solid-tool");
    button.id = `tool-solid-${asset.key.slice(asset.key.lastIndexOf("/") + 1)}`;
    button.dataset["env"] = "create";
    button.textContent = asset.name.charAt(0);
    button.title = text.tools.solid(asset.name, asset.detail);
    button.addEventListener("click", () => armAsset(modState.armedAsset?.key === asset.key ? null : asset));
    toolsBar.append(button);
    solidToolButtons.set(asset.key, button);
  }

  // The tool bar of View does not have these buttons.
  toolsBar.append(toolSeparator, isolateButton);

  // It is not a toggle, because a toggle that is off is crossed out. A "+" crossed out would look forbidden.
  catalogueButton.className = "icon-button";
  catalogueButton.id = "tool-catalogue";
  toolsBar.append(catalogueSeparator, catalogueButton);
  cataloguePanel.listen({
    toggled: () => {
      // The view is centred on the room left beside the panel.
      updateViewCenter();
      updateLabels();
      requestRender();
    },
    remove: (key) => void removeAsset(key),
    change: (changed) => void keepCatalogue(changed),
    openCharacters: () => void readGameNpcs(),
  });
  setBoxesShown(windowState.boxesShown);
  showCatalogueButton();
}
