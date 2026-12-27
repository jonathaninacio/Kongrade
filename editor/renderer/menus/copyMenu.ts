/**
 * The menu of the elements selected in Create: name them, bake them, group them, copy them, delete them.
 */

import { bakedMembers } from "../../viewer/bake/bakedGroups.ts";
import { bakeProblem, type BakeProblem, bakeSelection, groupProblem, joinProblem } from "../../viewer/bake/bakeProblems.ts";
import { isFixedPlacement } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { isVoxelSolid, voxelSolidOf } from "../../viewer/blocks/voxelSolid.ts";
import { buildOfGroup } from "../../viewer/catalogue/builds/buildOfGroup.ts";
import { clickedCopies, groupMembers, groupNames, groupOfSelection } from "../../viewer/document/groups.ts";
import { modAssetOf } from "../../viewer/document/modAssets.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { canUngroup } from "../../viewer/document/placementAsset.ts";
import { addGroupToCatalogue } from "../create/builds.ts";
import { copyCopies, pasteCopies } from "../create/clipboard.ts";
import {
  addCopiesToGroup,
  askElementName,
  askGroupName,
  bakeBlocksApart,
  bakeBlocksTogether,
  bakeProblemWords,
  deleteCopies,
  groupCopies,
  ungroupCopies,
  ungroupCopy,
} from "../create/copyActions.ts";
import { copyAt } from "../create/elementUnderMouse.ts";
import { isTunnel } from "../create/modElements.ts";
import { readGamePalettes } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { selectCopies } from "../create/selectElement.ts";
import { firstPerson } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { openCopyMenu } from "../window/actions.ts";
import { windowState } from "../window/windowState.ts";
import { closeMenu, type MenuItem, openMenu } from "./contextMenu.ts";

/** The menu of a right click in the view. Beside the elements, it can only paste. */
export function openModMenu(event: MouseEvent): void {
  closeMenu();
  if (firstPerson.isActive || windowState.pressedOnHandle || modState.modDocument === null) {
    return;
  }
  const clicked = copyAt(event);
  if (clicked === null) {
    openMenu(pasteLines(event), event);
  } else if (!isTunnel(clicked.id)) {
    openCopyMenu(clicked.id, event, event);
  }
}

/** What the menu is about. */
interface MenuSubject {
  readonly mod: ModDocument;
  /** The element that was clicked. */
  readonly clicked: ModPlacement;
  /** The Ids of the selected elements, without the tunnels. */
  readonly selected: readonly string[];
  /** The group that the selected elements make all together, or null. */
  readonly wholeGroup: string | null;
}

/**
 * Opens the menu of an element, clicked in the view, on its label or in the list.
 *
 * `pasteAt` is where "Paste" puts its elements. Null, for a click in the list, puts them beside the copied ones.
 * `groupTitle` is the name of the group when its title was clicked in the list.
 */
export function openMenuOfCopy(
  id: string,
  at: { readonly clientX: number; readonly clientY: number },
  pasteAt: MouseEvent | null,
  groupTitle: string | null = null,
): void {
  closeMenu();
  const mod = modState.modDocument;
  const clicked = mod?.placements.find((placement) => placement.id === id);
  if (mod === null || clicked === undefined) {
    return;
  }
  if (!modState.copySelection.includes(id)) {
    selectCopies(clickedCopies(mod, id));
  }
  const selected = modState.copySelection.filter((each) => !isTunnel(each));
  const subject: MenuSubject = { mod, clicked, selected, wholeGroup: groupOfSelection(mod, selected) };
  openMenu(
    [
      ...renameLine(subject, pasteAt === null ? groupTitle : subject.wholeGroup),
      ...bakeLine(subject),
      ...groupLine(subject),
      ...joinLine(subject),
      ...ungroupLines(subject),
      ...keepLine(subject),
      { label: text.copyCopies, icon: "copy", choose: () => copyCopies(selected) },
      ...pasteLines(pasteAt),
      { label: text.deleteCopy, icon: "close", choose: () => deleteCopies(selected) },
    ],
    at,
  );
}

