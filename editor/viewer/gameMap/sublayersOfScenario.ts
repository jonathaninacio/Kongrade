/**
 * Finds the sublayers of a map that is not open.
 */

import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import { placementOf, textIn, writtenFieldsOf } from "./objectFields.ts";
import { placedObjectsOf } from "./sceneObjects.ts";
import { type Sublayer, SUBLAYER_AREA, sublayersOf } from "./sublayers.ts";

/**
 * The sublayers of a scenario, as the game writes it. Only its areas are read, so it is much faster than to open the
 * map.
 */
export function sublayersOfScenario(scenario: BymlHash): Sublayer[] {
  const areas = placedObjectsOf(scenario).filter(({ object }) => textIn(object, "ParameterClassName") === SUBLAYER_AREA);
  return sublayersOf(areas.map(({ list, object }) => ({
    list,
    className: SUBLAYER_AREA,
    pieceGeometry: null,
    ...placementOf(object),
    fields: writtenFieldsOf(object),
  })));
}
