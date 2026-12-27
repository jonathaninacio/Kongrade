/**
 * A package: the patch of a mod, with the files and the picture that go with it. It becomes a .bnzmap file, which
 * players share and install.
 */

import { writeBnzmap } from "../../../core/bnzmap/bnzmapPackage.ts";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";

export interface ExportPackage {
  readonly patchText: string;
  /** The files of the author, by their path in the folder "assets". */
  readonly assets: ReadonlyMap<string, Uint8Array>;
  /** The picture of the sublayer, in the format PNG. */
  readonly preview?: Uint8Array | undefined;
}

export function exportPackageBytes({ patchText, assets, preview }: ExportPackage): Uint8Array {
  return writeBnzmap(patchText, assets, preview ?? null);
}

/** The name of the file of a package: the name of its mod, without the characters that a file cannot have. */
export function packageFileName({ patchText }: ExportPackage): string {
  return `${parseBnzon(patchText).name.replace(/[^0-9A-Za-z _.-]/g, "_")}.bnzmap`;
}
