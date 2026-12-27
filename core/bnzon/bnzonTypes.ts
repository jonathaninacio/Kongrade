/**
 * The operations of a .bnzon patch, after they have been read and checked. The patch itself is in patchTypes.ts.
 *
 * An operation changes a map of the game, or one of its data files. It never holds a piece of an original file: it says
 * "copy object X of map Y", and Kongrade Patcher makes the copy from the player's own game.
 *
 * A map has a name, such as "RaceLevelStage". It can have several scenarios: they are versions of the same map, for the
 * steps of the story. The scenarios are numbered from 1. For example, the Rhinodrome has three: before its layer is
 * finished, after, and after the end of the game.
 */

import type { BymlHash, BymlValue } from "../formats/byml/bymlTypes.ts";
import type { Vector3 } from "../geometry/vector3.ts";
import type { AddBananaOperation, AddTalkingNpcOperation, SceneCamera } from "./characterTypes.ts";
import type { TextsByLanguage } from "./gameLanguages.ts";
import type { AddVoxelNpcShapeOperation, UseEnvEffectOperation, UseEnvironmentProfileOperation } from "./moodTypes.ts";
import type { AddVoxelPieceOperation, BakeVoxelShapesOperation } from "./voxelPieceTypes.ts";

/**
 * Where a value is inside an object: its keys, and its places in lists. For example ["Links", "SwitchAreaOn", 0, "Id"].
 * The file writes it as a text: "Links.SwitchAreaOn.0.Id".
 */
export type FieldPath = readonly (string | number)[];

/** The scenarios that an operation changes. */
export type ScenarioSelection = "all" | readonly number[];

/** What an operation that changes the objects of a map says first. */
interface MapChange {
  readonly map: string;
  readonly scenarios: ScenarioSelection;
}

/**
 * The key of a value that stands for an object made earlier by the same patch: { "$node": "<its idSeed>" }.
 *
 * The other keys next to it change this use only, for example { "$node": "door-switch", "LinkType": "Read" }. Two
 * objects share a switch this way: the game keeps a switch inside the links of each object that uses it.
 */
export const NODE_REFERENCE_KEY = "$node";

export interface FieldChange {
  readonly field: FieldPath;
  readonly value: BymlValue;
}

/** Changes one value of an object of the game. The patch stops when the value is not `expected` before the change. */
export interface SetFieldOperation extends MapChange {
  readonly operation: "setField";
  readonly list: string;
  readonly objectId: string;
  readonly field: FieldPath;
  readonly expected: BymlValue;
  readonly value: BymlValue;
}

/** Adds an object that the patch writes whole. */
export interface AddObjectOperation extends MapChange {
  readonly operation: "addObject";
  readonly list: string;
  readonly object: BymlHash;
}

/**
 * Copies an object of the game. The patcher does it in this order:
 *   1. it takes the fields of `remove` out of the copy;
 *   2. it gives new Ids to the copy, and to the objects held in its links;
 *   3. it moves the copy to `moveTo`. The objects held in its links move with it;
 *   4. it changes the fields of `set`;
 *   5. it turns the whole copy by `turnY`.
 *
 * The cameras of the copied objects are copied too: the game stops when it shows an object that has lost its camera.
 */
export interface CopyObjectOperation {
  readonly operation: "copyObject";
  readonly fromMap: string;
  /** Null: the first scenario of the map that has the object. */
  readonly fromScenario: number | null;
  readonly fromList: string;
  readonly objectId: string;
  readonly toMap: string;
  readonly scenarios: ScenarioSelection;
  readonly toList: string;
  /** The text that the Id of the copy is computed from. */
  readonly idSeed: string;
  readonly remove: readonly FieldPath[];
  /**
   * The seeds of the objects held in the links, by link path ("Links.SwitchKeepOpen.0"). Without one, a seed is made
   * from `idSeed` and the name of the link.
   *
   * An object that an earlier copy of the patch has copied already is not copied again. The link leads to that first
   * copy, so two copied objects stay linked to each other.
   */
  readonly linkIdSeeds: ReadonlyMap<string, string>;
  readonly moveTo: Vector3 | null;
  readonly set: readonly FieldChange[];
  /**
   * The palette that the copy takes its materials from, by its name in the game ("LakeLevel00"). It is for an object
   * whose materials are not in the palette of the map. Absent: the copy keeps its own.
   */
  readonly palette?: string | undefined;
  /**
   * True: the copy gets its own place in the save, like the original. For example, a peg that has no place in the save
   * is whole again when DK comes back to the layer.
   */
  readonly saveData?: boolean | undefined;
  /** The turn of the whole copy around the vertical, in degrees. */
  readonly turnY?: number | undefined;
  /**
   * Where some objects held in the links go, by link path, measured from the new place of the copy. The other ones keep
   * their distance to the copy.
   */
  readonly linkedOffsets?: ReadonlyMap<string, Vector3> | undefined;
  /** Where the points of a rail held in the links go, by the link path of the rail. A waterfall has such a rail. */
  readonly railPoints?: ReadonlyMap<string, readonly Vector3[]> | undefined;
  /** Changes to the settings of the cameras, by link path. An empty path is the camera of the copy itself. */
  readonly cameraSet?: ReadonlyMap<string, readonly FieldChange[]> | undefined;
  /** Cameras that take the settings of another object of the game, by link path. `cameraSet` then changes them. */
  readonly cameraFrom?: ReadonlyMap<string, { readonly map: string; readonly objectId: string }> | undefined;
  /** The view of a copied camera zone: what the game shows while DK is inside. */
  readonly camera?: SceneCamera | undefined;
  /** The name that the map shows for a copied checkpoint. */
  readonly checkpointName?: GameNameTexts | undefined;
  /**
   * Objects of this patch that the links of the copy take, by idSeed. They leave the list of the map, and exist only in
   * that link. The game does the same with the enemies that a battle waits for.
   */
  readonly takes?: readonly string[] | undefined;
}

