/**
 * Showing the slice, selecting it, and its properties.
 */

import { shownNumbers } from "../../../core/formats/numbers.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { select } from "../map/selectElement.ts";
import { cutMaterials, track } from "../scene/looks.ts";
import { cutVeils } from "../scene/modColors.ts";
import { controls } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { showDetails } from "../window/actions.ts";
import { updateTitles } from "../window/buttonTitles.ts";
import { setTool } from "../window/chosenTool.ts";
import { setInfoTab } from "../window/infoWindow.ts";
import { details, sliceToggle } from "../window/pageElements.ts";
import { cap, capMaterial, placeCap, slice, slicePlanes, stencilBackFaces, stencilFrontFaces } from "./slicePlane.ts";

/** Shows or hides the slice. With `keepPlace`, it comes back at the same place the next time. */
export function setSliceShown(shown: boolean, keepPlace = false): void {
  slice.setShown(shown, controls.target, keepPlace);
  sliceToggle.classList.toggle("pressed", shown);
  cutMaterials();
  cutVeils(shown ? slicePlanes : null);
  stencilBackFaces.visible = shown;
  stencilFrontFaces.visible = shown;
  cap.visible = shown;
  placeCap();
  if (!shown) {
    leaveSlice();
  }
  updateTitles();
  updateLabels();
}

/** Selects the slice: its handles show, and the tools move it. */
function selectSlice(): void {
  select(null);
  slice.setSelected(true);
  setTool("select");
  setInfoTab("properties");
  showSliceDetails();
}

/** Stops the selection of the slice, and takes its handles away. */
export function leaveSlice(): void {
  if (!slice.isSelected) {
    return;
  }
  slice.setSelected(false);
  setTool("select");
}

/** What the Properties say while the slice is selected. */
function showSliceDetails(): void {
  const { position, normal, width, height } = slice.describe();
  details.replaceChildren(makeElement("h2", text.slice), makeElement("p", text.sliceHelp, "muted"));
  const facts = makeElement("dl");
  const round = (value: number): number => Math.round(value * 100) / 100;
  for (const [term, value] of [
    [text.position, shownNumbers([position.x, position.y, position.z])],
    [text.sliceKeptSide, shownNumbers([round(normal.x), round(normal.y), round(normal.z)])],
    [text.sliceSize, `${Math.round(width)} × ${Math.round(height)}`],
  ] as const) {
    facts.append(makeElement("dt", term), makeElement("dd", value));
  }
  const hide = makeElement("button", text.sliceHide);
  hide.id = "slice-hide";
  hide.title = text.sliceHideHelp;
  hide.addEventListener("click", () => {
    setSliceShown(false, true);
    showDetails(null);
  });
  details.append(facts, hide, makeElement("p", text.sliceHideHelp, "muted"));
}

/** Runs once, when the window opens. */
export function setUpSliceButtons(): void {
  sliceToggle.addEventListener("click", () => setSliceShown(!slice.isShown));
  track(capMaterial, "piece", "scene", { isNeverCut: true });
  slice.listen({
    tagClicked: () => selectSlice(),
    changed: () => {
      placeCap();
      if (slice.isSelected) {
        showSliceDetails();
      }
    },
  });
}
