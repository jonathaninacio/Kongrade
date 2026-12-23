/**
 * The switch links of the mod's copies: what in a copy can turn a switch of the mod on ("write")
 * or react to one ("read"), and how the patch says it.
 *
 * A switch exists in the game only inside the links of the objects that use it: the patcher
 * prepares one copy of a game switch per switch of the mod ("copySwitch", a saved one with its case in the save data)
 * and puts it in each link that uses it ({"$node": <seed>, "LinkType": "Read" | "Write"}).
 *
 * The slots of a copy:
 *   - the switch links its element has in the game (`link:<name>`, their direction as the map says);
 *   - a banana's "When taken" (`taken`: SwitchDeadOn, write; proven in game with a saved switch);
 *   - "Appears when" and "Disappears when" (`appear`, `disappear`): SwitchSaveAppear / SwitchSaveKill for a saved
 *     switch, SwitchAppear / SwitchKill for the others (proven in game on terrain pieces and NPCs; a piece that breaks
 *     ignores SwitchAppear);
 *   - an AND block's six inputs and its output (the game's SwitchAnd: InputSwitch[Save]A…F, OutputSwitch[Save]On).
 *
 * Plain data, without dependencies on the window.
 */

import type { CapturedElement } from "./assetCatalogue.ts";
import type { ModDocument, ModPlacement, ModSwitch, Vec3 } from "./modDocument.ts";
import { isBananaUnit } from "./bananaName.ts";

export type SwitchDirection = "read" | "write";

/** A place of a copy that a switch of the mod can go in. */
export interface SwitchSlot {
  /** Its key in `ModPlacement.switchLinks`. */
  readonly key: string;
  readonly direction: SwitchDirection;
  /** The game's link name it becomes, for a saved switch or not. */
  readonly linkName: (saved: boolean) => string;
}

/** The AND block of Create's catalogue (the game's SwitchAnd, in the Action mode). */
export const SWITCH_AND_KEY = "builtin:SwitchAnd";
export const SWITCH_AND_NAME = "AND";
export const AND_INPUTS = ["A", "B", "C", "D", "E", "F"] as const;
/**
 * The game's AND objects read saved switches on their own inputs, G and H (`InputSwitchSaveG`, `InputSwitchSaveH`, 15
 * objects in the maps), and plain ones on A to F (`InputSwitchA`…): no map has an `InputSwitchSaveA`, and the game
 * ignores it (seen in game).
 */
export const AND_SAVED_INPUTS = ["G", "H"] as const;

/**
 * The links an AND block's inputs become: a plain switch keeps its slot's letter (A to F), a saved one takes G, then H,
 * in the order of the slots. A third saved input has no link of the game's and is left out (`dropped`).
 */
export function andInputLinks(document: Pick<ModDocument, "switches" | "placements">, placement: Pick<ModPlacement, "id" | "switchLinks">): { links: { slot: string; linkName: string; entry: ModSwitch }[]; dropped: number } {
  const links: { slot: string; linkName: string; entry: ModSwitch }[] = [];
  const savedLetters: string[] = [...AND_SAVED_INPUTS];
  let dropped = 0;
  for (const letter of AND_INPUTS) {
    const slot = `input${letter}`;
    const entry = switchInSlot(document, placement, slot);
    if (entry === null) {
      continue;
    }
    if (!entry.saved) {
      links.push({ slot, linkName: `InputSwitch${letter}`, entry });
      continue;
    }
    const saved = savedLetters.shift();
    if (saved === undefined) {
      dropped++;
    } else {
      links.push({ slot, linkName: `InputSwitchSave${saved}`, entry });
    }
  }
  return { links, dropped };
}

/**
 * The game objects the patch copies for a switch and for the AND block (each proven in game): a
 * saved switch (the trophy's, Rhinodrome), a plain switch (an intro's, Lagoon), an AND block (Branch, its two inputs
 * removed).
 */
export const SAVED_SWITCH_MODEL = { map: "RaceLevelStage", list: "ObjectList", id: "27d5503a-516f-4673-9054-9654c6b82cc0", link: "Links.SaveDestroyedOn.0" } as const;
export const PLAIN_SWITCH_MODEL = { map: "LakeLevelStage", list: "ObjectList", id: "e0792da8-d848-45cd-a44e-1f39fcff5a86", link: "Links.SwitchAppear.0" } as const;
export const SWITCH_AND_MODEL = { map: "BranchLevelStage", list: "ObjectList", id: "5fcb2c17-902c-4a95-b541-9ee4c417f17d", remove: ["Links.InputSwitchSaveG", "Links.InputSwitchSaveH"], preload: "Pack/Actor/SwitchAnd.pack" } as const;

const SWITCH_UNITS = new Set(["StageSwitch", "StageSwitchSave"]);

export function isSwitchAnd(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === SWITCH_AND_KEY;
}

const APPEAR: SwitchSlot = { key: "appear", direction: "read", linkName: (saved) => (saved ? "SwitchSaveAppear" : "SwitchAppear") };
const DISAPPEAR: SwitchSlot = { key: "disappear", direction: "read", linkName: (saved) => (saved ? "SwitchSaveKill" : "SwitchKill") };
const TAKEN: SwitchSlot = { key: "taken", direction: "write", linkName: () => "SwitchDeadOn" };

