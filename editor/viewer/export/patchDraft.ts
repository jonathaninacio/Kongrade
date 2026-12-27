/**
 * What the parts of the export share while they make the patch of a mod.
 */

import type { ChangedMap, CopyDestination } from "../../../core/bnzon/writtenOperations.ts";
import type { WrittenPoint } from "../../../core/bnzon/writtenValues.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { RainfallPaint } from "../../../core/voxel/rain/rainfallAreas.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { EMPTY_MOD_INFO } from "../document/modInfo.ts";
import { modRains, orderedModRains } from "../rain/rainOrder.ts";
import { modIdNamespace } from "./exportNames.ts";
import type { AssetOfPlacement, PaletteOfAsset } from "./exportTypes.ts";
import { type PlacementsByKind, placementsByKind } from "./placementKinds.ts";
import { roundedPoint } from "./writtenPlaces.ts";

export class PatchDraft {
  readonly document: ModDocument;
  readonly paletteOf: PaletteOfAsset;
  readonly placements: PlacementsByKind;
  readonly isSublayer: boolean;
  /** Every Id that the mod adds to the game is made from this text. */
  readonly namespace: string;
  /** What an operation says of the map it changes. In a sublayer it says nothing, because the patcher knows it. */
  readonly map: ChangedMap;
  readonly toMap: CopyDestination;
  /** The rains of the mod, in the order they are painted. */
  readonly rains: readonly RainfallPaint[];
  /** The files that the map must load. */
  readonly preload = new Set<string>();
  /** The files that go with the patch in the package, by their path. */
  readonly assets = new Map<string, Uint8Array>();
  readonly #origin: Vector3;

  constructor(document: ModDocument, assetOf: AssetOfPlacement, paletteOf: PaletteOfAsset) {
    this.document = document;
    this.paletteOf = paletteOf;
    this.placements = placementsByKind(document);
    this.namespace = modIdNamespace(document.info ?? EMPTY_MOD_INFO);
    this.rains = orderedModRains(modRains(document.placements, assetOf));
    if (document.kind === "sublayer") {
      this.isSublayer = true;
      this.map = {};
      this.toMap = {};
      // The places are written from the arrival tunnel, because the patcher moves the whole sublayer.
      this.#origin = document.arrival.position;
    } else {
      this.isSublayer = false;
      this.map = { map: document.stage };
      this.toMap = { toMap: document.stage };
      this.#origin = [0, 0, 0];
    }
  }

  /** A place of the mod, from the origin of the patch. */
  readonly relative = ([x, y, z]: Vector3): Vector3 => [x - this.#origin[0], y - this.#origin[1], z - this.#origin[2]];

  /** The same, as the patch writes it. */
  readonly point = (place: Vector3): WrittenPoint => roundedPoint(this.relative(place));

  needsLoaded(files: Iterable<string>): void {
    for (const file of files) {
      this.preload.add(file);
    }
  }
}
