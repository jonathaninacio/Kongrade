/**
 * Reads the 3D models of the blocks of a patch, from the files of its package.
 */

import { readStl } from "../../formats/stl.ts";
import type { Solid } from "./solidTypes.ts";

/** A block as a patch gives it. The parts of a model are files. */
export type WrittenSolid = Omit<Solid, "mesh"> & { readonly model?: readonly { readonly file: string; readonly material: string }[] | undefined };

/** The blocks with the triangles of their models. `assets` has the files of the package by name. */
export function solidsWithMeshes(written: readonly WrittenSolid[], assets: ReadonlyMap<string, Uint8Array>, pieceName: string): Solid[] {
  const readModel = (file: string): Float32Array => {
    const bytes = assets.get(file);
    if (bytes === undefined) {
      throw new Error(`the package has no asset "${file}" for piece "${pieceName}".`);
    }
    return readStl(bytes);
  };
  return written.map(({ model, ...solid }) =>
    (model === undefined ? solid : { ...solid, mesh: model.map(({ file, material }) => ({ triangles: readModel(file), material })) }));
}
