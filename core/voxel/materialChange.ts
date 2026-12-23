/**
 * Material changes: elements of the voxel list that turn some materials of the terrain into another one inside their
 * volume (the game paints the terrain with them; for example the mud track of the rhinodrome's circuit is grass and
 * soil turned into mud). They are not matter themselves.
 *
 *   - "VoxelMaterialChangeEditParts": a piece whose voxel shape is the volume; up to four targets
 *     ("TargetMaterialType", "TargetMaterialType1"…3, with "…SlotId") and their outputs ("OutputMaterialType"…);
 *   - "VoxelMaterialChangeArea": an area (cube or cylinder model) whose shape is the volume; the same lists, named
 *     "TargetMtrl_Type"…, "TargetMaterialTypeSlotId"…, "OutMtrl_Type"…, "OutMaterialTypeSlotId"….
 *
 * A material is named by its type and slot ("Mud", 1): the slot picks in the type's list of the preset, like a
 * piece's material "Mud_Type_01" (editor/viewer/voxelMaterialChoice.ts). The viewer draws a change piece, visually only,
 * in one of its outputs (the first by default; its Properties can switch it); it does not change the terrain around.
 */

/** A material of a type, by its slot in the type's list ("Mud", 1). */
export interface MaterialSpec {
  readonly type: string;
  readonly slot: number;
}

/** What a material change turns into what: its targets, and its outputs (each different one once, in order). */
export interface MaterialChangeRule {
  readonly targets: readonly MaterialSpec[];
  readonly outputs: readonly MaterialSpec[];
}

const SUFFIXES = ["", "1", "2", "3"] as const;

/** A field of an object, as tagged JSON ({ "$i32": 1 }) or plain. */
function untagged(value: unknown): unknown {
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    const [key, inner] = entries[0] ?? [];
    if (entries.length === 1 && typeof key === "string" && key.startsWith("$")) {
      return inner;
    }
  }
  return value;
}

function specOf(fields: Readonly<Record<string, unknown>>, typeKey: string, slotKey: string): MaterialSpec | null {
  const type = untagged(fields[typeKey]);
  const slot = untagged(fields[slotKey]);
  if (typeof type !== "string" || type === "" || type === "Invalid") {
    return null;
  }
  return { type, slot: typeof slot === "number" && Number.isInteger(slot) && slot >= 0 ? slot : 0 };
}

/** The rule of a material change element (by its class), or null when the element is not one. */
export function materialChangeOf(className: string, fields: Readonly<Record<string, unknown>>): MaterialChangeRule | null {
  let target: (suffix: string) => MaterialSpec | null;
  let output: (suffix: string) => MaterialSpec | null;
  if (className === "VoxelMaterialChangeEditParts") {
    target = (suffix) => specOf(fields, `TargetMaterialType${suffix}`, `TargetMaterialType${suffix}SlotId`);
    output = (suffix) => specOf(fields, `OutputMaterialType${suffix}`, `OutputMaterialType${suffix}SlotId`);
  } else if (className === "VoxelMaterialChangeArea") {
    target = (suffix) => specOf(fields, `TargetMtrl_Type${suffix}`, `TargetMaterialTypeSlotId${suffix}`);
    output = (suffix) => specOf(fields, `OutMtrl_Type${suffix}`, `OutMaterialTypeSlotId${suffix}`);
  } else {
    return null;
  }
  const distinct = (specs: (MaterialSpec | null)[]): MaterialSpec[] => {
    const seen = new Set<string>();
    return specs.filter((spec): spec is MaterialSpec => {
      if (spec === null || seen.has(slotNameOf(spec))) {
        return false;
      }
      seen.add(slotNameOf(spec));
      return true;
    });
  };
  const targets = distinct(SUFFIXES.map(target));
  const outputs = distinct(SUFFIXES.map(output));
  return targets.length > 0 && outputs.length > 0 ? { targets, outputs } : null;
}

/** The slot name of a material, as pieces name theirs: "Mud_Type_01". */
export function slotNameOf(spec: MaterialSpec): string {
  return `${spec.type}_Type_${String(spec.slot).padStart(2, "0")}`;
}
