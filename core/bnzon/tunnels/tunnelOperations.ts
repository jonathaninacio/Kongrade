/**
 * The exit tunnel of a mod: the hole that leads to the sublayer below.
 *
 * A patch only says where the tunnel opens and which way it faces. Kongrade Patcher makes it at installation, and this
 * folder writes the operations for that. Two kinds of mods have one: a change to the Rhinodrome, and a sublayer
 * (core/bnzon/placeSublayer.ts).
 *
 * The tunnel is a hollow tube of stone. What closes or opens it depends on the mods around:
 *   - when a mod follows in the patcher's list, a peg stands on the hole. DK breaks the peg, and it digs the hole. In
 *     the tube, two areas keep DK in the middle and away from the death zones, and a third one makes it dark;
 *   - when no mod follows, a plug of stone closes the tube;
 *   - when a mod follows but there is no ground on the hole, a disc of stone goes on it, for the peg to dig through
 *     (`stopperOperation`, in tunnelPieces.ts). It is only for this case: over some ground, it spoils the look of the
 *     entrance.
 *
 * The pieces were tested in the game, for the Rhinodrome. The operations go through `parseBnzon`, like those of any
 * patch.
 */

import type { BnzonOperation } from "../bnzonTypes.ts";
import { checkedOperations } from "../checkedOperations.ts";
import { namespaceMark } from "../namespaceMark.ts";
import type { BnzonPatch } from "../patchTypes.ts";
import type { WrittenOperation } from "../writtenOperations.ts";
import { type ExitTunnel, RHINODROME_EXIT_BOTTOM, TUNNEL_RECIPE_STAGE } from "./exitTunnel.ts";
import { areaOperations } from "./tunnelAreas.ts";
import { pegOperations } from "./tunnelPeg.ts";
import { plugOperation, tubeOperations } from "./tunnelPieces.ts";

/** The operations that make an exit tunnel: closed by a plug, or open with its peg. */
export function exitOperations(exit: ExitTunnel, plugged: boolean): WrittenOperation[] {
  const tube = tubeOperations(exit);
  return plugged ? [...tube, plugOperation(exit)] : [...tube, ...pegOperations(exit), ...areaOperations(exit)];
}

/** The start of the names of the pieces of a mod's exit tunnel. */
export function exitPieceName(patch: Pick<BnzonPatch, "idNamespace">): string {
  return `Kg${namespaceMark(patch.idNamespace)}_TunnelOut`;
}

/**
 * The operations that make the tunnel that a change of the game's map declares, or none when it declares no tunnel.
 * Stops with an error for a tunnel that the patcher does not know how to make.
 */
export function tunnelOperations(patch: BnzonPatch, plugged: boolean): readonly BnzonOperation[] {
  const { arrival, exit } = patch.tunnels;
  if (arrival === null && exit === null) {
    return [];
  }
  if (patch.kind === "sublayer") {
    throw new Error(`"${patch.name}" is a sublayer mod: its tunnels are made when it is placed under the floor above (core/bnzon/placeSublayer.ts).`);
  }
  if (arrival !== null || exit === null) {
    throw new Error(`"${patch.name}" declares an arrival tunnel in a game map: the patcher has no recipe for it yet.`);
  }
  if (patch.map !== TUNNEL_RECIPE_STAGE) {
    throw new Error(`"${patch.name}" declares an exit tunnel in ${patch.map}: the patcher only makes the Rhinodrome's (${TUNNEL_RECIPE_STAGE}) yet.`);
  }
  const tunnel: ExitTunnel = {
    tunnel: exit,
    scenarios: patch.scenarios,
    seed: "tunnel-out",
    pieceName: exitPieceName(patch),
    bottom: RHINODROME_EXIT_BOTTOM,
    isFirst: true,
  };
  return checkedOperations(patch, { map: patch.map, scenario: patch.scenario }, exitOperations(tunnel, plugged));
}
