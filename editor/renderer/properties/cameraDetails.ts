/**
 * The properties of a Camera, and those that all the cameras of a mod share.
 */

import { shownNumber } from "../../../core/formats/numbers.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { aimReach, type CameraAim } from "../../viewer/blocks/cameras/cameraAngles.ts";
import { type AimPart, CAMERA_NAME_MAX, withCameraName } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { withCameraPartMoved, withCameraViewAim } from "../../viewer/blocks/cameras/cameraViews.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";
import { editedCamera } from "../create/modElements.ts";
import { type CameraEdited, modState } from "../create/modState.ts";
import { aimOfMyView, cameraPicture, startSeeThrough } from "../scene/cameraFrame.ts";
import { leaveSeeThrough } from "../scene/seeThrough.ts";
import { text } from "../strings.ts";
import { showCopyDetails } from "../window/actions.ts";
import { createDetails } from "../window/pageElements.ts";
import { windowState } from "../window/windowState.ts";
import { mutedText } from "./controls.ts";
import { nameField, vectorFields } from "./fields.ts";
import { partButtons } from "./partButtons.ts";
import { cameraUsers } from "./usedBy.ts";

/** The title of a Camera: its icon, then the field for its name. An empty name gives back the automatic one. */
export function cameraTitle(placement: ModPlacement): HTMLElement {
  const words = text.cameraBlock;
  const field = nameField({
    id: "camera-name",
    name: placement.label,
    longest: CAMERA_NAME_MAX,
    help: words.nameHelp,
    rename: (typed) => changeMod((mod) => withCameraName(mod, placement.id, typed)),
  });
  field.setAttribute("aria-label", words.name);
  const title = makeElement("div", "", "camera-title pinnable");
  title.append(icon("camera", 16), field);
  return title;
}

export function showCameraDetails(placement: ModPlacement): void {
  createDetails.append(mutedText(text.cameraBlock.help), ...cameraSections(placement), ...cameraUsers(placement));
}

/**
 * What the Properties of every camera show: the picture that it takes, the buttons to look through it, and where it
 * stands and looks. It is empty while the intro camera is moved as a whole, because its start and its end differ.
 */
export function cameraSections(placement: ModPlacement): HTMLElement[] {
  const edited = editedCamera(placement);
  cameraPicture.show(edited?.aim ?? null);
  if (edited === null) {
    return [];
  }
  const words = text.cameraBlock;
  cameraPicture.canvas.setAttribute("role", "img");
  cameraPicture.canvas.setAttribute("aria-label", words.pictureOf(placement.label));
  return [
    makeElement("h3", words.picture),
    cameraPicture.canvas,
    viewButtons(placement, edited),
    makeElement("h3", words.move),
    ...placeFields(placement, edited),
    reachLine(edited.aim),
  ];
}

/** "See through it" puts the view where the camera is. "Put it at my view" puts the camera where the view is. */
function viewButtons(placement: ModPlacement, { view, aim }: CameraEdited): HTMLElement {
  const words = text.cameraBlock;
  const isSeenThrough = windowState.seenThrough !== null;
  const through = makeElement("button", isSeenThrough ? words.back : words.seeThrough);
  through.type = "button";
  through.title = words.seeThroughHelp;
  through.classList.toggle("pressed", isSeenThrough);
  through.setAttribute("aria-pressed", String(isSeenThrough));
  through.addEventListener("click", () => toggleSeeThrough(placement.id));
  const toMyView = makeElement("button", words.toMyView);
  toMyView.type = "button";
  toMyView.title = words.toMyViewHelp;
  toMyView.disabled = isSeenThrough;
  toMyView.addEventListener("click", () => changeMod((mod) => withCameraViewAim(mod, placement.id, view, aimOfMyView(placement.id, aim))));
  const buttons = makeElement("div", "", "camera-buttons");
  buttons.append(through, toMyView);
  return buttons;
}

function toggleSeeThrough(id: string): void {
  if (windowState.seenThrough === null) {
    startSeeThrough(id);
    showCopyDetails();
  } else {
    leaveSeeThrough();
  }
}

/** What is moved, the camera or the point that it looks at, then the place of the one chosen. */
function placeFields(placement: ModPlacement, { view, aim }: CameraEdited): HTMLElement[] {
  const words = text.cameraBlock;
  const parts = [
    { value: "camera", name: words.camera },
    { value: "lookAt", name: words.looksAt },
  ] as const;
  const choosePart = (part: AimPart): void => {
    modState.editedAimPart = part;
  };
  const moved = modState.editedAimPart;
  const choice = partButtons(parts, moved, choosePart, words.move);
  choice.title = words.moveHelp;
  const place = makeElement("dl", "", "camera-place");
  place.append(vectorFields(aim[moved], (position) => changeMod((mod) => withCameraPartMoved(mod, placement.id, view, moved, position)), true));
  return [choice, place];
}

/** How far the camera is from what it looks at, and how much it looks up or down. */
function reachLine(aim: CameraAim): HTMLElement {
  const words = text.cameraBlock;
  const { distance, down } = aimReach(aim);
  const degrees = String(Math.round(Math.abs(down)));
  const line = makeElement("p", `${words.distance} ${words.distanceValue(shownNumber(distance))}`, "camera-reach");
  line.append(makeElement("span", down >= 0 ? words.looksDown(degrees) : words.looksUp(degrees), "muted"));
  return line;
}
