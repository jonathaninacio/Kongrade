/**
 * The list of the elements of the mod open in Create, by name or by region.
 */

import { elementsByRegion } from "../../viewer/blocks/region/elementsInside.ts";
import { REGION_COLORS, regionOf, regionsOf } from "../../viewer/blocks/region/regionBlock.ts";
import { groupMembers } from "../../viewer/document/groups.ts";
import type { ModDocument, ModPlacement, TunnelName } from "../../viewer/document/modDocument.ts";
import { inShownOrder } from "../../viewer/lists/elementOrder.ts";
import { selectionAfterGroup } from "../../viewer/screen/selection.ts";
import { addCopiesToGroup } from "../create/copyActions.ts";
import { focusCopy } from "../create/elementUnderMouse.ts";
import { assetOfPlacement, boxColorOf, copyObjectOf, isTunnel, tunnelOf } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { selectCopies, selectCopy } from "../create/selectElement.ts";
import { pieceMaterialNames } from "../scene/drawnElements.ts";
import { text } from "../strings.ts";
import { showDialogue } from "../texts/textsTab.ts";
import { openCopyMenu, showCopyDetails, showModItems } from "../window/actions.ts";
import { createItems, createSearch, createSortName, createSortRegion } from "../window/pageElements.ts";
import { remember } from "../window/remembered.ts";
import { windowState } from "../window/windowState.ts";
import { copyKind } from "./copyKind.ts";
import { fillElementList } from "./elementList.ts";
import type { ListEntry, RegionFolds } from "./listEntry.ts";

/** Fills the list again, and shows the selected element beside it. The list is empty while no mod is open. */
export function fillModItems(): void {
  const mod = modState.modDocument;
  if (mod === null) {
    modState.copySelection = [];
    createItems.replaceChildren();
  } else {
    modState.copySelection = modState.copySelection.filter((id) => isTunnel(id) || mod.placements.some((placement) => placement.id === id));
    fillElementList({
      container: createItems,
      rows: new Map(),
      entries: [...tunnelsOf(mod).map(tunnelEntry), ...inListOrder(mod, mod.placements).map((placement) => copyEntry(mod, placement))],
      search: createSearch.value,
      isSelected: (id) => modState.copySelection.includes(id),
      selectGroup: (name, add) => selectCopies(selectionAfterGroup(modState.copySelection, groupMembers(mod, name), add), false),
      byRegion: isSortedByRegion(mod) ? regionFoldsOf(mod) : undefined,
      addToGroup: addCopiesToGroup,
    });
  }
  modState.selectedCopy = modState.copySelection.at(-1) ?? null;
  showCopyDetails();
  showDialogue();
}

/** The elements in the order of the lists: first the pinned ones, then the others by name. */
export function inListOrder(mod: ModDocument, placements: readonly ModPlacement[]): ModPlacement[] {
  const sorted = inShownOrder(mod, assetOfPlacement, placements, (placement) => placement.group);
  return [...sorted.filter((placement) => placement.pinned), ...sorted.filter((placement) => !placement.pinned)];
}

// ---------- The entries ----------

/** Only a sublayer of its own has tunnels. */
function tunnelsOf(mod: ModDocument): readonly TunnelName[] {
  return mod.kind === "sublayer" ? ["arrival", "exit"] : [];
}

function tunnelEntry(name: TunnelName): ListEntry<string> {
  return {
    key: name,
    label: text.createInfo[name],
    kind: text.tunnelKind,
    terms: [],
    slots: [],
    added: false,
    hasModMark: false,
    pin: "tunnel",
    position: tunnelOf(name)?.position ?? [0, 0, 0],
    select: (add) => selectCopy(name, false, undefined, add),
    focus: () => focusCopy(name),
  };
}

function copyEntry(mod: ModDocument, placement: ModPlacement): ListEntry<string> {
  const { id, group } = placement;
  const object = copyObjectOf(placement);
  return {
    key: id,
    label: placement.label,
    kind: copyKind(placement, object),
    terms: object === null ? [] : [object.className, object.unitName, object.id],
    slots: materialsOf(placement, object?.pieceGeometry ?? null),
    color: boxColorOf(placement) ?? undefined,
    added: false,
    hasModMark: mod.kind === "gameLayer",
    pin: placement.pinned ? "pinned" : null,
    position: placement.position,
    select: (add) => selectCopy(id, false, undefined, add),
    focus: () => focusCopy(id),
    group: group === undefined || groupMembers(mod, group).length === 0 ? undefined : group,
    isBaked: placement.baked !== undefined,
    openMenu: (event, groupName) => {
      // The menu is for the selected elements. An element that is not one of them is selected first.
      if (!modState.copySelection.includes(id)) {
        selectCopy(id, false);
      }
      openCopyMenu(id, event, null, groupName ?? null);
    },
    // A selected element takes the other selected ones with it.
    dragged: () => (modState.copySelection.includes(id) ? modState.copySelection.filter((each) => !isTunnel(each)) : [id]),
  };
}

/** The materials of a copy. The ones that the user chose replace those of its piece. */
function materialsOf(placement: ModPlacement, pieceGeometry: string | null): string[] {
  const slots = pieceGeometry === null ? [] : (pieceMaterialNames.get(pieceGeometry) ?? []);
  return slots.map((slot) => placement.materials?.[slot] ?? slot);
}

// ---------- By name or by region ----------

/** Shows the two choices, and tells which one is used. "By region" needs a region in the mod. */
function isSortedByRegion(mod: ModDocument): boolean {
  const hasRegions = regionsOf(mod).length > 0;
  const isByRegion = windowState.listByRegion && hasRegions;
  createSortRegion.disabled = !hasRegions;
  createSortRegion.title = hasRegions ? text.listSort.regionHelp : text.listSort.noRegion;
  showChoice(createSortName, !isByRegion);
  showChoice(createSortRegion, isByRegion);
  return isByRegion;
}

function showChoice(button: HTMLButtonElement, isChosen: boolean): void {
  button.classList.toggle("selected", isChosen);
  button.setAttribute("aria-pressed", String(isChosen));
}

function regionFoldsOf(mod: ModDocument): RegionFolds<string> {
  const { regions: contents, outside } = elementsByRegion(mod);
  const regions = regionsOf(mod);
  return {
    regions: contents.map(({ id, inside }) => {
      const region = regions.find((candidate) => candidate.id === id);
      return { key: id, label: region?.label ?? id, color: REGION_COLORS[regionOf(region ?? {}).color], inside: new Set(inside) };
    }),
    outside: new Set(outside),
  };
}

function setListByRegion(isByRegion: boolean): void {
  windowState.listByRegion = isByRegion;
  remember("listSort", isByRegion ? "region" : "name");
  showModItems();
}

/** Runs once, when the window opens. */
export function setUpModList(): void {
  createSortName.addEventListener("click", () => setListByRegion(false));
  createSortRegion.addEventListener("click", () => setListByRegion(true));
}
