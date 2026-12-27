/**
 * The tool in the user's hand, and the card of the catalogue that the next click places.
 */

import { cardName } from "../../viewer/catalogue/placeCard.ts";
import type { Placeable } from "../catalogue/builtInCards.ts";
import { cataloguePanel } from "../catalogue/catalogueCards.ts";
import { modState } from "../create/modState.ts";
import { mapState } from "../map/mapState.ts";
import { modeOfObject } from "../scene/drawnElements.ts";
import type { SliceHandle } from "../slice/sliceHandles.ts";
import { text } from "../strings.ts";
import { updateTools } from "./actions.ts";
import { statusText } from "./pageElements.ts";
import { type Tool, windowState } from "./windowState.ts";

export const TOOL_HANDLES: Readonly<Record<Exclude<Tool, "select">, SliceHandle>> = { move: "translate", rotate: "rotate", scale: "scale" };
export const toolButtons = new Map<Tool, HTMLButtonElement>();
export const solidToolButtons = new Map<string, HTMLButtonElement>();

/** Whether the selected element can be moved. No element of the mode "action" can. */
export function canMoveSelected(): boolean {
  // The game does not read the sources of a ground that it computed before. A move would change nothing, so they can
  // only be looked at.
  const mode = mapState.selected === null ? undefined : modeOfObject.get(mapState.selected);
  return mapState.selected !== null && mode !== "action" && mode !== "source";
}

export function setTool(tool: Tool): void {
  windowState.currentTool = tool;
  // When the user chooses a tool, the block or the asset that was about to be placed goes away. W, E and D choose a
  // tool too.
  if (modState.armedAsset !== null) {
    armAsset(null);
    return;
  }
  updateTools();
}

function createStatus(): string {
  return modState.modDocument === null ? text.createEmptyHelp : text.createHelp;
}

export function armAsset(asset: Placeable | null): void {
  modState.armedAsset = asset;
  for (const [key, button] of solidToolButtons) {
    button.classList.toggle("pressed", key === asset?.key);
  }
  cataloguePanel.setPicking(
    windowState.environment === "create" ? (picked) => armAsset(picked.key === modState.armedAsset?.key ? null : picked) : null,
    asset?.key ?? null,
  );
  statusText.textContent = windowState.environment !== "create" ? "" : asset === null ? createStatus() : text.placeHelp(cardName(asset));
  // While something is about to be placed, no tool looks chosen.
  updateTools();
}
