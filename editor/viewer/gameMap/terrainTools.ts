/**
 * The objects of a map that change its ground and are not pieces of ground: the ones that add some, dig some, or change
 * its materials.
 */

import type { SceneObject } from "./mapTypes.ts";

/**
 * What such an object does. "rain" drops a material on the ground, "paint" changes a material into another one, and
 * "wet" makes the ground wet. "hint" is for the ones that only help the game to draw the ground.
 */
export type TerrainToolRole = "add" | "dig" | "rain" | "paint" | "wet" | "hint";

/** The roles that the class of an object says. The first word that it has decides. */
const ROLES_BY_CLASS: readonly (readonly [word: string, role: TerrainToolRole])[] = [
  ["Rainfall", "rain"],
  ["MaterialChange", "paint"],
  ["Wet", "wet"],
];

type ToolInput = Pick<SceneObject, "className" | "fields">;

export function terrainToolRole({ className, fields }: ToolInput): TerrainToolRole {
  switch (fields["VoxelEditMode"]) {
    case "Write":
      return "add";
    case "Erase":
    case "Dig":
      return "dig";
    default:
      return ROLES_BY_CLASS.find(([word]) => className.includes(word))?.[1] ?? "hint";
  }
}

type ShapeInput = ToolInput & Pick<SceneObject, "list" | "pieceGeometry">;

/** True: the object is a shape, and adds ground where it is. */
export function addsGround(object: ShapeInput): boolean {
  return isGroundShape(object) && (terrainToolRole(object) === "add" || /Write$/.test(object.className));
}

/** True: the object is a shape, and takes the ground away where it is. */
export function digsGround(object: ShapeInput): boolean {
  return isGroundShape(object) && (terrainToolRole(object) === "dig" || /(Erase|Dig)$/.test(object.className));
}

function isGroundShape({ list, pieceGeometry }: ShapeInput): boolean {
  return list === "VoxelObjList" && pieceGeometry === null;
}
