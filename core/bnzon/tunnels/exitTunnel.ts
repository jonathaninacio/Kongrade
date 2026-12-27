/** The exit tunnel of a mod, as the files of this folder receive it. */

import type { TubeTop } from "../../voxel/pieces/groundInTube.ts";
import type { PatchTunnel } from "../patchTypes.ts";
import type { AddVoxelPieceOperation } from "../voxelPieceTypes.ts";
import type { CopyDestination } from "../writtenOperations.ts";

/** The map whose tunnels the patcher knows how to make: the Rhinodrome. */
export const TUNNEL_RECIPE_STAGE = "RaceLevelStage";
/** How deep the tunnel of the Rhinodrome goes: under the death zone at the bottom of its map. */
export const RHINODROME_EXIT_BOTTOM = -600;

/** The exit tunnel to make. */
export interface ExitTunnel {
  readonly tunnel: PatchTunnel;
  readonly scenarios: readonly number[];
  /** The start of the seeds of its objects. */
  readonly seed: string;
  /** The start of the names of its pieces. */
  readonly pieceName: string;
  /** How deep its tube goes. */
  readonly bottom: number;
  /** True for the first tunnel of the level: it adds the material and the mood that all the tunnels use. */
  readonly isFirst: boolean;
}

/** What closes an open exit when no ground is on its hole: where that ground is looked for, and the piece to add. */
export interface ExitStopper {
  readonly tube: TubeTop;
  readonly piece: AddVoxelPieceOperation;
}

export const destinationOf = ({ scenarios }: ExitTunnel): CopyDestination => ({ toMap: TUNNEL_RECIPE_STAGE, scenarios });
export const heightOf = ({ tunnel, bottom }: ExitTunnel): number => tunnel.position[1] - bottom;
