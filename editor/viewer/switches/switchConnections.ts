/**
 * The lines that the Action mode draws between the elements that use the same switch.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { type SwitchDirection, switchInSlot, type SwitchSlot } from "./switchSlots.ts";

export interface SwitchConnection {
  readonly from: Vector3;
  readonly to: Vector3;
}

interface SwitchUse {
  readonly switchId: string;
  readonly direction: SwitchDirection;
  readonly placement: ModPlacement;
}

/** The lines go from each element that turns a switch on to each element that reacts to it. */
export function switchConnections(
  document: Pick<ModDocument, "switches" | "placements">,
  slotsOf: (placement: ModPlacement) => readonly SwitchSlot[],
): SwitchConnection[] {
  const uses = document.placements.flatMap((placement) => [...slotUses(document, placement, slotsOf(placement)), ...lineUses(placement)]);
  const usersOf = (switchId: string, direction: SwitchDirection): ModPlacement[] => {
    const found = uses.filter((use) => use.switchId === switchId && use.direction === direction);
    return [...new Set(found.map(({ placement }) => placement))];
  };
  const turnedOn = new Set(uses.filter(({ direction }) => direction === "write").map(({ switchId }) => switchId));
  return [...turnedOn].flatMap((switchId) => linesBetween(usersOf(switchId, "write"), usersOf(switchId, "read")));
}

function slotUses(document: Pick<ModDocument, "switches">, placement: ModPlacement, slots: readonly SwitchSlot[]): SwitchUse[] {
  return slots.flatMap(({ key, direction }) => {
    const entry = switchInSlot(document, placement, key);
    return entry === null ? [] : [{ switchId: entry.id, direction, placement }];
  });
}

/** A character reacts to the switches that change its lines. */
function lineUses(placement: ModPlacement): SwitchUse[] {
  const lines = placement.dialogue?.lines ?? [];
  return lines.flatMap((line) => (line.switch?.kind === "mod" ? [{ switchId: line.switch.id, direction: "read" as const, placement }] : []));
}

function linesBetween(writers: readonly ModPlacement[], readers: readonly ModPlacement[]): SwitchConnection[] {
  return writers.flatMap((writer) => readers.filter((reader) => reader !== writer).map((reader) => ({ from: writer.position, to: reader.position })));
}
