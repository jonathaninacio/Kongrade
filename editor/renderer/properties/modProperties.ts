/**
 * The properties of the open mod, when none of its elements is selected.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { gameLayerScenarios, withOtherScenarios } from "../../viewer/document/gameLayer.ts";
import type { GameLayerDocument, ModDocument } from "../../viewer/document/modDocument.ts";
import { EMPTY_MOD_INFO, withModInfo } from "../../viewer/document/modInfo.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { scenariosToOffer, scenarioWhen, worldOf } from "../map/viewChoice.ts";
import { modMaterials } from "../materials/terrainMaterials.ts";
import { text } from "../strings.ts";
import { windowState } from "../window/windowState.ts";
import { mutedText } from "./controls.ts";
import { modDetailsForm } from "./modDetailsForm.ts";

export function modProperties(mod: ModDocument): HTMLElement[] {
  const form = modDetailsForm(
    mod.info ?? EMPTY_MOD_INFO,
    (info) => {
      // The state is changed directly: a letter typed in the form must not draw the whole mod again.
      if (modState.modDocument !== null) {
        modState.modDocument = withModInfo(modState.modDocument, info);
      }
    },
    mod.kind === "gameLayer" ? presentInField(mod) : null,
  );
  return [
    makeElement("h2", text.createInfo.kinds[mod.kind]),
    ...form,
    mutedText(text.createInfo.nothingSelected),
    ...(windowState.currentMode === "scene" ? modMaterials() : []),
  ];
}

/** "Present in": the scenarios of the map that the mod changes, one box for each. Null when the map has only one. */
function presentInField(mod: GameLayerDocument): HTMLElement | null {
  const numbers = scenariosToOffer(mod);
  if (numbers.length < 2) {
    return null;
  }
  const rows = makeElement("div", "", "scenario-rows");
  rows.append(...numbers.map((number) => scenarioRow(mod, number)));
  const field = makeElement("div", text.presentIn, "mod-form-field");
  field.append(rows, makeElement("span", text.presentInHelp));
  return field;
}

/** The scenario that the mod was opened from is always ticked, so its box is greyed. */
function scenarioRow(mod: GameLayerDocument, number: number): HTMLElement {
  const box = makeElement("input");
  box.type = "checkbox";
  box.id = `present-in-${number}`;
  box.checked = gameLayerScenarios(mod).includes(number);
  box.disabled = number === mod.scenario;
  box.addEventListener("change", () => {
    changeMod((current) => {
      if (current.kind !== "gameLayer") {
        return current;
      }
      const others = gameLayerScenarios(current).filter((other) => other !== number);
      return withOtherScenarios(current, box.checked ? [...others, number] : others);
    });
    // The form was made again. The keyboard stays on the same box.
    document.getElementById(box.id)?.focus();
  });
  const name = makeElement("span", text.scenarioNumber(number));
  const when = scenarioWhen(worldOf(mod.stage), number);
  if (when !== "") {
    name.append(makeElement("small", when));
  }
  const row = makeElement("label", "", "scenario-row");
  row.append(box, name);
  return row;
}
