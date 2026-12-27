/**
 * The properties of the two cameras that move: the one of the intro, and the one that shows when DK comes back.
 */

import { shownNumbers } from "../../../core/formats/numbers.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import {
  DEFAULT_INTRO_CAMERAS,
  INTRO_DURATION_LIMITS,
  introCamerasOf,
  type IntroPart,
  isIntroCamera,
  isReturnCamera,
  showsIntroView,
  withIntroCameras,
  withReturnCameraSame,
} from "../../viewer/blocks/cameras/movingCameras.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { cameraSections } from "./cameraDetails.ts";
import { controlLine, controlLines, factList, lineEnd, mutedText, numberField, tickBox } from "./controls.ts";
import { partButtons } from "./partButtons.ts";

export function showIntroCameraDetails(placement: ModPlacement): void {
  if (!isReturnCamera(placement)) {
    createDetails.append(mutedText(text.createInfo.introCameraHelp), ...movingCameraSections(placement));
    return;
  }
  const intro = showsIntroView(placement) ? modState.modDocument?.placements.find(isIntroCamera) : undefined;
  createDetails.append(
    mutedText(text.createInfo.returnCameraHelp),
    sameAsIntroBox(placement),
    ...(intro === undefined ? movingCameraSections(placement) : movingCameraSections(intro).map(greyed)),
  );
}

/**
 * The return camera can show the same view as the intro. Its Properties then show those of the intro camera, greyed.
 */
function sameAsIntroBox(placement: ModPlacement): HTMLElement {
  const words = text.createInfo;
  const box = { name: words.sameAsIntro, help: words.sameAsIntroHelp, isTicked: showsIntroView(placement), className: "barrel-check", id: "same-as-intro" };
  return tickBox(box, (isSame) => changeMod((mod) => withReturnCameraSame(mod, placement.id, isSame)));
}

function greyed(section: HTMLElement): HTMLElement {
  section.classList.add("same-as-intro");
  for (const control of [section, ...section.querySelectorAll("button, input")]) {
    if (control instanceof HTMLButtonElement || control instanceof HTMLInputElement) {
      control.disabled = true;
    }
  }
  return section;
}

/**
 * What the two moving cameras share: the part that the tools move, its picture and its place, and how long it moves.
 */
function movingCameraSections(placement: ModPlacement): HTMLElement[] {
  const words = text.createInfo.introFraming;
  const parts = [
    { value: "point", name: words.point },
    { value: "start", name: words.start },
    { value: "end", name: words.end },
  ] as const;
  const choosePart = (part: IntroPart): void => {
    modState.editedIntroPart = part;
  };
  const chosen = modState.editedIntroPart;
  const partHelp = isReturnCamera(placement) ? words.returnPartHelp : words.partHelp;
  return [
    partButtons(parts, chosen, choosePart, words.title),
    mutedText(partHelp[chosen]),
    factList(chosen === "point" ? [[text.position, shownNumbers(placement.position)]] : []),
    ...cameraSections(placement),
    makeElement("h3", words.title),
    mutedText(words.help),
    controlLines(durationLine(placement)),
    resetButton(placement),
  ];
}

function durationLine(placement: ModPlacement): HTMLElement {
  const words = text.createInfo.introFraming;
  const [low, high] = INTRO_DURATION_LIMITS;
  const change = (duration: number): void => changeMod((mod) => withIntroCameras(mod, placement.id, { ...introCamerasOf(placement), duration }));
  const field = numberField(introCamerasOf(placement).duration, { low, high, step: 10 }, change);
  return controlLine(words.duration, words.durationHelp, field, lineEnd(words.steps));
}

function resetButton(placement: ModPlacement): HTMLElement {
  const words = text.createInfo.introFraming;
  const button = makeElement("button", words.reset);
  button.title = words.resetHelp;
  button.disabled = placement.introCameras === undefined;
  button.addEventListener("click", () => changeMod((mod) => withIntroCameras(mod, placement.id, DEFAULT_INTRO_CAMERAS)));
  return button;
}
