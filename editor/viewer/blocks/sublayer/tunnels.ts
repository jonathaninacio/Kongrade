/**
 * The tunnels of a mod: the tunnel IN, where the player comes in, and the tunnel OUT, that leads to the next floor.
 *
 * A sublayer has its own two tunnels. In a map of the game, the user can only add a tunnel OUT. A tunnel is always
 * flat: it can be moved, and turned around the vertical.
 */

import { mapVector, stepBetween, type Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement, SublayerDocument, Tunnel, TunnelName } from "../../document/modDocument.ts";
import { TUNNEL_IN_KEY, TUNNEL_IN_NAME, TUNNEL_OUT_KEY, TUNNEL_OUT_NAME } from "../blockKeys.ts";
import { floorBoxOf } from "./floorBoxes.ts";

/** The radius of every tunnel, in metres. */
export const TUNNEL_RADIUS = 15;

/** The tunnels of a new sublayer are this far from its middle, in metres. */
export const NEW_SUBLAYER_HALF_WIDTH = 60;
export const NEW_SUBLAYER_HALF_HEIGHT = 100;
/** The two tunnels of a new sublayer look the same way: from the arrival to the exit. */
export const NEW_SUBLAYER_DIRECTION = 270;

/** Which tunnel an element is. Null: it is something else. */
export function tunnelOfPlacement({ assetKey }: Pick<ModPlacement, "assetKey">): TunnelName | null {
  switch (assetKey) {
    case TUNNEL_IN_KEY:
      return "arrival";
    case TUNNEL_OUT_KEY:
      return "exit";
    default:
      return null;
  }
}

/** True when the mod has its tunnel OUT. It cannot have two of them. */
export function hasExitTunnel(document: ModDocument): boolean {
  return document.kind === "sublayer" || document.placements.some((placement) => tunnelOfPlacement(placement) === "exit");
}

export function newTunnelPlacement(name: TunnelName, position: Vector3): NewPlacement {
  const [assetKey, label] = name === "arrival" ? [TUNNEL_IN_KEY, TUNNEL_IN_NAME] : [TUNNEL_OUT_KEY, TUNNEL_OUT_NAME];
  return { assetKey, label, position, rotation: [0, NEW_SUBLAYER_DIRECTION, 0], scale: [1, 1, 1] };
}

/** The tunnel that an element of the mod makes. */
export function placementTunnel({ position, rotation }: Pick<ModPlacement, "position" | "rotation">): Tunnel {
  return { position, radius: TUNNEL_RADIUS, direction: rotation[1] };
}

/** What moves of a tunnel. What is not given stays as it is. */
type TunnelMove = { readonly [Name in "position" | "direction"]?: Tunnel[Name] | undefined };

/** The mod with one of its own tunnels moved or turned. A map of the game has none, so nothing changes for it. */
export function withTunnelMoved(document: ModDocument, name: TunnelName, { position, direction }: TunnelMove): ModDocument {
  if (document.kind !== "sublayer") {
    return document;
  }
  const tunnel = document[name];
  const moved = { ...document, [name]: { ...tunnel, position: position ?? tunnel.position, direction: direction ?? tunnel.direction } };
  return name === "exit" && position !== undefined ? withDeathZoneMoved(moved, stepBetween(tunnel.position, position)) : moved;
}

/** The death zone follows the tunnel OUT. Otherwise it could be above the tunnel, and nobody could go out. */
function withDeathZoneMoved(document: SublayerDocument, step: Vector3): SublayerDocument {
  const moved = (placement: ModPlacement): ModPlacement => ({ ...placement, position: mapVector(placement.position, (value, axis) => value + step[axis]) });
  return { ...document, placements: document.placements.map((placement) => (floorBoxOf(placement) === "deathZone" ? moved(placement) : placement)) };
}
