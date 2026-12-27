/**
 * The elements of the game that change the material of the ground inside their shape. They are not ground themselves.
 * For example, the muddy track of a race is grass and soil that such an element turned into mud.
 */

import type { JsonObject } from "../../formats/json.ts";
import { numberOfField, textOfField } from "../../formats/plainFields.ts";

/** A material as a piece says it: its type, such as "Mud", and its place in the list of this type. */
export interface MaterialSpec {
  readonly type: string;
  readonly slot: number;
}

/** Which materials an element changes, and what they become. No material is there twice. */
export interface MaterialChangeRule {
  readonly targets: readonly MaterialSpec[];
  readonly outputs: readonly MaterialSpec[];
}

/**
 * The names of the two fields that say a material. An element has up to four materials: `rank` is "", "1", "2" or "3".
 */
type FieldNames = (rank: string) => readonly [type: string, slot: string];

const RANKS = ["", "1", "2", "3"] as const;

interface ChangeFields {
  readonly target: FieldNames;
  readonly output: FieldNames;
}

/** The two classes of elements that change materials. Their fields have other names. */
const FIELDS_BY_CLASS: ReadonlyMap<string, ChangeFields> = new Map([
  // A piece of voxels.
  [
    "VoxelMaterialChangeEditParts",
    {
      target: (rank) => [`TargetMaterialType${rank}`, `TargetMaterialType${rank}SlotId`],
      output: (rank) => [`OutputMaterialType${rank}`, `OutputMaterialType${rank}SlotId`],
    },
  ],
  // An area: a cube or a cylinder.
  [
    "VoxelMaterialChangeArea",
    {
      target: (rank) => [`TargetMtrl_Type${rank}`, `TargetMaterialTypeSlotId${rank}`],
      output: (rank) => [`OutMtrl_Type${rank}`, `OutMaterialTypeSlotId${rank}`],
    },
  ],
]);

/** What an element changes. Null: it changes no material. */
export function materialChangeOf(className: string, fields: JsonObject): MaterialChangeRule | null {
  const names = FIELDS_BY_CLASS.get(className);
  if (names === undefined) {
    return null;
  }
  const targets = readMaterials(fields, names.target);
  const outputs = readMaterials(fields, names.output);
  return targets.length > 0 && outputs.length > 0 ? { targets, outputs } : null;
}

function readMaterials(fields: JsonObject, namesOf: FieldNames): MaterialSpec[] {
  const found = new Map<string, MaterialSpec>();
  for (const rank of RANKS) {
    const [typeField, slotField] = namesOf(rank);
    const type = textOfField(fields, typeField);
    if (type !== null && type !== "Invalid") {
      const slot = numberOfField(fields, slotField) ?? 0;
      const material: MaterialSpec = { type, slot: Number.isInteger(slot) && slot >= 0 ? slot : 0 };
      found.set(slotNameOf(material), material);
    }
  }
  return [...found.values()];
}

/** The name of a material in a piece: "Mud_Type_01". */
export function slotNameOf({ type, slot }: MaterialSpec): string {
  return `${type}_Type_${String(slot).padStart(2, "0")}`;
}
