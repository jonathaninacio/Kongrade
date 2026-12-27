/**
 * Reads the operations that add a piece made of voxels, or that add shapes to the ground of a map.
 */

import type { JsonObject, JsonValue } from "../../formats/json.ts";
import { requireJsonObject } from "../../formats/readJson.ts";
import { type AddVoxelPieceOperation, type BakeVoxelShapesOperation, isTurnedSource, type ObjectModel } from "../voxelPieceTypes.ts";
import {
  ifGiven,
  type PatchContext,
  readChangedMap,
  readChanges,
  readDegrees,
  readOptionalBoolean,
  readOptionalText,
  readScenarios,
  readTextList,
  requireStageName,
  requireText,
  requireVector,
} from "./readField.ts";
import { readPalette, requireGroundMaterial } from "./readMaterial.ts";
import { readPieceSource, readShapeList } from "./readPieceSource.ts";

/** The name of a piece is the name of its files: letters, digits and "_", with a letter first. */
const PIECE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
const LINK_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

export function readAddVoxelPiece(json: JsonObject, where: string, context: PatchContext): AddVoxelPieceOperation {
  const name = requireText(json, "name", where);
  if (!PIECE_NAME_PATTERN.test(name)) {
    throw new Error(`${where}.name must start with a letter and use only letters, digits and "_".`);
  }
  const idSeed = requireText(json, "idSeed", where);
  const piece: AddVoxelPieceOperation = {
    operation: "addVoxelPiece",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    name,
    partsType: requireText(json, "partsType", where),
    baseActor: ifGiven(json, "baseActor", () => requireStageName(json, "baseActor", where)) ?? null,
    objectModel: ifGiven(json, "objectModel", (value) => readObjectModel(value, `${where}.objectModel`)) ?? null,
    position: requireVector(json, "position", where),
    rotationY: readDegrees(json, "rotationY", where),
    idSeed,
    source: readPieceSource(json, where, idSeed),
    comment: readOptionalText(json, "comment", where),
    palette: readPalette(json, where),
    removeActorDecor: readOptionalBoolean(json, "removeActorDecor", where) || undefined,
    set: readChanges(json, "set", where),
  };
  checkActorAndTurn(piece, where);
  return piece;
}

export function readBakeVoxelShapes(json: JsonObject, where: string, context: PatchContext): BakeVoxelShapesOperation {
  return {
    operation: "bakeVoxelShapes",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    shapes: readShapeList(json["shapes"], `${where}.shapes`, requireGroundMaterial),
  };
}

/**
 * Checks two things that a piece cannot be. It cannot take its actor from two places. And a piece that has its own turn
 * cannot have a second one, or take the settings of an object: only a piece made of blocks can, to break or to move.
 */
function checkActorAndTurn({ baseActor, objectModel, rotationY, source }: AddVoxelPieceOperation, where: string): void {
  if (objectModel !== null && baseActor !== null) {
    throw new Error(`${where}: a piece takes its actor from "baseActor" or from "objectModel", not both.`);
  }
  if (!isTurnedSource(source)) {
    return;
  }
  const canBeObject = source.kind === "solids";
  if (rotationY !== 0 || (objectModel !== null && !canBeObject)) {
    throw new Error(`${where}: a ${source.kind} piece turns with "${source.kind}.rotation" ("rotationY" stays 0)${canBeObject ? "" : " and is terrain"}.`);
  }
}

function readObjectModel(json: JsonValue, where: string): ObjectModel {
  const model = requireJsonObject(json, where, 'an object with "map" and "objectId"');
  const keepLinks = readTextList(model, "keepLinks", where);
  const wrong = keepLinks.find((link) => !LINK_NAME_PATTERN.test(link));
  if (wrong !== undefined) {
    throw new Error(`${where}.keepLinks: "${wrong}" is not a link name.`);
  }
  return { map: requireStageName(model, "map", where), objectId: requireText(model, "objectId", where), keepLinks };
}
