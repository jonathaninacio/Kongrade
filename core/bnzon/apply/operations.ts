/**
 * Applies the operations of a patch. Each kind of operation has its own function, in a file of this folder.
 */

import type { BnzonOperation } from "../bnzonTypes.ts";
import { bakeVoxelShapes } from "./bakedShapes.ts";
import { addBanana } from "./bananas.ts";
import { copyObject } from "./copiedObject.ts";
import { copySwitch } from "./copiedSwitch.ts";
import { appendDataEntry, setDataValue } from "./dataFiles.ts";
import { useEnvEffect } from "./envEffect.ts";
import { useEnvironmentProfile } from "./environmentProfile.ts";
import { addObject, removeObject, setField } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";
import { addPreloadEntries } from "./preloads.ts";
import { addTalkingNpc } from "./talkingNpc.ts";
import { addVoxelNpcShape } from "./voxelNpcShape.ts";
import { addVoxelPiece } from "./voxelPieces.ts";

type OperationByName = { readonly [Operation in BnzonOperation as Operation["operation"]]: Operation };
type ApplyByName = { readonly [Name in keyof OperationByName]: (run: PatchRun, operation: OperationByName[Name]) => void };

const APPLY: ApplyByName = {
  setField,
  addObject,
  copyObject,
  removeObject,
  addVoxelPiece,
  setDataValue,
  appendDataEntry,
  addPreloadEntries,
  addBanana,
  addTalkingNpc,
  copySwitch,
  bakeVoxelShapes,
  useEnvironmentProfile,
  useEnvEffect,
  addVoxelNpcShape,
  // This one is replaced by others when its sublayer is placed, because it needs the floor above.
  addReturnCannon: () => {
    throw new Error("a return cannon is made when its sublayer is placed under the floor above.");
  },
};

/** Applies an operation. `name` is its kind. */
export function applyOperation<Name extends keyof OperationByName>(run: PatchRun, name: Name, operation: OperationByName[Name]): void {
  APPLY[name](run, operation);
}
