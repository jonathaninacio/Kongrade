/**
 * The switches of a mod, as the patch makes them.
 *
 * In the game, a switch exists only in the links of the objects that use it. So the patcher copies a switch of the game
 * for each switch of the mod, and puts that copy in every link that uses it.
 */

import type { WrittenCopySwitch } from "../../../core/bnzon/writtenOperations.ts";
import { readsSwitch, writesSwitch, type WrittenLink } from "../../../core/bnzon/writtenValues.ts";
import type { ModSwitch } from "../document/modDocument.ts";
import type { SwitchDirection } from "../switches/switchSlots.ts";

/** A switch that the save keeps: the one of the Rhinodrome's trophy. */
const SAVED_SWITCH = { map: "RaceLevelStage", list: "ObjectList", id: "27d5503a-516f-4673-9054-9654c6b82cc0", link: "Links.SaveDestroyedOn.0" };
/** A switch that starts again at each visit: the one of an intro of the Lagoon. */
const PLAIN_SWITCH = { map: "LakeLevelStage", list: "ObjectList", id: "e0792da8-d848-45cd-a44e-1f39fcff5a86", link: "Links.SwitchAppear.0" };

/** A switch to make. */
export interface NewSwitch {
  readonly seed: string;
  /** True when the save keeps it. */
  readonly saved: boolean;
  readonly comment: string;
  /**
   * The banana that the switch stands for. A saved switch then uses the banana's own place in the save: the game keeps
   * it when DK goes to another layer.
   */
  readonly banana?: string | undefined;
}

export function switchCopy({ seed, saved, comment, banana }: NewSwitch): WrittenCopySwitch {
  const model = saved ? SAVED_SWITCH : PLAIN_SWITCH;
  const hasOwnPlace = saved && banana === undefined;
  return {
    operation: "copySwitch",
    fromMap: model.map,
    fromList: model.list,
    objectId: model.id,
    link: model.link,
    idSeed: seed,
    saveData: hasOwnPlace ? true : undefined,
    // Without this, the game forgets the switch when DK goes to another layer.
    saveKept: hasOwnPlace ? true : undefined,
    savedAs: saved && banana !== undefined ? { bananaCollected: banana } : undefined,
    set: { comment: `MOD: ${comment}` },
  };
}

/** The operation that makes a switch of the mod. */
export function modSwitchCopy(entry: ModSwitch): WrittenCopySwitch {
  return switchCopy({ seed: seedOf(entry), saved: entry.saved, comment: `switch "${entry.name}"` });
}

/** The value of a link to a switch of the mod. */
export function modSwitchLink(entry: ModSwitch, direction: SwitchDirection): readonly WrittenLink[] {
  return direction === "write" ? writesSwitch(seedOf(entry)) : readsSwitch(seedOf(entry));
}

function seedOf(entry: ModSwitch): string {
  return `switch/${entry.id}`;
}
