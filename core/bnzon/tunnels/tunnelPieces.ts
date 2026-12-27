/**
 * The pieces of stone of an exit tunnel: its tube, the plug that closes it, and the disc that closes a hole without
 * ground.
 */

import type { TubeTop } from "../../voxel/pieces/groundInTube.ts";
import type { PatchTunnel } from "../patchTypes.ts";
import type { WrittenAddVoxelPiece, WrittenCylinder, WrittenOperation } from "../writtenOperations.ts";
import { writtenInteger, writtenPoint } from "../writtenValues.ts";
import { type ExitTunnel, heightOf, TUNNEL_RECIPE_STAGE } from "./exitTunnel.ts";

const STONE = "BaseRock_Type_00";
const SEAL = "Seal_Type_00";
/** The two layers of the tube, in metres: stone inside, and the game's "Seal" material around it. */
export const STONE_THICKNESS = 1.6;
export const SEAL_THICKNESS = 1.6;
/** The tube is made of several pieces: one alone would be higher than a piece can be (about 340 m). */
const SEGMENTS = 3;
/** A piece is built around this point of its own frame, on X and on Z. */
const PIECE_AXIS = 32;
/** Above the pieces of the map, so that the tube goes through them. */
const TUBE_PRIORITY = 2;
const PIECE_TYPE = "MapObjDefault80cm";
const PLUG_HEIGHT = 8;
/** Where the ground of the hole is looked for: in the hole that the peg digs, this deep under the ring. */
export const SINKHOLE_RADIUS = 14;
const GROUND_DEPTH = 8;
/**
 * The disc of stone that closes a hole without ground. It is wider than the ring by `wider` metres. A disc that fits in
 * the tube stays closed when the peg breaks, and a disc as wide as the tube opens with ugly edges.
 */
const STOPPER = { wider: 7, height: 6, cellSize: 1, partsType: "MapObjDefault" } as const;
/** How far inside its box a solid starts, in metres, as in a Write block of the editor. */
const PIECE_MARGIN = 0.01;

/** The Seal material, which the Rhinodrome does not have. Only the first tunnel adds it to its materials. */
const SEAL_MATERIAL: WrittenOperation = {
  operation: "setDataValue",
  file: "Voxel/VoxelMaterialPreset.alsarc.zs",
  member: "RaceLevel00.al__VoxelMaterialPreset.bgyml",
  field: "Seal",
  isNew: true,
  value: "Work/Voxel/VoxelMaterialNatureList/SealDefault.al__VoxelMaterialNatureList.gyml",
};

/** The hollow tube, from its bottom to the ring. The first tunnel also brings the material of its outer layer. */
export function tubeOperations(exit: ExitTunnel): WrittenOperation[] {
  const { radius } = exit.tunnel;
  const stoneRadius = radius + STONE_THICKNESS;
  const height = heightOf(exit) / SEGMENTS;
  const pieces = Array.from({ length: SEGMENTS }, (_, index) =>
    tunnelPiece(exit, exit.bottom + index * height, {
      name: `${exit.pieceName}${index}`,
      idSeed: `${exit.seed}/tube-${index}`,
      comment: `MOD: Tunnel OUT ${index + 1}/${SEGMENTS} (hollow: stone inside, Seal outside)`,
      shapes: [
        cylinder({ height, radius: stoneRadius, innerRadius: radius }, STONE),
        cylinder({ height, radius: stoneRadius + SEAL_THICKNESS, innerRadius: stoneRadius }, SEAL),
      ],
    }),
  );
  return exit.isFirst ? [...pieces, SEAL_MATERIAL] : pieces;
}

/** The stone that closes the top of the tube, at the height of its ring. */
export function plugOperation(exit: ExitTunnel): WrittenOperation {
  const { position, radius } = exit.tunnel;
  return tunnelPiece(exit, position[1] - PLUG_HEIGHT, {
    name: `${exit.pieceName}Plug`,
    idSeed: `${exit.seed}/plug`,
    comment: "MOD: Tunnel OUT plug (the last mod of the list: closed)",
    shapes: [cylinder({ height: PLUG_HEIGHT, radius }, STONE)],
  });
}

/** Where the top of the hole is looked at, to know if it has some ground. */
export function exitTubeTop(tunnel: PatchTunnel): TubeTop {
  return { position: tunnel.position, radius: SINKHOLE_RADIUS, depth: GROUND_DEPTH };
}

/**
 * The disc of stone that closes a hole without ground. Its top is at the height of the ring.
 *
 * It does not share the Id of the plug. The save keeps the holes of a piece by its Id, and a mod can have the plug one
 * day and this disc another day.
 */
export function stopperOperation({ tunnel, scenarios, seed, pieceName }: ExitTunnel): WrittenAddVoxelPiece {
  const [x, top, z] = tunnel.position;
  const radius = tunnel.radius + STOPPER.wider;
  return {
    operation: "addVoxelPiece",
    map: TUNNEL_RECIPE_STAGE,
    scenarios,
    name: `${pieceName}Stopper`,
    partsType: STOPPER.partsType,
    position: writtenPoint([x - radius - PIECE_MARGIN, top - STOPPER.height - PIECE_MARGIN, z - radius - PIECE_MARGIN]),
    idSeed: `${seed}/stopper`,
    comment: "MOD: Tunnel OUT stopper (no ground in the ring: the peg digs through it)",
    palette: "RaceLevel00",
    solids: {
      solids: [
        {
          form: "cylinder",
          effect: "write",
          center: writtenPoint([radius + PIECE_MARGIN, STOPPER.height / 2 + PIECE_MARGIN, radius + PIECE_MARGIN]),
          size: writtenPoint([2 * radius, STOPPER.height, 2 * radius]),
          rotation: writtenPoint([0, 0, 0]),
          material: STONE,
        },
      ],
      rotation: writtenPoint([0, 0, 0]),
      scale: writtenPoint([1, 1, 1]),
      cellSize: STOPPER.cellSize,
      rainfalls: [],
    },
  };
}

/** A piece around the axis of the tunnel, with its bottom at the height `y`. */
function tunnelPiece(
  exit: ExitTunnel,
  y: number,
  piece: Pick<WrittenAddVoxelPiece, "name" | "idSeed" | "comment" | "shapes">,
): WrittenAddVoxelPiece {
  const [x, , z] = exit.tunnel.position;
  return {
    operation: "addVoxelPiece",
    map: TUNNEL_RECIPE_STAGE,
    scenarios: exit.scenarios,
    partsType: PIECE_TYPE,
    position: writtenPoint([x - PIECE_AXIS, y, z - PIECE_AXIS]),
    rotationY: 0,
    set: { Priority: writtenInteger(TUBE_PRIORITY) },
    ...piece,
  };
}

/** A cylinder of a piece, from the bottom of that piece. */
function cylinder(size: Pick<WrittenCylinder, "height" | "radius" | "innerRadius">, material: string): WrittenCylinder {
  return { shape: "cylinder", centerX: PIECE_AXIS, centerZ: PIECE_AXIS, baseY: 0, ...size, material };
}
