/**
 * What the export of a mod needs, and what it gives.
 */

import type { CapturedElement, CatalogueAsset } from "../catalogue/capturedAsset.ts";
import type { ModPlacement } from "../document/modDocument.ts";

/** The asset that an element of the mod is a copy of. Undefined when the mod no longer has it. */
export type AssetOfPlacement = (placement: ModPlacement) => CatalogueAsset | undefined;

/**
 * The palette that gives an element its materials, by the game's name for it. It is the palette of the map that the
 * element was captured in. Undefined when it is not known: the patcher then keeps the one of the model.
 */
export type PaletteOfAsset = (asset: CatalogueAsset, element: CapturedElement) => string | undefined;

/** The versions that a patch names. Null when they are not known, because the recomp's folder is not chosen yet. */
export interface AppVersions {
  readonly recompVersion: string | null;
  readonly gameVersion: string | null;
}

/** Something of the mod that the patch leaves out, and how many of them there are. The Export page says it. */
export type PendingPart = {
  readonly part: "switches" | "dialogues" | "tunnels" | "missing" | "cameras";
  readonly count: number;
};

/**
 * What keeps the mod from being exported. `labels` names the elements to change:
 *   - "versions": the version of the game or of the recomp is not known;
 *   - "details": the mod has no name or no author;
 *   - "appearsThenDisappears": a script brings a character, and a script makes it leave. The game cannot do both;
 *   - "bananaLines": a character gives a banana, but one of its three lines is not written;
 *   - "unknownCodes": a text holds a [[…]] mark that the game does not know.
 */
export type ModPatchBlocker =
  | { readonly kind: "versions" }
  | { readonly kind: "details" }
  | { readonly kind: "appearsThenDisappears" | "bananaLines" | "unknownCodes"; readonly labels: readonly string[] };

/** A mod as its patch. */
export interface ModPatch {
  readonly text: string;
  /** The files that go with the text in the package, by their path in its "assets" folder. */
  readonly assets: ReadonlyMap<string, Uint8Array>;
  readonly pending: readonly PendingPart[];
  /** Null when the mod can be exported. */
  readonly blocker: ModPatchBlocker | null;
}
