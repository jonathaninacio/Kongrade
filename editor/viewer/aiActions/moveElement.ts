/**
 * Moves, turns and stretches an element for the AI.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { ownFieldsOf, readThreeNumbers } from "../../../core/formats/jsonReaders.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isCamera } from "../blocks/cameras/cameraBlock.ts";
import { withTunnelMoved } from "../blocks/sublayer/tunnels.ts";
import type { ModDocument, ModPlacement, TunnelName } from "../document/modDocument.ts";
import { type Move, withPlacementTransformed } from "../document/movePlacements.ts";
import { allowedChanges } from "./allowedChanges.ts";
import { withCameraChanged } from "./changeCamera.ts";
import { elementOf } from "./elements.ts";

/** The mod with an element moved. "arrival" and "exit" are the tunnels of a sublayer. */
export function withElementMoved(document: ModDocument, id: JsonValue | undefined, given: JsonObject): ModDocument {
  const { readIfGiven } = ownFieldsOf(given);
  const move: Move = {
    position: readIfGiven("position", readThreeNumbers),
    rotation: readIfGiven("rotation", readThreeNumbers),
    scale: readIfGiven("scale", readThreeNumbers),
  };
  if (id === "arrival" || id === "exit") {
    return withTunnelChanged(document, id, move);
  }
  const placement = elementOf(document, id);
  refuseForbidden(placement, move);
  if (isCamera(placement)) {
    // A Camera can never be too near to what it looks at.
    return move.position === undefined ? document : withCameraChanged(document, placement.id, { position: move.position });
  }
  const isUpright = allowedChanges(placement).rotate === "vertical";
  return withPlacementTransformed(document, placement.id, { ...move, rotation: isUpright ? uprightTurn(move.rotation) : move.rotation });
}

function withTunnelChanged(document: ModDocument, name: TunnelName, { position, rotation, scale }: Move): ModDocument {
  if (document.kind !== "sublayer") {
    throw new Error("Only a sublayer has its own tunnels.");
  }
  if (scale !== undefined || isTilted(rotation)) {
    throw new Error("A tunnel is turned around the vertical only, never stretched.");
  }
  return withTunnelMoved(document, name, { position, direction: uprightTurn(rotation)?.[1] });
}

function refuseForbidden(placement: ModPlacement, { position, rotation, scale }: Move): void {
  const can = allowedChanges(placement);
  if (position !== undefined && !can.move) {
    throw new Error(`${placement.label} cannot be moved this way.`);
  }
  if (rotation !== undefined && can.rotate === "no") {
    throw new Error(`${placement.label} cannot be turned.`);
  }
  if (can.rotate === "vertical" && isTilted(rotation)) {
    throw new Error(`${placement.label} is turned around the vertical only: [0, y, 0].`);
  }
  if (scale !== undefined && !can.scale) {
    throw new Error(`${placement.label} cannot be stretched.`);
  }
}

function isTilted(rotation: Vector3 | undefined): boolean {
  return rotation !== undefined && (rotation[0] !== 0 || rotation[2] !== 0);
}

/** The same turn around the vertical, from 0 to 360 degrees. */
function uprightTurn(rotation: Vector3 | undefined): Vector3 | undefined {
  return rotation === undefined ? undefined : [0, ((rotation[1] % 360) + 360) % 360, 0];
}