/**
 * Names the group when `group` is given, else the element clicked. The parts that a sublayer always has keep their
 * names.
 */
function renameLine({ clicked }: MenuSubject, group: string | null): MenuItem[] {
  if (group === null && isFixedPlacement(clicked)) {
    return [];
  }
  return [{ label: text.rename.menu, icon: "rename", choose: () => (group === null ? askElementName(clicked) : askGroupName(group)) }];
}

/** "Bake together" is for two Write blocks or more. Blocks already baked together can be taken apart. */
function bakeLine({ mod, selected, wholeGroup }: MenuSubject): MenuItem[] {
  const words = text.bakeTogether;
  if (wholeGroup !== null && bakedMembers(mod.placements, wholeGroup).length > 0) {
    return [{ label: words.apart, icon: "bakeApart", help: words.apartHelp, choose: () => bakeBlocksApart(wholeGroup) }];
  }
  const blocks = mod.placements.filter((placement) => selected.includes(placement.id) && isVoxelSolid(placement) && voxelSolidOf(placement).effect === "write");
  if (blocks.length < 2) {
    return [];
  }
  const problem = bakeProblem(mod, selected);
  return [
    {
      label: problem === null ? words.menuCount(bakeSelection(mod, selected).length) : words.menu,
      icon: "bakeTogether",
      isDisabled: problem !== null,
      help: problem === null ? words.help : problemInWords(problem),
      choose: () => bakeBlocksTogether(selected),
    },
  ];
}

/** The words name materials of the game, so the names of the materials are read first. */
async function problemInWords(problem: BakeProblem): Promise<string> {
  await readGamePalettes().catch(() => undefined);
  return bakeProblemWords(problem);
}

function groupLine({ mod, selected, wholeGroup }: MenuSubject): MenuItem[] {
  if (selected.length < 2 || wholeGroup !== null) {
    return [];
  }
  const problem = groupProblem(mod, selected);
  const help = problem === null ? undefined : bakeProblemWords(problem);
  return [{ label: text.groupCopies(selected.length), icon: "group", isDisabled: problem !== null, help, choose: () => groupCopies(selected) }];
}

/** The groups that some of the selected elements are not in yet. */
function joinLine({ mod, selected }: MenuSubject): MenuItem[] {
  const elements = mod.placements.filter(({ id }) => selected.includes(id));
  const groups = groupNames(mod).filter((name) => elements.some(({ group }) => group !== name));
  if (groups.length === 0) {
    return [];
  }
  const lines = groups.map((name) => {
    const problem = joinProblem(mod, selected, name);
    const help = problem === null ? undefined : bakeProblemWords(problem);
    return { label: name, isDisabled: problem !== null, help, choose: () => addCopiesToGroup(selected, name) };
  });
  return [{ label: text.addToGroup, icon: "groupAdd", choose: lines }];
}

/** Ends the group of the element clicked. A copy that holds several elements of the game can also be taken apart. */
function ungroupLines({ mod, clicked }: MenuSubject): MenuItem[] {
  const { id, group } = clicked;
  return [
    ...(group === undefined || groupMembers(mod, group).length === 0
      ? []
      : [{ label: text.ungroupCopies(group), icon: "ungroup", choose: () => ungroupCopies(group) } as const]),
    ...(canUngroup(modAssetOf(mod, clicked.assetKey), clicked) ? [{ label: text.ungroupCopy, icon: "ungroup", choose: () => ungroupCopy(id) } as const] : []),
  ];
}

/** A whole group can be kept in the catalogue, to be placed again. */
function keepLine({ mod, wholeGroup }: MenuSubject): MenuItem[] {
  if (wholeGroup === null || buildOfGroup(mod, wholeGroup, "") === null) {
    return [];
  }
  return [{ label: text.myBuilds.add, icon: "catalogue", help: text.myBuilds.addHelp, choose: () => void addGroupToCatalogue(wholeGroup) }, "separator"];
}

function pasteLines(at: MouseEvent | null): MenuItem[] {
  return modState.copyClipboard.length === 0 ? [] : [{ label: text.pasteCopies, icon: "paste", choose: () => pasteCopies(at) }];
}
