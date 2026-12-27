/**
 * Reads one operation of a patch, and checks it.
 */

import { isBymlHash } from "../../formats/byml/bymlTypes.ts";
import type { JsonObject, JsonValue } from "../../formats/json.ts";
import { requireJsonObject } from "../../formats/readJson.ts";
import type { AddObjectOperation, AddReturnCannonOperation, BnzonOperation, RemoveObjectOperation, SetFieldOperation } from "../bnzonTypes.ts";
import type { AddBananaOperation } from "../characterTypes.ts";
import { readCopyObject, readCopySwitch, readLinkIdSeeds } from "./readCopy.ts";
import { readAddPreloadEntries, readAppendDataEntry, readSetDataValue, readUseEnvEffect, readUseEnvironmentProfile } from "./readDataOperations.ts";
import {
  ifGiven,
  parseFieldPath,
  type PatchContext,
  readChangedMap,
  readChanges,
  readDegrees,
  readOptionalBoolean,
  readScenarios,
  requireNumber,
  requireStageName,
  requireText,
  requireValue,
  requireVector,
} from "./readField.ts";
import { readGameName } from "./readShownName.ts";
import { requireVoxelNpcShape } from "./readSilhouette.ts";
import { readAddTalkingNpc } from "./readTalkingNpc.ts";
import { readAddVoxelPiece, readBakeVoxelShapes } from "./readVoxelPiece.ts";

/** The floors of the game have numbers such as 1101. The game keeps them in 32 bits. */
const FLOOR_NUMBER_LIMIT = 2 ** 31;

type OperationName = BnzonOperation["operation"];
type OperationReaders = { readonly [Name in OperationName]: (json: JsonObject, where: string, context: PatchContext) => Extract<BnzonOperation, { operation: Name }> };

const READERS: OperationReaders = {
  setField: readSetField,
  addObject: readAddObject,
  copyObject: readCopyObject,
  removeObject: readRemoveObject,
  addVoxelPiece: readAddVoxelPiece,
  setDataValue: readSetDataValue,
  appendDataEntry: readAppendDataEntry,
  addPreloadEntries: readAddPreloadEntries,
  addBanana: readAddBanana,
  addTalkingNpc: readAddTalkingNpc,
  copySwitch: readCopySwitch,
  bakeVoxelShapes: readBakeVoxelShapes,
  addReturnCannon: readAddReturnCannon,
  useEnvironmentProfile: readUseEnvironmentProfile,
  useEnvEffect: readUseEnvEffect,
  addVoxelNpcShape: (json, where) => ({ operation: "addVoxelNpcShape", shape: requireVoxelNpcShape(json, "shape", where) }),
};

export function readOperation(json: JsonValue, where: string, context: PatchContext): BnzonOperation {
  const operation = requireJsonObject(json, where, "an object");
  const name = requireText(operation, "operation", where);
  if (!isOperationName(name)) {
    throw new Error(`${where}.operation "${name}" is unknown. Known operations: ${Object.keys(READERS).join(", ")}.`);
  }
  return READERS[name](operation, where, context);
}

function isOperationName(name: string): name is OperationName {
  return Object.hasOwn(READERS, name);
}

/** The map that an operation changes. Null: it only changes data files. */
export function changedMapOf(operation: BnzonOperation): string | null {
  switch (operation.operation) {
    case "copyObject":
      return operation.toMap;
    case "setDataValue":
    case "appendDataEntry":
    case "useEnvironmentProfile":
    case "useEnvEffect":
    case "addVoxelNpcShape":
      return null;
    default:
      return operation.map;
  }
}

function readSetField(json: JsonObject, where: string, context: PatchContext): SetFieldOperation {
  return {
    operation: "setField",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    list: requireText(json, "list", where),
    objectId: requireText(json, "objectId", where),
    field: parseFieldPath(requireText(json, "field", where), `${where}.field`),
    expected: requireValue(json, "expected", where),
    value: requireValue(json, "value", where),
  };
}

function readAddObject(json: JsonObject, where: string, context: PatchContext): AddObjectOperation {
  const object = requireValue(json, "object", where);
  if (!isBymlHash(object)) {
    throw new Error(`${where}.object must be an object (a hash).`);
  }
  return {
    operation: "addObject",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    list: requireText(json, "list", where),
    object,
  };
}

function readRemoveObject(json: JsonObject, where: string, context: PatchContext): RemoveObjectOperation {
  return {
    operation: "removeObject",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    list: requireText(json, "list", where),
    objectId: requireText(json, "objectId", where),
  };
}

function readAddBanana(json: JsonObject, where: string, context: PatchContext): AddBananaOperation {
  return {
    operation: "addBanana",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    fromMap: ifGiven(json, "fromMap", () => requireStageName(json, "fromMap", where)) ?? null,
    copyOf: requireText(json, "copyOf", where),
    idSeed: requireText(json, "idSeed", where),
    moveTo: requireVector(json, "moveTo", where),
    floor: readBananaFloor(json, where, context),
    ...readGameName(json, where),
    linkIdSeeds: readLinkIdSeeds(json, where),
    saveData: readOptionalBoolean(json, "saveData", where),
    set: readChanges(json, "set", where),
    givenBy: ifGiven(json, "givenBy", () => requireText(json, "givenBy", where)) ?? null,
  };
}

/** The floor of a banana. The patcher gives it for a sublayer, when it knows the number of its floor: 0 until then. */
function readBananaFloor(json: JsonObject, where: string, { isSublayer }: PatchContext): number {
  if (isSublayer) {
    if (json["floor"] !== undefined) {
      throw new Error(`${where}.floor: a sublayer's banana is on the sublayer's floor (the patcher gives it).`);
    }
    return 0;
  }
  const floor = requireNumber(json, "floor", where);
  if (!Number.isInteger(floor) || floor < 0 || floor >= FLOOR_NUMBER_LIMIT) {
    throw new Error(`${where}.floor must be a floor number such as 1101.`);
  }
  return floor;
}

function readAddReturnCannon(json: JsonObject, where: string, context: PatchContext): AddReturnCannonOperation {
  if (!context.isSublayer) {
    throw new Error(`${where}: a return cannon belongs to a sublayer patch (it sends the player up to the floor above).`);
  }
  return {
    operation: "addReturnCannon",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    idSeed: requireText(json, "idSeed", where),
    position: requireVector(json, "position", where),
    rotationY: readDegrees(json, "rotationY", where),
  };
}
