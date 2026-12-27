/**
 * The floors that the mods of a list make, one under the other.
 *
 * A sublayer goes under the last floor that has an exit tunnel. The modatory mod makes the first one.
 */

import type { BnzonPatch } from "./patchTypes.ts";
import { placeSublayer } from "./placeSublayer.ts";
import { type FloorAbove, floorAboveOf, isNoStack } from "./sublayer/floorAbove.ts";
import type { ExitStopper } from "./tunnels/exitTunnel.ts";

/** A patch that is ready to be applied. A sublayer is at its place. */
export interface PlacedPatch {
  readonly patch: BnzonPatch;
  readonly stopper: ExitStopper | null;
}

export class FloorStack {
  /** The floor that the next sublayer goes under. */
  #above: FloorAbove | null = null;
  /** The mod after which no sublayer can come, because it has no exit tunnel. */
  #endedBy: string | null = null;

  /** Places the patch of the next mod. `plugged`: its exit tunnel is closed, because no sublayer follows. */
  place(name: string, patch: BnzonPatch, plugged: boolean): PlacedPatch {
    if (patch.kind === "sublayer") {
      const placed = placeSublayer(patch, this.#floorFor(), plugged);
      this.#above = placed.floor;
      return { patch: placed.patch, stopper: placed.stopper };
    }
    if (isNoStack(patch) && this.#above !== null && patch.map === this.#above.map) {
      this.#above = null;
      this.#endedBy = name;
      return { patch, stopper: null };
    }
    const floor = floorAboveOf(patch);
    if (floor !== null) {
      this.#above = floor;
      this.#endedBy = null;
    }
    return { patch, stopper: null };
  }

  #floorFor(): FloorAbove {
    if (this.#above !== null) {
      return this.#above;
    }
    throw new Error(
      this.#endedBy === null
        ? "it is a sublayer mod, and no mod before it makes a floor with an exit tunnel to go under (the modatory mod does)."
        : `it is a sublayer mod, and it comes after "${this.#endedBy}", a No stack mod (a risky mod without a tunnel OUT): ` +
            `no sublayer mod goes under it. Move it before "${this.#endedBy}" in the list, or remove it.`,
    );
  }
}
