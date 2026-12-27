/**
 * The models of the barrels that the user places. They are read in the files of the game.
 */

import * as THREE from "three";
import { LONE_BARREL_MODEL } from "../../viewer/blocks/barrel/barrelBlock.ts";
import { RETURN_CANNON_KEY, RETURN_CANNON_NAME } from "../../viewer/blocks/blockKeys.ts";
import { RETURN_CANNON_MODEL } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import type { CapturedElement } from "../../viewer/catalogue/capturedAsset.ts";
import { barrelOnBase } from "../scene/barrelDrawing.ts";
import { drawingGroup } from "../scene/drawingGroup.ts";
import { api } from "../window/viewerApi.ts";
import { capturedAsObject } from "./modElements.ts";
import { modModel } from "./modPieces.ts";

/** The barrel that sends DK back to the floor above. Null when its model cannot be read. */
export function returnCannonModel(): Promise<THREE.Object3D | null> {
  return modelNamed(RETURN_CANNON_MODEL);
}

/** A barrel, alone or on its base. */
export async function barrelModel(isAlone: boolean): Promise<THREE.Object3D | null> {
  const [base, barrel] = await Promise.all([isAlone ? null : returnCannonModel(), modelNamed(LONE_BARREL_MODEL)]);
  if (isAlone) {
    return barrel;
  }
  return base === null || barrel === null ? base : barrelOnBase(base, barrel);
}

async function modelNamed(modelName: string): Promise<THREE.Object3D | null> {
  const parts = modModel(await api.objectModel(modelName, 0), capturedAsObject(cannon(modelName), { pieceGeometry: null, piecePrimitive: null, modelName }));
  return parts.length === 0 ? null : drawingGroup(parts);
}

/** The barrel as an object of a map, which is what gives a model its look. */
function cannon(modelName: string): CapturedElement {
  return {
    id: RETURN_CANNON_KEY,
    list: "ObjectList",
    className: RETURN_CANNON_MODEL,
    unitName: RETURN_CANNON_MODEL,
    label: RETURN_CANNON_NAME,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    modelName,
    links: [],
    fields: {},
  };
}
