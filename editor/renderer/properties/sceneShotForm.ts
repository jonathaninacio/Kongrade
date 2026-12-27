/**
 * The fields of a camera that shows for a while: which Camera of the mod, and when the view comes back.
 *
 * The Camera card of the Script environment and the Dialogue tab of a character show the same fields.
 */

import { shownNumber } from "../../../core/formats/numbers.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { camerasOf } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { SCENE_BACKS, SCENE_SECONDS_LIMITS, sceneSeconds, type SceneShot } from "../../viewer/blocks/cameras/sceneShot.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { inShownOrder } from "../../viewer/lists/elementOrder.ts";
import { text } from "../strings.ts";
import { choiceButtons, menu, readNumber } from "./controls.ts";

/** The menu of the Cameras of the mod. A Camera that was deleted shows as if none was chosen. */
export function cameraMenu(document: ModDocument | null, shot: SceneShot, className: string, choose: (camera: string) => void): HTMLSelectElement {
  const words = text.sceneShot;
  const cameras = document === null ? [] : inShownOrder(document, () => undefined, camerasOf(document));
  const choices = [["", cameras.length === 0 ? words.noCamera : words.choose] as const, ...cameras.map(({ id, label }) => [id, label] as const)];
  const chosen = cameras.some(({ id }) => id === shot.camera) ? shot.camera : "";
  const list = menu(choices, chosen, choose, className);
  list.setAttribute("aria-label", words.camera);
  return list;
}

/**
 * When the view comes back: some seconds after the script, or some seconds after it started. `onScreen` is how long the
 * Camera shows in all, in seconds. It is null when that is not known.
 */
export function comesBackForm(shot: SceneShot, onScreen: number | null, change: (next: SceneShot) => void): HTMLDivElement {
  const words = text.sceneShot;
  const isAfterScript = shot.back === "script";
  const later = onScreen === null ? words.later : words.laterOnScreen(shownNumber(onScreen));
  const line = makeElement("p", "", "scene-seconds");
  line.append(secondsField(shot, change), makeElement("span", isAfterScript ? later : words.unit));
  const choices = SCENE_BACKS.map((back) => ({ value: back, name: words.backs[back] }));
  const box = makeElement("div");
  box.append(choiceButtons(choices, shot.back, (back) => change({ ...shot, back }), words.back), line);
  return box;
}

/** The seconds of the choice made. Each of the two choices keeps its own. */
function secondsField(shot: SceneShot, change: (next: SceneShot) => void): HTMLInputElement {
  const isAfterScript = shot.back === "script";
  const kept = isAfterScript ? shot.later : shot.time;
  const [low, high] = SCENE_SECONDS_LIMITS;
  const field = makeElement("input");
  field.type = "number";
  field.min = String(low);
  field.max = String(high);
  field.step = "0.5";
  field.value = String(kept);
  field.setAttribute("aria-label", text.sceneShot.seconds);
  field.addEventListener("change", () => {
    const read = readNumber(field);
    const seconds = read === null ? null : sceneSeconds(read);
    if (seconds === null || seconds === kept) {
      field.value = String(kept);
    } else {
      change(isAfterScript ? { ...shot, later: seconds } : { ...shot, time: seconds });
    }
  });
  return field;
}
