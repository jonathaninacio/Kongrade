/**
 * The form of a Write, Erase or Dig block, and what it does to the ground.
 */

import { ROUNDED_FORMS, SOLID_SIDES_LIMITS, type SolidForm } from "../../../core/voxel/solids/solidTypes.ts";
import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { withModelForm, withSimpleForm } from "../../viewer/blocks/solidForm.ts";
import { SOLID_ROUNDING_MAX, SOLID_ROUNDING_STEP, type VoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import { modelsForBlocks } from "../../viewer/catalogue/models/modelsInMod.ts";
import type { ImportedModel } from "../../viewer/document/importedModel.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { changeSolid } from "./changeSolid.ts";
import { choiceButtons, controlLine, menu, sliderLine } from "./controls.ts";

export function formLines(placement: ModPlacement, solid: VoxelSolid): HTMLElement[] {
  const models = modState.modDocument === null ? [] : modelsForBlocks(modState.myModels.models, modState.modDocument);
  return [
    formTiles(placement, solid, models),
    effectLine(placement, solid),
    ...(solid.form === "model" ? [modelLine(placement, solid, models)] : []),
    ...(solid.form === "cylinder" ? [sidesLine(placement, solid)] : []),
    ...(ROUNDED_FORMS.includes(solid.form) ? [roundingLine(placement, solid)] : []),
  ];
}

interface FormTile {
  readonly form: SolidForm;
  readonly name: string;
  readonly help: string;
  readonly picture: IconName;
}

/** One tile for each form: a picture and a name. */
function formTiles(placement: ModPlacement, solid: VoxelSolid, models: readonly ImportedModel[]): HTMLElement {
  const words = text.solid;
  const [firstModel] = models;
  const forms: readonly FormTile[] = [
    { form: "cube", name: words.cube, help: "", picture: "formCube" },
    { form: "sphere", name: words.sphere, help: "", picture: "formSphere" },
    { form: "cylinder", name: words.cylinder, help: "", picture: "formCylinder" },
    { form: "model", name: words.model, help: firstModel === undefined ? words.noModel : words.modelHelp, picture: "formModel" },
    { form: "cone", name: words.cone, help: "", picture: "formCone" },
    { form: "pyramid", name: words.pyramid, help: "", picture: "formPyramid" },
    { form: "wedge", name: words.wedge, help: words.wedgeHelp, picture: "formWedge" },
    { form: "ring", name: words.ring, help: words.ringHelp, picture: "formRing" },
  ];
  const tiles = makeElement("div", "", "form-tiles");
  for (const { form, name, help, picture } of forms) {
    const tile = makeElement("button", "", "form-tile");
    tile.title = help;
    tile.setAttribute("aria-pressed", String(form === solid.form));
    tile.append(icon(picture, 20), makeElement("span", name));
    tile.disabled = form === "model" && firstModel === undefined;
    tile.addEventListener("click", () => {
      if (form !== solid.form) {
        chooseForm(placement.id, form, firstModel);
      }
    });
    tiles.append(tile);
  }
  return tiles;
}

function chooseForm(id: string, form: SolidForm, firstModel: ImportedModel | undefined): void {
  if (form !== "model") {
    changeMod((mod) => withSimpleForm(mod, id, form));
  } else if (firstModel !== undefined) {
    changeMod((mod) => withModelForm(mod, id, firstModel));
  }
}

function effectLine(placement: ModPlacement, solid: VoxelSolid): HTMLElement {
  const words = text.solid;
  const effects = [
    { value: "write", name: words.write, help: words.writeHelp },
    { value: "erase", name: words.erase, help: words.eraseHelp },
    { value: "dig", name: words.dig, help: words.digHelp },
  ] as const;
  return controlLine(words.effect, "", choiceButtons(effects, solid.effect, (effect) => changeSolid(placement, { effect })));
}

function modelLine(placement: ModPlacement, solid: VoxelSolid, models: readonly ImportedModel[]): HTMLElement {
  const choices = models.map((model) => [model.id, model.name] as const);
  const list = menu(choices, solid.model ?? "", (id) => {
    const model = models.find((candidate) => candidate.id === id);
    if (model !== undefined) {
      changeMod((mod) => withModelForm(mod, placement.id, model));
    }
  });
  return controlLine(text.solid.modelChoice, text.solid.modelChoiceHelp, list);
}

/** The sides of a cylinder. It is round, or it is a prism with a few flat sides. */
function sidesLine(placement: ModPlacement, solid: VoxelSolid): HTMLElement {
  const words = text.solid;
  const [fewest, most] = SOLID_SIDES_LIMITS;
  const counts = Array.from({ length: most - fewest + 1 }, (_, index) => String(fewest + index));
  const choices = [["", words.round] as const, ...counts.map((count) => [count, count] as const)];
  const list = menu(choices, String(solid.sides ?? ""), (count) => changeSolid(placement, { sides: count === "" ? undefined : Number(count) }));
  return controlLine(words.sides, words.sidesHelp, list);
}

function roundingLine(placement: ModPlacement, solid: VoxelSolid): HTMLElement {
  const words = text.solid;
  const range = { low: 0, high: SOLID_ROUNDING_MAX, step: SOLID_ROUNDING_STEP, unit: "m" };
  return sliderLine(words.rounding, words.roundingHelp, solid.rounding ?? 0, range, (metres) => changeSolid(placement, {
    rounding: metres > 0 ? metres : undefined,
  }));
}
