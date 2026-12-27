/**
 * Adds a label to the 3D view. A click on it selects its element. A right click opens the menu of an element of the
 * mod.
 */

import * as THREE from "three";
import { icon } from "../../../ui/icons.ts";
import { makeElement, makeSvgElement } from "../../../ui/makeElement.ts";
import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { terrainToolRole } from "../../viewer/gameMap/terrainTools.ts";
import { selectClickedCopy } from "../create/clickSelection.ts";
import { select } from "../map/selectElement.ts";
import { isModded } from "../scene/modColors.ts";
import { text } from "../strings.ts";
import { openCopyMenu } from "../window/actions.ts";
import { type FloatingLabel, floatingLabels, LABEL_LIFT, labelLayer, type LabelledElement, type LabelLook, lineLayer, numberOfArea } from "./labelLayer.ts";

const ICON_SIZE = 15;

export function addLabel(look: LabelLook): FloatingLabel {
  const { element, className, title, content, part } = look;
  const button = makeElement("button", "", `floating-label ${className}`.trimEnd());
  const line = makeSvgElement("line");
  button.title = title;
  button.append(content);
  if (typeof element === "string") {
    button.addEventListener("click", (event) => selectClickedCopy(element, event.shiftKey, part));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openCopyMenu(element, event, event);
    });
  } else {
    button.addEventListener("click", (event) => select(element, false, true, event.shiftKey));
  }
  lineLayer.append(line);
  labelLayer.append(button);
  const anchor = new THREE.Vector3(...look.anchor);
  const label = { look, anchor, center: look.center === undefined ? anchor.clone() : new THREE.Vector3(...look.center), size: look.size, button, line };
  floatingLabels.push(label);
  return label;
}

/**
 * Adds the label of an area, which is its number, or of a tool of the terrain, which is the icon of what it does.
 *
 * `element` is what a click selects. It can be an element of the mod, made from an object of a map.
 */
export function addVolumeLabel(object: SceneObject, drawing: THREE.Object3D, mode: EditMode, element: LabelledElement = object): void {
  const isArea = mode === "area";
  const role = terrainToolRole(object);
  const { top, center } = placesOf(drawing);
  const isOfMod = typeof element === "string" || isModded(object);
  const classes = [...(isArea ? [] : ["tool", `role-${role}`]), ...(object.addedByPatch ? ["added"] : []), ...(isOfMod ? ["modded"] : [])];
  const { line } = addLabel({
    element,
    mode,
    className: classes.join(" "),
    title: isArea ? object.label : `${text.toolRoles[role]} · ${object.label}`,
    content: isArea ? String(numberOfArea(element)) : icon(role, ICON_SIZE),
    anchor: (isArea ? top : center).toArray(),
    center: center.toArray(),
    lift: isArea ? LABEL_LIFT : 0,
  });
  line.classList.add(isArea ? "area" : "tool");
}

/** The middle of a drawing, and the middle of its top. */
export function placesOf(drawing: THREE.Object3D): { readonly top: THREE.Vector3; readonly center: THREE.Vector3 } {
  const wasVisible = drawing.visible;
  drawing.updateMatrixWorld(true);
  // A hidden drawing has no box.
  drawing.visible = true;
  const box = new THREE.Box3().setFromObject(drawing);
  drawing.visible = wasVisible;
  const center = box.getCenter(new THREE.Vector3());
  return { center, top: new THREE.Vector3(center.x, box.max.y, center.z) };
}
