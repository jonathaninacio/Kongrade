/**
 * Makes a new mod, with the elements that it needs from the start.
 */

import { withIntroCamera, withReturnCamera } from "../blocks/cameras/movingCameras.ts";
import { withFloorBoxes } from "../blocks/sublayer/floorBoxes.ts";
import { newReturnCannon } from "../blocks/sublayer/sublayerParts.ts";
import { NEW_SUBLAYER_DIRECTION, NEW_SUBLAYER_HALF_HEIGHT, NEW_SUBLAYER_HALF_WIDTH, TUNNEL_RADIUS } from "../blocks/sublayer/tunnels.ts";
import { withWorldLimit } from "../blocks/sublayer/worldLimit.ts";
import { newWorldResetBlock } from "../mood/worldMood.ts";
import type { GameLayerDocument, SublayerDocument } from "./modDocument.ts";

/** A mod that changes a part of a map of the game. Nothing is changed yet. */
export function newGameLayer(stage: string, scenario: number, sublayer: number | null): GameLayerDocument {
  return { id: crypto.randomUUID(), kind: "gameLayer", stage, scenario, sublayer, placements: [], switches: [] };
}

/** A new sublayer: two tunnels, and between them a cannon to go back up and the block of the mood. */
export function newSublayer(): SublayerDocument {
  return withNeededParts({
    id: crypto.randomUUID(),
    kind: "sublayer",
    arrival: { position: [NEW_SUBLAYER_HALF_WIDTH, NEW_SUBLAYER_HALF_HEIGHT, 0], radius: TUNNEL_RADIUS, direction: NEW_SUBLAYER_DIRECTION },
    exit: { position: [-NEW_SUBLAYER_HALF_WIDTH, -NEW_SUBLAYER_HALF_HEIGHT, 0], radius: TUNNEL_RADIUS, direction: NEW_SUBLAYER_DIRECTION },
    placements: [
      { ...newReturnCannon([0, 0, 0]), id: "p1", pinned: true },
      { ...newWorldResetBlock([0, 0, 0], "sublayer"), id: "p2", pinned: true },
    ],
    switches: [],
  });
}

/**
 * The sublayer with all the elements that a sublayer must have. An older session can miss some of them. Its world limit
 * then goes around everything that the sublayer has, so that the player can still go everywhere.
 */
export function withNeededParts(document: SublayerDocument, isOldSession = false): SublayerDocument {
  return withWorldLimit(withReturnCamera(withIntroCamera(withFloorBoxes(document))), isOldSession);
}
