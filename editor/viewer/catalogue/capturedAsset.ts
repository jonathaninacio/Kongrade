/**
 * An asset of the catalogue: an element of a map of the game that the user captured, to use it in a mod.
 *
 * An asset holds no file of the game. It holds what the map says of the element, where the element comes from, and what
 * it needs to work in another map.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import type { CapturedResources } from "../gameMap/captureResourceTypes.ts";
import type { SceneLink } from "../gameMap/mapTypes.ts";

/** An element as its map has it. The turn is in degrees. */
export interface CapturedElement extends Placement {
  readonly id: string;
  /** The list of the map that the element is in. */
  readonly list: string;
  readonly className: string;
  readonly unitName: string;
  readonly label: string;
  readonly modelName: string | null;
  readonly links: readonly SceneLink[];
  readonly fields: JsonObject;
}

/**
 * The picture of a card. It has several views of the asset, side by side, that turn around it. The card shows the first
 * one when it does not move.
 */
export interface AssetPicture {
  /** A data URL, in the format webp or png. */
  readonly image: string;
  readonly frames: number;
}

/** The target of a link that is in no list of the map: only the link holds it. */
export interface LinkedTarget {
  readonly id: string;
  readonly unitName: string;
  readonly className: string;
  readonly label: string;
  /** The name of the link that holds it. */
  readonly link: string;
}

/**
 * What the links of some elements lead to. The links of the targets are followed too, and so on. Without the targets
 * that an element needs, the game can crash.
 */
export interface FollowedLinks {
  /** The targets that are elements of the map. The list is empty when the element was captured alone. */
  readonly dependencies: readonly CapturedElement[];
  readonly linkedTargets: readonly LinkedTarget[];
  /** The ids of the switches that the links read or write. */
  readonly switches: readonly string[];
  /** The ids of the targets that the map does not have. */
  readonly missingTargets: readonly string[];
}

export interface CatalogueAsset extends FollowedLinks {
  /** See `assetKey`. */
  readonly key: string;
  /** The map it comes from. */
  readonly stage: string;
  readonly scenario: number;
  readonly element: CapturedElement;
  /** The other elements, when several were captured together. They keep their places around `element`. */
  readonly parts: readonly CapturedElement[];
  /** False when the user captured the element alone. */
  readonly withDependencies: boolean;
  /** Null when the asset has no picture. */
  readonly picture: AssetPicture | null;
  /** Null when an older version of the editor captured the asset. */
  readonly resources: CapturedResources | null;
  /**
   * The element and its dependencies as the map writes them, by id. Null when an older version of the editor captured
   * the asset.
   */
  readonly objects: JsonObject | null;
  /** The date and the time, in the ISO format. */
  readonly capturedAt: string;
  /** The category that the user filed it under. Null when there is none. */
  readonly category: string | null;
  /**
   * The names of the links that its copies do not have. Only a character of the game has some, so that its copies
   * change nothing in the game.
   */
  readonly leftOutLinks?: readonly string[];
}

/** The copy that a mod keeps. It has no picture and no category, because they belong to the catalogue. */
export function modAsset(asset: CatalogueAsset): CatalogueAsset {
  return { ...asset, picture: null, category: null };
}
