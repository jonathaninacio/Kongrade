/**
 * The properties of a Write, Erase or Dig block.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { VOXEL_SOLID_NAME_MAX, voxelSolidOf, withVoxelSolidLabel } from "../../viewer/blocks/voxelSolid.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { blockJobs } from "../create/bakeJobs.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { bakeBlock } from "../create/terrainBake.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { controlLines, factList, mutedText, placeFacts } from "./controls.ts";
import { captioned, fieldForm, nameField } from "./fields.ts";
import { formLines } from "./solidForm.ts";
import { materialSection } from "./solidMaterial.ts";
import { reliefSection } from "./solidRelief.ts";

export function showVoxelSolidDetails(placement: ModPlacement): void {
  const words = text.solid;
  const solid = voxelSolidOf(placement);
  createDetails.append(
    blockName(placement),
    mutedText(words.help),
    factList(placeFacts(placement)),
    makeElement("h3", words.form),
    controlLines(...formLines(placement, solid)),
    ...(solid.form === "model" ? [] : reliefSection(placement, solid)),
    bakeButton(placement.id),
    ...materialSection(placement, solid),
  );
}

/** The name of the block. An empty name gives back the automatic one, such as "Cube Write". */
function blockName(placement: ModPlacement): HTMLElement {
  const field = nameField({
    id: "block-name",
    name: placement.label,
    longest: VOXEL_SOLID_NAME_MAX,
    help: text.solid.nameHelp,
    rename: (typed) => changeMod((mod) => withVoxelSolidLabel(mod, placement.id, typed)),
  });
  return fieldForm(captioned(text.solid.name, field));
}

/**
 * Bakes this block alone, to see its shape without baking the whole mod. An Erase or Dig block bakes the blocks it
 * cuts.
 */
function bakeButton(id: string): HTMLButtonElement {
  const words = text.solid;
  const button = makeElement("button", words.bakeBlock);
  const hasNothingToBake = blockJobs(id).length === 0;
  button.id = "bake-block";
  button.title = hasNothingToBake ? words.bakeBlockNothing : words.bakeBlockHelp;
  button.disabled = modState.baking || hasNothingToBake;
  button.addEventListener("click", () => void bakeBlock(id));
  // It stays visible when the section above it is folded.
  button.dataset["unfolded"] = "";
  modState.bakeBlockButton = button;
  return button;
}
