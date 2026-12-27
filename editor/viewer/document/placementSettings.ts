/**
 * Changes the settings of an element of a mod. Null takes a setting away: the element then has its usual value again.
 */

import type { Script } from "../scripts/scriptTypes.ts";
import type { NpcDialogue } from "../texts/dialogue/npcDialogue.ts";
import type { GameName, GameNameKind } from "../texts/gameName.ts";
import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { withPlacementChanged } from "./placementList.ts";

/** The settings of an element, without its place. */
type Settings = Partial<Omit<ModPlacement, "id">>;

function withSettings(document: ModDocument, id: string, settings: Settings): ModDocument {
  return withPlacementChanged(document, id, (placement) => ({ ...placement, ...settings }));
}

export function withPlacementPinned(document: ModDocument, id: string, pinned: boolean): ModDocument {
  return withSettings(document, id, { pinned });
}

export function withScript(document: ModDocument, id: string, script: Script): ModDocument {
  return withSettings(document, id, { script });
}

export function withPlacementCellSize(document: ModDocument, id: string, cellSize: number | null): ModDocument {
  return withSettings(document, id, { cellSize: cellSize ?? undefined });
}

export function withPlacementPriority(document: ModDocument, id: string, priority: number | null): ModDocument {
  return withSettings(document, id, { priority: priority ?? undefined });
}

export function withPlacementWaitAnim(document: ModDocument, id: string, waitAnim: number | null): ModDocument {
  return withSettings(document, id, { waitAnim: waitAnim ?? undefined });
}

/** When `isDry` is true, the rains of the mod do not change the piece. */
export function withNotAffectedByRain(document: ModDocument, id: string, isDry: boolean): ModDocument {
  return withSettings(document, id, { notAffectedByRain: isDry ? true : undefined });
}

export function withPlacementDialogue(document: ModDocument, id: string, dialogue: NpcDialogue): ModDocument {
  return withSettings(document, id, { dialogue });
}

/** The mod with a new name for a banana or for a checkpoint. */
export function withPlacementName(document: ModDocument, id: string, { field }: Pick<GameNameKind, "field">, name: GameName): ModDocument {
  return withSettings(document, id, { [field]: name });
}

/**
 * The mod with a new depth for one of the rains of a copy, in metres. A depth of 0 means that the rain does not dig.
 */
export function withPlacementDigDepth(document: ModDocument, id: string, elementId: string, depth: number): ModDocument {
  return withPlacementChanged(document, id, (placement) => ({
    ...placement,
    digDepths: filledTable({ ...placement.digDepths, [elementId]: depth > 0 ? depth : undefined }),
  }));
}

/**
 * The mod with a new material for a slot of a piece. The material is a slot of `palette`. Null: the palette of the map
 * where the piece comes from.
 */
export function withPlacementMaterialChoice(document: ModDocument, id: string, slot: string, material: string, palette: string | null): ModDocument {
  return withPlacementChanged(document, id, (placement) => ({
    ...placement,
    materials: filledTable({ ...placement.materials, [slot]: material === slot ? undefined : material }),
    palette: palette ?? undefined,
  }));
}

/** The table without its undefined values. Undefined when nothing is left. */
function filledTable<Value>(table: Readonly<Record<string, Value | undefined>>): Record<string, Value> | undefined {
  const entries = Object.entries(table).flatMap(([name, value]) => (value === undefined ? [] : [[name, value] as const]));
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
}
