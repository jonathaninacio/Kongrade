/**
 * The name of an element, in its Properties.
 */

import { isCamera } from "../../viewer/blocks/cameras/cameraBlock.ts";
import { isRegion } from "../../viewer/blocks/region/regionBlock.ts";
import { isTriggerArea } from "../../viewer/blocks/triggerArea.ts";
import { isVoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import { ELEMENT_NAME_MAX, elementName } from "../../viewer/document/elementNames.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementRenamed } from "../../viewer/document/removePlacements.ts";
import { isScriptBlock, SCRIPT_NAME_MAX } from "../../viewer/scripts/scriptBlock.ts";
import { changeMod } from "../create/changeMod.ts";
import { text } from "../strings.ts";
import { statusText } from "../window/pageElements.ts";
import { captioned, fieldForm, nameField } from "./fields.ts";

/** Tells whether the Properties of an element already have a field for its name, with rules of their own. */
export function hasOwnNameField(placement: ModPlacement): boolean {
  return isCamera(placement) || isVoxelSolid(placement) || isRegion(placement) || isTriggerArea(placement);
}

/** The name of an element. It follows the same rules as "Rename…" in the menu of the right click. */
export function elementNameForm(placement: ModPlacement): HTMLElement {
  const longest = isScriptBlock(placement) ? SCRIPT_NAME_MAX : ELEMENT_NAME_MAX;
  const field = nameField({
    id: "element-name",
    name: placement.label,
    longest,
    help: text.rename.fieldHelp,
    refusalOf: (typed) => (elementName(typed, longest) === null ? text.rename.refused(longest) : null),
    rename: (typed) => {
      const name = elementName(typed, longest);
      if (name !== null && name !== placement.label) {
        changeMod((mod) => withPlacementRenamed(mod, placement.id, name));
        statusText.textContent = text.rename.done(placement.label, name);
      }
    },
  });
  return fieldForm(captioned(text.rename.field, field));
}
