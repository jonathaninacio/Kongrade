/**
 * The AI's `go_to`: the environment menu, the mode buttons and the Render button.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { askedPlace } from "../../viewer/aiActions/goTo.ts";
import { setEnvironment, setMode } from "../window/actions.ts";
import { showEnvironment } from "../window/pageElements.ts";
import { setGameRenderShown } from "../window/renderOptions.ts";
import { windowState } from "../window/windowState.ts";

export function goTo(input: JsonObject): JsonObject {
  const place = askedPlace(input);
  const environment = place.environment ?? windowState.environment;
  if (place.mode !== null && environment !== "view" && environment !== "create") {
    throw new Error("Only View and Create have modes.");
  }
  if (place.environment !== null) {
    showEnvironment(place.environment);
    setEnvironment(place.environment);
  }
  if (place.mode !== null) {
    setMode(place.mode);
  }
  if (place.render !== null && place.render !== windowState.gameRenderShown) {
    setGameRenderShown(place.render);
  }
  return { environment: windowState.environment, mode: windowState.currentMode, render: windowState.gameRenderShown };
}
