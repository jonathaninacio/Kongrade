/** The peg of an open exit tunnel. DK breaks it, and it digs the hole. */

import { dataNumber } from "../../formats/numbers.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { copyOfGameObject, type GameObject } from "../writtenCopies.ts";
import type { WrittenCopyObject, WrittenCopySwitch, WrittenOperation } from "../writtenOperations.ts";
import { vectorFields, type WrittenFields, writtenFloat, writtenPoint } from "../writtenValues.ts";
import { destinationOf, type ExitTunnel, heightOf, TUNNEL_RECIPE_STAGE } from "./exitTunnel.ts";
import { ROUND_AREA_METRES } from "./tunnelAreas.ts";
import { SINKHOLE_RADIUS } from "./tunnelPieces.ts";

/** The peg of the Rhinodrome's own exit, and how far it stands under the top of the ring. */
const PEG: GameObject = {
  map: TUNNEL_RECIPE_STAGE,
  list: "ObjectList",
  id: "27d5503a-516f-4673-9054-9654c6b82cc0",
  remove: ["Links.WriteClearMission", "Links.SaveDestroyedOn"],
};
const PEG_BELOW_TOP = 0.15;
/** The link of the peg to the saved switch that remembers it is broken. */
const PEG_BROKEN_LINK = "Links.SaveDestroyedOn";
/** The objects held in the peg's links that turn with it: the hole it digs, and two areas. */
const PEG_PARTS = ["Links.Sinkhole.0", "Links.VoidMaterialArea.0", "Links.VoidMaterialArea.1"] as const;

export function pegOperations(exit: ExitTunnel): WrittenOperation[] {
  return [pegSwitchCopy(exit), pegCopy(exit)];
}

const pegSwitchSeed = ({ seed }: ExitTunnel): string => `${seed}/peg-destroyed`;

/** The saved switch that remembers that the peg is broken. */
function pegSwitchCopy(exit: ExitTunnel): WrittenCopySwitch {
  return {
    operation: "copySwitch",
    map: TUNNEL_RECIPE_STAGE,
    fromMap: PEG.map,
    fromList: PEG.list,
    objectId: PEG.id,
    link: `${PEG_BROKEN_LINK}.0`,
    idSeed: pegSwitchSeed(exit),
    saveData: true,
    set: { comment: "MOD: Tunnel OUT peg destroyed (saved)" },
  };
}

/** The peg that DK breaks. It is turned with its back to the way the tunnel faces, as in the Rhinodrome. */
function pegCopy(exit: ExitTunnel): WrittenCopyObject {
  const { position, direction } = exit.tunnel;
  const [x, top, z] = position;
  const turn: Vector3 = [0, (direction + 180) % 360, 0];
  const turnedParts = PEG_PARTS.reduce<WrittenFields>((fields, part) => ({ ...fields, ...vectorFields(`${part}.Rotate`, turn) }), {});
  return {
    ...copyOfGameObject(PEG, destinationOf(exit), `${exit.seed}/peg`, writtenPoint([x, top - PEG_BELOW_TOP, z]), {
      comment: "MOD: Tunnel OUT peg (break it to dig the hole)",
      [PEG_BROKEN_LINK]: [{ $node: pegSwitchSeed(exit) }],
      ...vectorFields("Rotate", turn),
      ...turnedParts,
      // The hole that it digs goes down to the bottom of the tube.
      "Links.Sinkhole.0.Scale.X": writtenFloat(SINKHOLE_RADIUS / ROUND_AREA_METRES),
      "Links.Sinkhole.0.Scale.Y": writtenFloat(dataNumber(heightOf(exit) / ROUND_AREA_METRES + 1)),
      "Links.Sinkhole.0.Scale.Z": writtenFloat(SINKHOLE_RADIUS / ROUND_AREA_METRES),
    }),
    saveData: true,
  };
}
