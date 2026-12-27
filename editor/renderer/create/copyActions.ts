/**
 * What can be done to the elements of a mod: delete, group, name, bake together.
 */

import { withBlocksApart } from "../../viewer/aiActions/bakeBlocks.ts";
import { type BakeProblem, bakeProblemText, groupProblem, joinProblem } from "../../viewer/bake/bakeProblems.ts";
import { withBakedTogether } from "../../viewer/bake/bakeTogether.ts";
import { isFixedPlacement } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { ELEMENT_NAME_MAX, elementName } from "../../viewer/document/elementNames.ts";
import { groupMembers, groupNames, withAddedToGroup, withGroup, withGroupRenamed, withoutGroup } from "../../viewer/document/groups.ts";
import { modAssetOf } from "../../viewer/document/modAssets.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { canUngroup, withPlacementUngrouped } from "../../viewer/document/placementAsset.ts";
import { withoutPlacements, withPlacementRenamed } from "../../viewer/document/removePlacements.ts";
import { materialOfSlot } from "../../viewer/materials/paletteSlots.ts";
import { isScriptBlock, SCRIPT_NAME_MAX } from "../../viewer/scripts/scriptBlock.ts";
import { askName, type NameAsk } from "../dialogs/askName.ts";
import { text } from "../strings.ts";
import { setModDocument } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";
import { changeMod } from "./changeMod.ts";
import { isTunnel } from "./modElements.ts";
import { modPiecePalette } from "./modPalettes.ts";
import { modState } from "./modState.ts";
import { selectCopies, selectCopy } from "./selectElement.ts";

/** Removes elements from the mod. What a sublayer always has stays: its tunnels, its boxes and its intro camera. */
export function deleteCopies(ids: readonly string[]): void {
  const fixed = new Set(modState.modDocument?.placements.filter(isFixedPlacement).map((placement) => placement.id));
  const copies = ids.filter((id) => !isTunnel(id) && !fixed.has(id));
  if (modState.modDocument === null || copies.length === 0) {
    return;
  }
  // The new list takes them out of the selection. The other elements stay selected.
  setModDocument(withoutPlacements(modState.modDocument, copies));
  statusText.textContent = text.placementDeleted(copies.length, modState.modDocument?.placements.length ?? 0);
}

/**
 * Cuts the copy of a group into one copy for each element. The elements do not move. The first one keeps the identity
 * of the copy.
 */
export function ungroupCopy(id: string): void {
  const placement = modState.modDocument?.placements.find((candidate) => candidate.id === id);
  const asset = placement === undefined || modState.modDocument === null ? undefined : modAssetOf(modState.modDocument, placement.assetKey);
  if (modState.modDocument === null || placement === undefined || asset === undefined || !canUngroup(asset, placement)) {
    return;
  }
  setModDocument(withPlacementUngrouped(modState.modDocument, id, asset));
  selectCopy(id);
  statusText.textContent = text.placementUngrouped(asset.parts.length + 1);
}

/** Puts copies in a new group, and selects it. When a copy is already in a group, its whole group comes too. */
export function groupCopies(ids: readonly string[]): void {
  const problem = modState.modDocument === null ? null : groupProblem(modState.modDocument, ids);
  if (problem !== null) {
    statusText.textContent = bakeProblemWords(problem);
    return;
  }
  const made = modState.modDocument === null ? null : withGroup(modState.modDocument, ids);
  if (made === null) {
    return;
  }
  setModDocument(made.document);
  const members = groupMembers(made.document, made.name);
  selectCopies(members);
  statusText.textContent = text.copiesGrouped(made.name, members.length);
}

