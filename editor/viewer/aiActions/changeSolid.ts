/**
 * Changes a Write, Erase or Dig block for the AI, as its Properties do.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { fieldsOf, type JsonFields, oneOf, orNull, ownFieldsOf, readYesOrNo, textUpTo, wholeNumberIn } from "../../../core/formats/jsonReaders.ts";
import { RELIEF_NOISES } from "../../../core/voxel/solids/solidNoise.ts";
import { ROUNDED_FORMS, SOLID_EFFECTS, SOLID_FORMS, SOLID_RELIEF_LIMITS, SOLID_SIDES_LIMITS, type SolidRelief } from "../../../core/voxel/solids/solidTypes.ts";
import { DEFAULT_PIECE_CELL_SIZE, PIECE_CELL_SIZES } from "../blocks/pieceCells.ts";
import { withModelForm, withSimpleForm } from "../blocks/solidForm.ts";
import { reliefOf, withRelief, withReliefOn } from "../blocks/solidRelief.ts";
import {
  isVoxelSolid,
  isWriteBlock,
  RELIEF_SIZES,
  RELIEF_STRENGTHS,
  SOLID_ROUNDING_MAX,
  SOLID_ROUNDING_STEP,
  VOXEL_SOLID_NAME_MAX,
  type VoxelSolid,
  voxelSolidOf,
  withVoxelSolid,
  withVoxelSolidLabel,
} from "../blocks/voxelSolid.ts";
import type { OfferedModel } from "../catalogue/models/modelsInMod.ts";
import { modelsOf } from "../document/importedModel.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { withPlacementCellSize } from "../document/placementSettings.ts";
import { elementOfKind } from "./elements.ts";
import { numberBySteps } from "./numberBySteps.ts";

/** One change of a block: `solid` is the block as the changes before this one left it. */
type SolidChange = (document: ModDocument, id: string, solid: VoxelSolid, given: JsonFields, offered: readonly OfferedModel[]) => ModDocument;

/** The other changes depend on the form and on the effect, so these two come first. */
const CHANGES: readonly SolidChange[] = [
  withFormRead,
  withEffectRead,
  withSidesRead,
  withRoundingRead,
  withReliefRead,
  withReliefOnRead,
  withDugMaterialRead,
  withCellSizeRead,
  withNameRead,
];

/** `offered` are the 3D models of the catalogue. A block can take its form from them, and from the models of the mod. */
export function withSolidChanged(document: ModDocument, id: JsonValue | undefined, given: JsonObject, offered: readonly OfferedModel[] = []): ModDocument {
  const block = elementOfKind(document, id, isVoxelSolid, "a Write / Erase / Dig block");
  const fields = ownFieldsOf(given);
  return CHANGES.reduce((mod, change) => change(mod, block.id, voxelSolidOf(elementOfKind(mod, block.id, isVoxelSolid, "a block")), fields, offered), document);
}

// ---------- Its form ----------

function withFormRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields, offered: readonly OfferedModel[]): ModDocument {
  const form = readIfGiven("form", oneOf(SOLID_FORMS));
  const models = [...modelsOf(document).map((model) => ({ key: model.id, model })), ...offered];
  if (form === "model" && models.length === 0) {
    throw new Error("There is no 3D model. The user makes one in Voxelize.");
  }
  const wanted = readIfGiven("model", oneOf(models.map(({ key }) => key)));
  if (form !== undefined && form !== "model") {
    return withSimpleForm(document, id, form);
  }
  if (wanted !== undefined && form === undefined && solid.form !== "model") {
    throw new Error("model is only for a block of form model.");
  }
  const chosen = wanted === undefined && form !== undefined ? models[0] : models.find(({ key }) => key === wanted);
  return chosen === undefined ? document : withModelForm(document, id, chosen.model);
}

function withSidesRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const sides = readIfGiven("sides", orNull(wholeNumberIn(SOLID_SIDES_LIMITS)));
  if (sides === undefined) {
    return document;
  }
  if (solid.form !== "cylinder") {
    throw new Error("Only a cylinder has sides.");
  }
  return withVoxelSolid(document, id, { ...solid, sides: sides ?? undefined });
}

function withRoundingRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const rounding = readIfGiven("rounding", numberBySteps([0, SOLID_ROUNDING_MAX], SOLID_ROUNDING_STEP));
  if (rounding === undefined) {
    return document;
  }
  if (!ROUNDED_FORMS.includes(solid.form)) {
    throw new Error("Only a cube, a cylinder or a ring has a rounding.");
  }
  return withVoxelSolid(document, id, { ...solid, rounding: rounding > 0 ? rounding : undefined });
}

// ---------- Its bumps ----------

function withReliefRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const relief = readIfGiven("relief", (value, where) => readRelief(value, where, reliefOf(solid)));
  return relief === undefined ? document : withVoxelSolid(document, id, withRelief(notOfModel(solid), relief));
}

function withReliefOnRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const isOn = readIfGiven("reliefOn", readYesOrNo);
  return isOn === undefined ? document : withVoxelSolid(document, id, withReliefOn(notOfModel(solid), isOn));
}

function notOfModel(solid: VoxelSolid): VoxelSolid {
  if (solid.form === "model") {
    throw new Error("A model block has no relief.");
  }
  return solid;
}

/** The settings that are not given stay as they are in `current`. */
function readRelief(value: JsonValue | undefined, where: string, current: SolidRelief): SolidRelief {
  const { readIfGiven } = fieldsOf(value, where, "{ noise?, strength?, size?, seed?, lowerHalf? }");
  const hasSmoothTop = readIfGiven("lowerHalf", readYesOrNo) ?? current.lowerHalf === true;
  return {
    noise: readIfGiven("noise", oneOf(RELIEF_NOISES)) ?? current.noise,
    strength: readIfGiven("strength", oneOf(RELIEF_STRENGTHS)) ?? current.strength,
    size: readIfGiven("size", oneOf(RELIEF_SIZES)) ?? current.size,
    seed: readIfGiven("seed", wholeNumberIn(SOLID_RELIEF_LIMITS.seed)) ?? current.seed,
    ...(hasSmoothTop ? { lowerHalf: true } : {}),
  };
}

// ---------- What it does to the ground ----------

function withEffectRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const effect = readIfGiven("effect", oneOf(SOLID_EFFECTS));
  return effect === undefined ? document : withVoxelSolid(document, id, { ...solid, effect });
}

/** A Dig block only digs the Write blocks of the mod, so it takes away one of their materials. */
function withDugMaterialRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const written = document.placements.filter(isWriteBlock).map((block) => voxelSolidOf(block).material);
  const offered = [...new Set([solid.material, ...written])].sort((first, second) => first.localeCompare(second));
  const material = readIfGiven("material", (value, where) => {
    if (solid.effect !== "dig") {
      throw new Error("Here, material is only for a Dig block. For a Write block, use set_material. An Erase block has no material.");
    }
    return oneOf(offered)(value, where);
  });
  return material === undefined ? document : withVoxelSolid(document, id, { ...solid, material });
}

function withCellSizeRead(document: ModDocument, id: string, solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const size = readIfGiven("cellSize", oneOf(PIECE_CELL_SIZES));
  if (size === undefined) {
    return document;
  }
  if (solid.effect !== "write") {
    throw new Error("Only a Write block has a cell size.");
  }
  return withPlacementCellSize(document, id, size === DEFAULT_PIECE_CELL_SIZE ? null : size);
}

/** An empty name gives the block its first name again. */
function withNameRead(document: ModDocument, id: string, _solid: VoxelSolid, { readIfGiven }: JsonFields): ModDocument {
  const name = readIfGiven("name", textUpTo(VOXEL_SOLID_NAME_MAX));
  return name === undefined ? document : withVoxelSolidLabel(document, id, name);
}