/** A name that the game shows. */
export interface GameNameTexts {
  /** The name in the languages that `names` does not give. */
  readonly name: string;
  readonly names: TextsByLanguage | null;
}

/** Changes one value of a data file. `member` is the file inside the archive, when `file` is an archive. */
export interface SetDataValueOperation {
  readonly operation: "setDataValue";
  readonly file: string;
  readonly member: string | null;
  readonly field: FieldPath;
  /** The value before the change. Null: the field must not exist yet. */
  readonly expected: BymlValue | null;
  readonly value: BymlValue;
}

/** Adds an entry to a list of a data file: a copy of the entry whose fields have the values of `copyWhere`. */
export interface AppendDataEntryOperation {
  readonly operation: "appendDataEntry";
  readonly file: string;
  readonly member: string | null;
  readonly list: FieldPath;
  readonly copyWhere: ReadonlyMap<string, BymlValue>;
  readonly set: readonly FieldChange[];
}

/** Makes a map load more files of the game, such as "Pack/Actor/CannonBarrel.pack": the ones of its new objects. */
export interface AddPreloadEntriesOperation extends MapChange {
  readonly operation: "addPreloadEntries";
  readonly entries: readonly string[];
}

export interface RemoveObjectOperation extends MapChange {
  readonly operation: "removeObject";
  readonly list: string;
  readonly objectId: string;
}

/**
 * Copies a switch of the game, for the objects of the patch to use with { "$node": idSeed }.
 *
 * A switch exists only in the links of the objects that use it. So the copy is not in a list of the map.
 */
export interface CopySwitchOperation {
  readonly operation: "copySwitch";
  readonly map: string;
  readonly fromMap: string;
  readonly fromList: string;
  readonly objectId: string;
  /** Where the switch is in that object, such as "Links.SaveDestroyedOn.0". */
  readonly link: FieldPath;
  readonly idSeed: string;
  /** True for a saved switch: it gets its own place in the save. Without it, the game forgets the switch. */
  readonly saveData: boolean;
  /** True: the save keeps the switch for ever. Otherwise the game resets it when DK goes to another layer. */
  readonly saveKept: boolean;
  /**
   * The idSeed of a banana of this patch. The switch is then on exactly when the player has that banana. It cannot be
   * used with `saveData`.
   */
  readonly savedAsBananaCollected: string | null;
  readonly set: readonly FieldChange[];
}

/**
 * The cannon of a sublayer that sends DK back to the floor above. The patch only says where it stands, and its turn in
 * degrees. Kongrade Patcher makes it when it places the sublayer, because it must aim at the floor above.
 */
export interface AddReturnCannonOperation extends MapChange {
  readonly operation: "addReturnCannon";
  readonly idSeed: string;
  readonly position: Vector3;
  readonly rotationY: number;
}

export type BnzonOperation =
  | SetFieldOperation
  | AddObjectOperation
  | CopyObjectOperation
  | RemoveObjectOperation
  | AddVoxelPieceOperation
  | SetDataValueOperation
  | AppendDataEntryOperation
  | AddPreloadEntriesOperation
  | AddBananaOperation
  | AddTalkingNpcOperation
  | CopySwitchOperation
  | UseEnvEffectOperation
  | AddVoxelNpcShapeOperation
  | BakeVoxelShapesOperation
  | AddReturnCannonOperation
  | UseEnvironmentProfileOperation;