/**
 * The slots of a copy: `element` is its asset's element (null for a built-in block); `writeBlock` for a Write block of
 * the mod (a piece of its own).
 */
export function switchSlotsOf(placement: Pick<ModPlacement, "assetKey">, element: Pick<CapturedElement, "links" | "unitName"> | null, writeBlock = false): SwitchSlot[] {
  if (isSwitchAnd(placement)) {
    return [
      ...AND_INPUTS.map((letter): SwitchSlot => ({ key: `input${letter}`, direction: "read", linkName: (saved) => `InputSwitch${saved ? "Save" : ""}${letter}` })),
      { key: "output", direction: "write", linkName: (saved) => (saved ? "OutputSwitchSaveOn" : "OutputSwitchOn") },
    ];
  }
  if (writeBlock) {
    return [APPEAR, DISAPPEAR];
  }
  if (element === null) {
    return [];
  }
  const own = new Map<string, SwitchSlot>();
  for (const link of element.links) {
    if (SWITCH_UNITS.has(link.targetUnit) && !own.has(link.name)) {
      const name = link.name;
      own.set(name, { key: `link:${name}`, direction: link.linkType === "Write" ? "write" : "read", linkName: () => name });
    }
  }
  const names = new Set(own.keys());
  const extra = [...(isBananaUnit(element.unitName) ? [TAKEN] : []), APPEAR, DISAPPEAR].filter((slot) => !names.has(slot.linkName(true)) && !names.has(slot.linkName(false)));
  return [...own.values(), ...extra];
}

/** The mod's switch in a slot of a copy, or null. */
export function switchInSlot(document: Pick<ModDocument, "switches">, placement: Pick<ModPlacement, "switchLinks">, key: string): ModSwitch | null {
  const id = placement.switchLinks?.[key];
  return id === undefined ? null : (document.switches.find((entry) => entry.id === id) ?? null);
}

/** The document with a slot of a copy given a switch of the mod (null: none). */
export function withSwitchLink(document: ModDocument, id: string, key: string, switchId: string | null): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const links = { ...(placement.switchLinks ?? {}) };
      if (switchId === null) {
        delete links[key];
      } else {
        links[key] = switchId;
      }
      const { switchLinks: _old, ...rest } = placement;
      return Object.keys(links).length === 0 ? rest : { ...rest, switchLinks: links };
    }),
  };
}

/** The seed of the switch the patch prepares for a switch of the mod. */
export function switchSeed(switchId: string): string {
  return `switch/${switchId}`;
}

/** The value of a link to a switch of the mod, as a patch's "set" writes it. */
export function switchLinkValue(entry: ModSwitch, direction: SwitchDirection): object[] {
  return [{ $node: switchSeed(entry.id), LinkType: direction === "write" ? "Write" : "Read" }];
}

/** The "copySwitch" operation that prepares a switch of the mod (its fields of a patch, without the map's). */
export function copySwitchOperation(entry: ModSwitch): Record<string, unknown> {
  const model = entry.saved ? SAVED_SWITCH_MODEL : PLAIN_SWITCH_MODEL;
  return {
    operation: "copySwitch",
    fromMap: model.map,
    fromList: model.list,
    objectId: model.id,
    link: model.link,
    idSeed: switchSeed(entry.id),
    set: { comment: `MOD: switch "${entry.name}"` },
    // Kept at a change of stratum, as a script's saved switch.
    ...(entry.saved ? { saveData: true, saveKept: true } : {}),
  };
}

/**
 * The lines the Action mode draws: from each copy that turns a switch of the mod on to each copy that reacts to it (an
 * NPC's line after the switch included). `slotsOf` gives a copy's slots.
 */
export function switchConnections(document: Pick<ModDocument, "switches" | "placements">, slotsOf: (placement: ModPlacement) => readonly SwitchSlot[]): { from: Vec3; to: Vec3 }[] {
  const writers = new Map<string, ModPlacement[]>();
  const readers = new Map<string, ModPlacement[]>();
  const add = (map: Map<string, ModPlacement[]>, id: string, placement: ModPlacement): void => {
    const list = map.get(id) ?? [];
    if (!list.includes(placement)) {
      map.set(id, [...list, placement]);
    }
  };
  for (const placement of document.placements) {
    for (const slot of slotsOf(placement)) {
      const entry = switchInSlot(document, placement, slot.key);
      if (entry !== null) {
        add(slot.direction === "write" ? writers : readers, entry.id, placement);
      }
    }
    for (const line of placement.dialogue?.lines ?? []) {
      if (line.switch?.kind === "mod") {
        add(readers, line.switch.id, placement);
      }
    }
  }
  const connections: { from: Vec3; to: Vec3 }[] = [];
  for (const [id, from] of writers) {
    for (const writer of from) {
      for (const reader of readers.get(id) ?? []) {
        if (reader !== writer) {
          connections.push({ from: writer.position, to: reader.position });
        }
      }
    }
  }
  return connections;
}
