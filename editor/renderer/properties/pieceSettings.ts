/**
 * The settings of a voxel piece or of a rain copied from the game: its cells, its materials, its priority, how deep it
 * digs.
 */

import { wholeNumberOfField } from "../../../core/formats/plainFields.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { DIG_DEPTH_MAX, PRIORITY_RANGE } from "../../viewer/blocks/pieceCells.ts";
import type { CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementDigDepth, withPlacementMaterialChoice, withPlacementPriority } from "../../viewer/document/placementSettings.ts";
import type { ElementShape } from "../../viewer/gameModels/modelTypes.ts";
import { materialInPaletteOf } from "../../viewer/materials/voxelMaterialChoice.ts";
import { readRainfall } from "../../viewer/rain/rainfall.ts";
import { assetPresetsOf } from "../create/assetDrawings.ts";
import { changeMod } from "../create/changeMod.ts";
import { assetOfPlacement } from "../create/modElements.ts";
import { ownPaletteOf, paletteCountWith } from "../create/modPalettes.ts";
import { pieceMaterialNames } from "../scene/drawnElements.ts";
import { text } from "../strings.ts";
import { cellSizeChoice } from "./cellSize.ts";
import { captionedControl, numberField, readNumber } from "./controls.ts";
import { chooseMaterial, materialRow } from "./materialButton.ts";
import { rainChoice } from "./rainChoice.ts";

/** Only the game's terrain has these settings. For any other element, the list is empty. */
export function pieceSettings(placement: ModPlacement, asset: CatalogueAsset, shape: ElementShape | undefined): HTMLElement[] {
  const depths = digDepthFields(placement, asset);
  if (asset.element.list !== "VoxelObjList") {
    return depths;
  }
  const piece = shape?.pieceGeometry ?? null;
  return piece === null
    ? [priorityField(placement, asset), ...depths]
    : [...cellSizeChoice(placement, piece), ...pieceMaterials(placement, asset, piece), priorityField(placement, asset), rainChoice(placement), ...depths];
}

// ---------- The materials of a piece ----------

/** One material for each slot of the piece. */
function pieceMaterials(placement: ModPlacement, asset: CatalogueAsset, piece: string): HTMLElement[] {
  const slots = pieceMaterialNames.get(piece) ?? [];
  if (slots.length === 0) {
    return [];
  }
  const words = text.createInfo;
  const palette = placement.palette ?? ownPaletteOf(asset) ?? null;
  const presets = assetPresetsOf.get(asset.key) ?? {};
  const rows = slots.flatMap((slot) => {
    const chosen = placement.materials?.[slot] ?? slot;
    // Until the palettes of the game are read, the map where the piece was captured tells its materials.
    const knownMaterial = placement.palette === undefined ? materialInPaletteOf(presets, asset.element.fields, chosen) : null;
    return materialRow(slot, words.pieceMaterialHelp, { slot: chosen, palette, knownMaterial }, () => void choosePieceMaterial(placement.id, slot));
  });
  return [makeElement("h3", words.pieceMaterials), ...rows];
}

/** A material of another palette also gives this palette to the whole piece. */
function choosePieceMaterial(id: string, slot: string): Promise<void> {
  return chooseMaterial((mod, scenePalettes) => {
    const placement = mod.placements.find((candidate) => candidate.id === id);
    const asset = placement === undefined ? undefined : assetOfPlacement(placement);
    if (placement === undefined || asset === undefined) {
      return null;
    }
    const own = ownPaletteOf(asset) ?? null;
    return {
      slot,
      chosenSlot: placement.materials?.[slot] ?? slot,
      palette: placement.palette ?? own,
      paletteCountWith: (palette) => paletteCountWith(mod, scenePalettes, id, palette),
      withChoice: (choice) => withPlacementMaterialChoice(mod, id, slot, choice.slot, choice.palette === own ? null : choice.palette),
    };
  });
}

// ---------- The numbers ----------

/** The priority of a piece. An empty field gives back the priority that the piece has in the game. */
function priorityField(placement: ModPlacement, asset: CatalogueAsset): HTMLElement {
  const words = text.createInfo;
  const gameValue = wholeNumberOfField(asset.element.fields, "Priority");
  const [low, high] = PRIORITY_RANGE;
  const setPriority = (priority: number | null): void => changeMod((mod) => withPlacementPriority(mod, placement.id, priority));
  const field = numberField(placement.priority ?? 0, { low, high, step: 1 }, (priority) => setPriority(priority === gameValue ? null : priority), "priority");
  field.placeholder = String(gameValue ?? "");
  field.value = String(placement.priority ?? "");
  field.addEventListener("change", () => {
    if (readNumber(field) === null) {
      setPriority(null);
    }
  });
  return captionedControl(words.priority, words.priorityHelp(gameValue), field);
}

/** How deep each rain of the element digs, in metres. An element captured in a group can bring several rains. */
function digDepthFields(placement: ModPlacement, asset: CatalogueAsset): HTMLElement[] {
  const words = text.createInfo;
  const rains = [asset.element, ...asset.parts].filter((element) => readRainfall(element) !== null);
  return rains.map((rain) => {
    const caption = asset.parts.length > 0 ? `${words.digDepth} (${rain.unitName})` : words.digDepth;
    const range = { low: 0, high: DIG_DEPTH_MAX, step: 0.05 };
    const setDepth = (metres: number): void => changeMod((mod) => withPlacementDigDepth(mod, placement.id, rain.id, metres));
    const field = numberField(placement.digDepths?.[rain.id] ?? 0, range, setDepth, "dig-depth");
    return captionedControl(caption, words.digDepthHelp, field, makeElement("span", " m", "muted"));
  });
}
