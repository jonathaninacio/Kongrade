/**
 * The switches of a mod, and the elements that use them.
 *
 * An element has slots. The user can put a switch of the mod in each one:
 *   - "taken", for a banana: the switch goes on when DK takes the banana;
 *   - "appear" and "disappear": the element comes or goes when the switch goes on;
 *   - the links to a switch that the element has in the game.
 *
 * In the game, a slot is a link from the element to the switch. The export writes these links (`export/addedLinks.ts`).
 */

import type { CapturedElement } from "../catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement, ModSwitch } from "../document/modDocument.ts";
import { withPlacementChanged } from "../document/placementList.ts";
import { isBananaUnit } from "../texts/bananaName.ts";

/** "read": the element reacts to the switch. "write": the element turns the switch on. */
export type SwitchDirection = "read" | "write";

export interface SwitchSlot {
  /** Its name in `ModPlacement.switchLinks`. */
  readonly key: string;
  readonly direction: SwitchDirection;
  /** The name of the link in the game. A switch that the save of the player keeps often has another link. */
  readonly linkName: (saved: boolean) => string;
}

/** The two kinds of switches of the game. */
const SWITCH_UNITS: ReadonlySet<string> = new Set(["StageSwitch", "StageSwitchSave"]);

const APPEAR: SwitchSlot = { key: "appear", direction: "read", linkName: (saved) => (saved ? "SwitchSaveAppear" : "SwitchAppear") };
const DISAPPEAR: SwitchSlot = { key: "disappear", direction: "read", linkName: (saved) => (saved ? "SwitchSaveKill" : "SwitchKill") };
const TAKEN: SwitchSlot = { key: "taken", direction: "write", linkName: () => "SwitchDeadOn" };

/** A Write block can come and go. The other blocks have no slot, except the AND block (`andBlock.ts`). */
export const WRITE_BLOCK_SLOTS: readonly SwitchSlot[] = [APPEAR, DISAPPEAR];

/** The slots of a copy of an element of the game. */
export function slotsOfCopy({ links, unitName }: Pick<CapturedElement, "links" | "unitName">): SwitchSlot[] {
  const own = new Map<string, SwitchSlot>();
  for (const { name, linkType, targetUnit } of links) {
    if (SWITCH_UNITS.has(targetUnit) && !own.has(name)) {
      own.set(name, { key: `link:${name}`, direction: linkType === "Write" ? "write" : "read", linkName: () => name });
    }
  }
  const common = isBananaUnit(unitName) ? [TAKEN, APPEAR, DISAPPEAR] : [APPEAR, DISAPPEAR];
  const isNew = ({ linkName }: SwitchSlot): boolean => !own.has(linkName(true)) && !own.has(linkName(false));
  return [...own.values(), ...common.filter(isNew)];
}

/** Null when the slot is empty. */
export function switchInSlot({ switches }: Pick<ModDocument, "switches">, { switchLinks }: Pick<ModPlacement, "switchLinks">, key: string): ModSwitch | null {
  return switches.find(({ id }) => id === switchLinks?.[key]) ?? null;
}

/** The mod with a switch in a slot of an element. When `switchId` is null, the slot becomes empty. */
export function withSwitchLink(document: ModDocument, id: string, key: string, switchId: string | null): ModDocument {
  return withPlacementChanged(document, id, (placement) => {
    const { [key]: _, ...others } = placement.switchLinks ?? {};
    const switchLinks = switchId === null ? others : { ...others, [key]: switchId };
    return { ...placement, switchLinks: Object.keys(switchLinks).length === 0 ? undefined : switchLinks };
  });
}
