/**
 * What View and Create both show of an element of the game, after its facts: its ground, its rain, its materials, and
 * the rains that paint it.
 */

import { slotNameOf } from "../../../core/voxel/materials/materialChange.ts";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { chooseVoxelMaterial } from "../../viewer/materials/voxelMaterialChoice.ts";
import { rainfallAreaOf, type RainfallSettings, readRainfall } from "../../viewer/rain/rainfall.ts";
import { materialRow } from "../materials/terrainMaterials.ts";
import { factList, mutedText } from "../properties/controls.ts";
import { pieceMaterialNames } from "../scene/drawnElements.ts";
import { changeOutputs } from "../scene/pieceLooks.ts";
import { text } from "../strings.ts";
import { decorInArea, decorOfMaterial } from "./decorFacts.ts";
import { rainfallPictures } from "./rainfallPictures.ts";

/** Where an element comes from. */
export interface ElementSource {
  readonly presets: VoxelMaterialPresets;
  readonly stage: string;
  readonly scenario: number;
  /** The lines of the rains that paint it, or null for an element that is not a piece of terrain. */
  readonly painters: readonly HTMLElement[] | null;
  /** False in Create, which already shows the materials that the user can change. */
  readonly hasPieceMaterials: boolean;
}

/** `showOutput` draws the piece in another output of its material change. */
export function elementSections(object: SceneObject, source: ElementSource, showOutput: (index: number) => void): HTMLElement[] {
  return [...outputChoice(object, showOutput), ...rainSections(object, source), ...pieceMaterials(object, source), ...paintedBy(source)];
}

/** A piece that changes its material in the game is drawn in one of its outputs. */
function outputChoice({ id, materialChange, pieceGeometry }: SceneObject, showOutput: (index: number) => void): HTMLElement[] {
  if (materialChange === null || pieceGeometry === null) {
    return [];
  }
  const choice = makeElement("select");
  choice.id = "change-output";
  choice.append(...materialChange.outputs.map((output, index) => makeOption(String(index), slotNameOf(output))));
  choice.value = String(changeOutputs.get(id) ?? 0);
  choice.addEventListener("change", () => showOutput(Number(choice.value)));
  const label = makeElement("label", text.shownAs, "shown-as");
  label.append(choice);
  return [label];
}

function rainSections(object: SceneObject, { presets, stage, scenario }: ElementSource): HTMLElement[] {
  const rainfall = readRainfall(object);
  if (rainfall === null) {
    return [];
  }
  const gameMaterial = (slot: string | null): string | null =>
    slot === null ? null : chooseVoxelMaterial(presets, { MaterialPresetKeyName: object.fields["MaterialPresetKeyName"] }, slot);
  const area = rainfallAreaOf(object);
  const left = rainfall.effect === "other" ? null : gameMaterial(rainfall.material);
  const decor = [...(area === null ? [] : [decorInArea(stage, scenario, area)]), ...(left === null ? [] : [decorOfMaterial(left)])];
  return [
    makeElement("h3", text.rainfallMaterials.title),
    rainMaterials(rainfall, gameMaterial),
    ...(decor.length === 0 ? [] : [makeElement("h3", text.materialDecor.title), ...decor]),
    makeElement("h3", text.dispersal),
    rainfallPictures(rainfall),
  ];
}

/** What a rain leaves and what it lands on. Under each slot is the material that the map gives it. */
function rainMaterials({ effect, material, target }: RainfallSettings, gameMaterial: (slot: string | null) => string | null): HTMLElement {
  const words = text.rainfallMaterials;
  const valueOf = (slot: string | null, whenNone: string): HTMLElement => {
    const inGame = gameMaterial(slot);
    const value = makeElement("dd");
    value.append(
      slot === null ? makeElement("span", whenNone, "muted") : materialRow(slot),
      ...(inGame === null ? [] : [makeElement("div", words.inGame(inGame), "muted")]),
    );
    return value;
  };
  const effectNames = { paint: words.paints, add: words.adds, other: words.leaves };
  const facts = factList([
    [effectNames[effect], valueOf(material, words.none)],
    [words.landsOn, valueOf(target, words.any)],
  ]);
  facts.className = "rainfall-materials";
  return facts;
}

function pieceMaterials({ pieceGeometry, fields }: SceneObject, { presets, hasPieceMaterials }: ElementSource): HTMLElement[] {
  const slots = pieceGeometry === null || !hasPieceMaterials ? [] : (pieceMaterialNames.get(pieceGeometry) ?? []);
  return slots.length === 0 ? [] : [makeElement("h3", text.materials), ...slots.map((slot) => materialRow(slot, chooseVoxelMaterial(presets, fields, slot)))];
}

function paintedBy({ painters }: ElementSource): HTMLElement[] {
  if (painters === null) {
    return [];
  }
  return [makeElement("h3", text.paintedBy.title), ...(painters.length > 0 ? painters : [mutedText(text.paintedBy.none)])];
}
