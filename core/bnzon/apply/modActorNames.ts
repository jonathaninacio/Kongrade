/**
 * The names that a patch gives to its own files and actors.
 *
 * A name has a mark, which is computed from the patch and from what the file is for. So two mods never use the same
 * name, and the same mod always uses the same names.
 */

import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import type { PatchRun } from "./patchRun.ts";
import type { PlacedSilhouette } from "./silhouettes.ts";

const MARK_LENGTH = 8;

/** The mark for the file, or the actor, that `what` describes. */
export function nameMark(run: PatchRun, what: string): string {
  return computeUuid5(run.idNamespace, what).replaceAll("-", "").slice(0, MARK_LENGTH);
}

/** The name of the actor of a character of the game. */
export function gameActorOf(character: BymlHash): string {
  const gameActor = character.entries.get("UnitConfigName");
  if (typeof gameActor !== "string") {
    throw new Error("the character copied has no actor (UnitConfigName).");
  }
  return gameActor;
}

/** Describes a silhouette, for the mark of its actor. Two silhouettes that differ have two descriptions. */
export function describeSilhouette(silhouette: PlacedSilhouette): string {
  const { follow, materialId, animations, eyes, eyesAt, bodyLook, materials, rotation, models } = silhouette;
  const settings = [
    follow === "joint" ? "joint/" : "",
    materialId === undefined ? "" : `material/${materialId}/`,
    animations === "game" ? "game-animations/" : "",
    eyes === "body" ? "eyes-body/" : "",
    eyesAt === undefined ? "" : `eyes-at/${eyesAt.join(",")}/`,
    bodyLook === undefined ? "" : `body-${bodyLook}/`,
    materials === undefined ? "" : `materials/${JSON.stringify(Object.entries(materials).sort())}/`,
  ];
  return `silhouette/${settings.join("")}${rotation.join(",")}/${models.join("+")}`;
}
