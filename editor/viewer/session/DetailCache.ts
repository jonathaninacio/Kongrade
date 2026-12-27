/**
 * Keeps the meshes that were already made. The user can change the level of detail: all the meshes are then made again.
 */

import { remember } from "../../../core/remember.ts";

export class DetailCache<Mesh extends object> {
  readonly #meshes = new Map<string, Mesh>();
  #maxSamples: number | null = null;

  /** `maxSamples` is the level of detail: the largest number of samples that a material can have. */
  get(name: string, maxSamples: number, make: () => Mesh): Mesh {
    if (maxSamples !== this.#maxSamples) {
      this.#meshes.clear();
      this.#maxSamples = maxSamples;
    }
    return remember(this.#meshes, name, make);
  }
}
