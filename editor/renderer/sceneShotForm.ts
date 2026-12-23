/**
 * The fields of a camera shown for a while (editor/viewer/sceneShot.ts; DESIGN.md "Camera card", "Dialogue scene"): which
 * Camera of the mod, and when the view comes back. The Script environment's Camera card and an NPC's Dialogue tab show
 * the same ones, for the same setting.
 */

import { shownNumber } from "../../core/formats/numbers.ts";
import { camerasOf } from "../viewer/cameraBlock.ts";
import { inShownOrder } from "../viewer/elementOrder.ts";
import type { ModDocument } from "../viewer/modDocument.ts";
import { SCENE_BACKS, SCENE_SECONDS_LIMITS, sceneSeconds, type SceneShot } from "../viewer/sceneShot.ts";
import { text } from "./strings.ts";

/** The menu of the mod's Cameras (one that is gone shows as none chosen). */
export function cameraMenu(document: ModDocument | null, shot: SceneShot, className: string, choose: (camera: string) => void): HTMLSelectElement {
  const words = text.sceneShot;
  const menu = window.document.createElement("select");
  menu.className = className;
  const cameras = document === null ? [] : inShownOrder(document, () => undefined, camerasOf(document));
  menu.append(new Option(cameras.length === 0 ? words.noCamera : words.choose, ""), ...cameras.map((camera) => new Option(camera.label, camera.id)));
  menu.value = cameras.some((camera) => camera.id === shot.camera) ? shot.camera : "";
  menu.setAttribute("aria-label", words.camera);
  menu.addEventListener("change", () => choose(menu.value));
  return menu;
}

/** "After the script" or "After a time", its seconds under it; `onScreen`: the seconds in all, said beside them. */
export function comesBackForm(shot: SceneShot, onScreen: number | null, change: (next: SceneShot) => void): HTMLDivElement {
  const words = text.sceneShot;
  const box = window.document.createElement("div");
  const choice = window.document.createElement("nav");
  choice.className = "choices";
  choice.setAttribute("aria-label", words.back);
  for (const back of SCENE_BACKS) {
    const button = window.document.createElement("button");
    button.type = "button";
    button.textContent = words.backs[back];
    button.setAttribute("aria-pressed", String(shot.back === back));
    button.addEventListener("click", () => change({ ...shot, back }));
    choice.append(button);
  }
  const line = window.document.createElement("p");
  line.className = "scene-seconds";
  const seconds = window.document.createElement("input");
  const kept = shot.back === "script" ? shot.later : shot.time;
  seconds.type = "number";
  [seconds.min, seconds.max] = SCENE_SECONDS_LIMITS.map(String) as [string, string];
  seconds.step = "0.5";
  seconds.value = String(kept);
  seconds.setAttribute("aria-label", words.seconds);
  seconds.addEventListener("change", () => {
    const read = seconds.value === "" ? null : sceneSeconds(Number(seconds.value));
    if (read === null || read === kept) {
      seconds.value = String(kept);
      return;
    }
    change(shot.back === "script" ? { ...shot, later: read } : { ...shot, time: read });
  });
  const unit = window.document.createElement("span");
  unit.textContent = shot.back === "script" ? (onScreen === null ? words.later : words.laterOnScreen(shownNumber(onScreen))) : words.unit;
  line.append(seconds, unit);
  box.append(choice, line);
  return box;
}