/** Adds copies to a group that exists, then selects the whole group. */
export function addCopiesToGroup(ids: readonly string[], name: string): void {
  const mod = modState.modDocument;
  if (mod === null) {
    return;
  }
  const joining = ids.filter((id) => mod.placements.some((placement) => placement.id === id && placement.group !== name));
  if (joining.length === 0) {
    return;
  }
  const problem = joinProblem(mod, joining, name);
  if (problem !== null) {
    statusText.textContent = bakeProblemWords(problem);
    return;
  }
  setModDocument(withAddedToGroup(mod, joining, name));
  selectCopies(groupMembers(modState.modDocument ?? mod, name), false);
  statusText.textContent = text.addedToGroup(name, joining.length);
}

/**
 * The reason why blocks cannot be baked together, or put in a group. It names the materials as the palettes of the game
 * do, once they are read.
 */
export function bakeProblemWords(problem: BakeProblem): string {
  return bakeProblemText(problem, ({ slot, palette }) => {
    const shown = palette ?? modPiecePalette();
    return (modState.gamePalettes !== null && shown !== null ? materialOfSlot(modState.gamePalettes, shown, slot) : null) ?? slot;
  });
}

/** "Bake together" makes one piece of several Write blocks. They become a group, which is selected. */
export function bakeBlocksTogether(ids: readonly string[]): void {
  const made = modState.modDocument === null ? null : withBakedTogether(modState.modDocument, ids);
  if (made === null) {
    return;
  }
  setModDocument(made.document);
  selectCopies(groupMembers(made.document, made.name));
  statusText.textContent = text.bakeTogether.done(made.name, made.blocks);
}

/** "Bake apart" makes a piece of each block of the group again. */
export function bakeBlocksApart(group: string): void {
  if (modState.modDocument !== null) {
    const made = withBlocksApart(modState.modDocument, group);
    setModDocument(made.document);
    statusText.textContent = bakedApartText(made.document, made);
  }
}

/** Says that a group was baked apart, and what became of the scripts that used it as one piece. */
export function bakedApartText(
  document: ModDocument,
  { name, members, scripts }: { readonly name: string; readonly members: readonly string[]; readonly scripts: number },
): string {
  const done = text.bakeTogether.apartDone(name, members.length);
  const first = document.placements.find((placement) => placement.id === members[0])?.label ?? "";
  return scripts === 0 ? done : done + text.bakeTogether.apartScripts(scripts, first);
}

/** Asks for another name for a group. The name of another group is refused. */
export function askGroupName(group: string): void {
  const names = modState.modDocument === null ? [] : groupNames(modState.modDocument);
  const ask = {
    title: text.rename.group,
    placeholder: text.rename.groupName,
    maxLength: ELEMENT_NAME_MAX,
    taken: names.filter((name) => name !== group),
  };
  askNewName(group, ask, (mod, name) => withGroupRenamed(mod, group, name));
}

/** Asks for another name for an element. Two elements can have the same name. */
export function askElementName({ id, label, ...placement }: ModPlacement): void {
  const maxLength = isScriptBlock(placement) ? SCRIPT_NAME_MAX : ELEMENT_NAME_MAX;
  askNewName(
    label,
    { title: text.rename.element, placeholder: text.rename.elementName, maxLength, taken: [] },
    (mod, name) => withPlacementRenamed(mod, id, name),
  );
}

function askNewName(
  oldName: string,
  ask: Pick<NameAsk, "title" | "placeholder" | "maxLength" | "taken">,
  rename: (mod: ModDocument, name: string) => ModDocument,
): void {
  const { action, taken: takenHelp, done } = text.rename;
  askName({ ...ask, initial: oldName, action, takenHelp, clean: (typed) => elementName(typed, ask.maxLength) }, (name) => {
    if (name !== oldName) {
      changeMod((mod) => rename(mod, name));
      statusText.textContent = done(oldName, name);
    }
  });
}

/** Takes a group apart. Its copies stay where they are, and stay selected. */
export function ungroupCopies(name: string): void {
  if (modState.modDocument === null) {
    return;
  }
  setModDocument(withoutGroup(modState.modDocument, name));
  statusText.textContent = text.copiesUngrouped(name);
}
