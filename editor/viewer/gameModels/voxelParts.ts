/**
 * Finds the ground that an actor shows: a voxel piece of the game, or a cube or a cylinder that the game makes without
 * any file.
 */

import { fieldOf } from "../../../core/formats/byml/bymlEdits.ts";
import { int32Of } from "../../../core/formats/byml/bymlNumbers.ts";
import { type BymlHash, isBymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import { referencedName } from "../../../core/formats/byml/gameReferences.ts";
import { slotNameOf } from "../../../core/voxel/materials/materialChange.ts";
import { type ArchiveFiles, rootOf } from "../../../core/voxel/materials/materialFiles.ts";
import { textIn } from "../gameMap/objectFields.ts";
import { componentFile } from "./actorSettings.ts";
import type { PiecePrimitive } from "./modelTypes.ts";

/** The material of a primitive when its object does not say one. */
const PLAIN_SLOT = "Primitive";

/** What the settings of an actor say of its ground. */
export interface VoxelParts {
  /** The name of its voxel piece. Null: it has none. */
  readonly piece: string | null;
  /** Its settings, for `primitiveOf`. Null: the actor has no ground. */
  readonly voxelParts: BymlHash | null;
}

export function voxelPartsOf(files: ArchiveFiles, actor: string): VoxelParts {
  const member = componentFile(files, actor, "VoxelParts");
  const parts = member === null ? undefined : fieldOf(rootOf(files.get(member)), "VoxelPartsMap");
  if (!isBymlHash(parts)) {
    return { piece: null, voxelParts: null };
  }
  const first = parts.entries.get("Default") ?? [...parts.entries.values()][0];
  return { piece: referencedName(fieldOf(fieldOf(parts, "Default"), "Geometry")), voxelParts: isBymlHash(first) ? first : null };
}

/**
 * The cube or the cylinder that an object shows. The object says its material. Null: the object shows a voxel piece.
 */
export function primitiveOf(voxelParts: BymlHash, object: BymlHash): PiecePrimitive | null {
  if (textIn(voxelParts, "InitShapeType") !== "Primitive") {
    return null;
  }
  const field = textIn(voxelParts, "MaterialParameterName") ?? "MaterialType";
  const type = textIn(object, field);
  const slot = int32Of(object.entries.get(`${field}SlotId`)) ?? 0;
  return {
    kind: textIn(voxelParts, "PrimitiveType") === "Cylinder" ? "cylinder" : "cube",
    slot: type === null || type === "Invalid" ? PLAIN_SLOT : slotNameOf({ type, slot }),
  };
}
