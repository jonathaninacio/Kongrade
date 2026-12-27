/**
 * Reads which page of the window the AI wants to go to.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { oneOf, ownFieldsOf, readYesOrNo } from "../../../core/formats/jsonReaders.ts";
import { EDIT_MODES, type EditMode } from "../gameMap/editModes.ts";
import { type Environment, ENVIRONMENTS } from "../screen/environments.ts";

/** What is null stays as it is. */
export interface AskedPlace {
  readonly environment: Environment | null;
  readonly mode: EditMode | null;
  /** Whether the textures of the game show. */
  readonly render: boolean | null;
}

export function askedPlace(given: JsonObject): AskedPlace {
  const { readIfGiven } = ownFieldsOf(given);
  const place: AskedPlace = {
    environment: readIfGiven("environment", oneOf(ENVIRONMENTS)) ?? null,
    mode: readIfGiven("mode", oneOf(EDIT_MODES)) ?? null,
    render: readIfGiven("render", readYesOrNo) ?? null,
  };
  if (place.environment === null && place.mode === null && place.render === null) {
    throw new Error("Give environment, mode or render.");
  }
  return place;
}
