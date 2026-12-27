/**
 * The AND block: it turns its output on once all its inputs are on. Its inputs and its output are slots for the
 * switches of the mod.
 */

import type { ModDocument, ModPlacement, ModSwitch } from "../document/modDocument.ts";
import { switchInSlot, type SwitchSlot } from "./switchSlots.ts";

export const SWITCH_AND_KEY = "builtin:SwitchAnd";
const AND_INPUTS = ["A", "B", "C", "D", "E", "F"] as const;
/** The game has two more inputs. Only these two can read a switch that the save of the player keeps. */
const AND_SAVED_INPUTS = ["G", "H"] as const;

const AND_OUTPUT: SwitchSlot = { key: "output", direction: "write", linkName: (saved) => (saved ? "OutputSwitchSaveOn" : "OutputSwitchOn") };

export const AND_BLOCK_SLOTS: readonly SwitchSlot[] = [...AND_INPUTS.map(andInput), AND_OUTPUT];

export function isSwitchAnd({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === SWITCH_AND_KEY;
}

function andInput(letter: string): SwitchSlot {
  return { key: `input${letter}`, direction: "read", linkName: (saved) => `InputSwitch${saved ? "Save" : ""}${letter}` };
}

/** The link that an input of the block becomes in the game. */
interface AndInputLink {
  readonly slot: string;
  readonly linkName: string;
  readonly entry: ModSwitch;
}

export interface AndInputLinks {
  readonly links: readonly AndInputLink[];
  /** How many switches have no link, because the block has too many switches that the save keeps. */
  readonly dropped: number;
}

/** The links of the inputs. A switch that the save keeps goes on the input G, then on H, whatever its slot is. */
export function andInputLinks(document: Pick<ModDocument, "switches">, placement: Pick<ModPlacement, "switchLinks">): AndInputLinks {
  const used = AND_INPUTS.flatMap((letter) => {
    const slot = andInput(letter).key;
    const entry = switchInSlot(document, placement, slot);
    return entry === null ? [] : [{ letter, slot, entry }];
  });
  const saved = used.filter(({ entry }) => entry.saved);
  const links = used.flatMap(({ letter, slot, entry }) => {
    const input = entry.saved ? AND_SAVED_INPUTS[saved.findIndex((one) => one.slot === slot)] : letter;
    return input === undefined ? [] : [{ slot, linkName: andInput(input).linkName(entry.saved), entry }];
  });
  return { links, dropped: used.length - links.length };
}
