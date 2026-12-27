/**
 * One operation of a sublayer, once the sublayer is in the map of the floor above: every place and every turn follows.
 */

import { float32Of, float32Value } from "../../formats/byml/bymlNumbers.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { BnzonOperation, CopyObjectOperation, FieldChange } from "../bnzonTypes.ts";
import type { AddBananaOperation, AddTalkingNpcOperation } from "../characterTypes.ts";
import { turnRotation, wrapDegrees } from "../turnAround.ts";
import { type AddVoxelPieceOperation, isTurnedSource } from "../voxelPieceTypes.ts";
import { type NewFloor, placed, turnedCamera } from "./placing.ts";

/**
 * The operation, moved and turned as `floor` says. Null for a return cannon: it needs the floor above, so it is made
 * elsewhere (returnCannon.ts).
 */
export function placedOperation(operation: BnzonOperation, floor: NewFloor): BnzonOperation | null {
  const { map, scenarios } = floor;
  switch (operation.operation) {
    case "copyObject":
      return placedCopy(operation, floor);
    case "addVoxelPiece":
      return placedPiece(operation, floor);
    case "addTalkingNpc":
      return placedCharacter(operation, floor);
    case "addBanana":
      return placedBanana(operation, floor);
    case "addPreloadEntries":
      return { ...operation, map, scenarios };
    case "copySwitch":
      return { ...operation, map };
    case "setDataValue":
    case "appendDataEntry":
    case "useEnvironmentProfile":
    case "useEnvEffect":
    case "addVoxelNpcShape":
      return operation;
    case "addReturnCannon":
      return null;
    case "setField":
    case "removeObject":
    case "addObject":
    case "bakeVoxelShapes":
      throw new Error(`a sublayer cannot hold "${operation.operation}" (it changes or bakes into what the map already has).`);
  }
}

function placedCopy(copy: CopyObjectOperation, { map, scenarios, placing }: NewFloor): CopyObjectOperation {
  if (copy.moveTo === null) {
    return { ...copy, toMap: map, scenarios };
  }
  return {
    ...copy,
    ...(copy.camera === undefined ? {} : { camera: turnedCamera(copy.camera, placing) }),
    toMap: map,
    scenarios,
    moveTo: placed(copy.moveTo, placing),
    turnY: (copy.turnY ?? 0) + placing.turn,
  };
}

function placedPiece(piece: AddVoxelPieceOperation, { map, scenarios, placing }: NewFloor): AddVoxelPieceOperation {
  const { source } = piece;
  const position = placed(piece.position, placing);
  if (!isTurnedSource(source)) {
    return { ...piece, map, scenarios, position, rotationY: wrapDegrees(piece.rotationY + placing.turn) };
  }
  const rainfalls = source.rainfalls.map((rain) => ({ ...rain, center: placed(rain.center, placing), rotation: turnRotation(rain.rotation, placing.turn) }));
  return { ...piece, map, scenarios, position, source: { ...source, rotation: turnRotation(source.rotation, placing.turn), rainfalls } };
}

function placedCharacter(npc: AddTalkingNpcOperation, { map, scenarios, placing }: NewFloor): AddTalkingNpcOperation {
  return {
    ...npc,
    map,
    scenarios,
    // Without a map of its own, it is copied from the map of the floor above.
    fromMap: npc.fromMap ?? map,
    moveTo: placed(npc.moveTo, placing),
    set: withTurn(npc.set, placing.turn),
    ...(npc.scene === undefined || npc.scene === null ? {} : { scene: { ...npc.scene, camera: turnedCamera(npc.scene.camera, placing) } }),
  };
}

function placedBanana(banana: AddBananaOperation, { map, scenarios, placing, number }: NewFloor): AddBananaOperation {
  return {
    ...banana,
    map,
    scenarios,
    floor: number,
    fromMap: banana.fromMap ?? map,
    moveTo: placed(banana.moveTo, placing),
    set: withTurn(banana.set, placing.turn),
  };
}

/**
 * The changes with their "Rotate" turned. The editor always writes its three axes. Without them, the turn of the object
 * is not known here, so nothing changes.
 */
function withTurn(set: readonly FieldChange[], turn: number): readonly FieldChange[] {
  const axes = ["Rotate.X", "Rotate.Y", "Rotate.Z"].map((name) => set.find(({ field }) => field.join(".") === name));
  const [x, y, z] = axes.map((change) => (float32Of(change?.value)));
  if (turn === 0 || typeof x !== "number" || typeof y !== "number" || typeof z !== "number") {
    return set;
  }
  const turned: Vector3 = turnRotation([x, y, z], turn);
  return set.map((change) => {
    const angle = turned[axes.indexOf(change)];
    return angle === undefined ? change : { field: change.field, value: float32Value(angle) };
  });
}

