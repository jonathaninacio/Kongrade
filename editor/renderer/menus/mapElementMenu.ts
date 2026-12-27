/**
 * The menu of an element of the map shown in View: it puts the element in the catalogue.
 */

import { isUncapturedNpc } from "../../viewer/characters/gameNpcList.ts";
import { captureObjects } from "../catalogue/captureObject.ts";
import { mapState } from "../map/mapState.ts";
import { select } from "../map/selectElement.ts";
import { pick } from "../scene/picking.ts";
import { firstPerson } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { windowState } from "../window/windowState.ts";
import { closeMenu, openMenu } from "./contextMenu.ts";

/** A right click on an element that is not selected selects it first. */
export function openMapElementMenu(event: MouseEvent): void {
  closeMenu();
  const clicked = firstPerson.isActive || windowState.pressedOnHandle ? null : pick(event);
  if (clicked === null) {
    return;
  }
  if (!mapState.selection.includes(clicked)) {
    select(clicked, false, true, false);
  }
  // Several elements make one group. Its place is the place of the element that was clicked, so this one comes first.
  const captured = [clicked, ...mapState.selection.filter((object) => object !== clicked)];
  const count = captured.length;
  // The characters of the game are already in the catalogue, in their own category.
  const hasNpc = captured.some(isUncapturedNpc);
  const line = { icon: "add", isDisabled: hasNpc, help: hasNpc ? text.captureNpc : undefined } as const;
  openMenu(
    [
      { ...line, label: count > 1 ? text.captureGroup(count) : text.capture, choose: () => void captureObjects(captured, false) },
      {
        ...line,
        label: count > 1 ? text.captureGroupWithDependencies(count) : text.captureWithDependencies,
        choose: () => void captureObjects(captured, true),
      },
    ],
    event,
  );
}
