/**
 * The operations that Kongrade writes in a patch, one type for each.
 *
 * These types describe the JSON text. The patcher reads that text, checks it, and turns it into the types of
 * core/bnzon/bnzonTypes.ts. That second file also has the operations that only a patch written by hand uses.
 *
 * What an operation does is explained there. Here, the comments only say what is particular to the written form. A
 * field that is `undefined` is left out of the text.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import type { MoodSettingsByFile } from "../game/moodSettings.ts";
import type { RainfallPaint } from "../voxel/rain/rainfallAreas.ts";
import type { SolidEffect, SolidForm, SolidRelief } from "../voxel/solids/solidTypes.ts";
import type { WrittenFields, WrittenPoint, WrittenValue } from "./writtenValues.ts";

/**
 * The map an operation changes, and which of its scenarios.
 *
 * The patch of a sublayer writes neither: Kongrade Patcher gives them when it places the sublayer. Without `scenarios`,
 * the operation applies to the scenarios of the patch.
 */
export interface ChangedMap {
  readonly map?: string | undefined;
  readonly scenarios?: readonly number[] | undefined;
}

/** The same as `ChangedMap`, for "copyObject": it calls its map "toMap", because it also has a "fromMap". */
export interface CopyDestination {
  readonly toMap?: string | undefined;
  readonly scenarios?: readonly number[] | undefined;
}

/** Texts by language code ("USen", "EUfr"…). */
export type WrittenTexts = Readonly<Record<string, string>>;

/** A name the game shows: `name` serves in every language that `names` does not have. */
export interface WrittenName {
  readonly name: string;
  readonly names?: WrittenTexts | undefined;
}

/** A fixed camera: the point it looks at, its two angles in degrees, and how far it is from the point. */
export interface WrittenCamera {
  readonly lookAt: WrittenPoint;
  readonly angleH: number;
  readonly angleV: number;
  readonly distance: number;
}

/** An object of the game: the map that has it, and its Id. */
export interface NamedObject {
  readonly map: string;
  readonly objectId: string;
}

/** An object of the game, found in a list of one of its maps. */
interface CopiedObject {
  readonly fromMap: string;
  readonly fromList: string;
  readonly objectId: string;
}

export interface WrittenSetField extends ChangedMap {
  readonly operation: "setField";
  readonly list: string;
  readonly objectId: string;
  readonly field: string;
  readonly expected: WrittenValue;
  readonly value: WrittenValue;
}

export interface WrittenCopyObject extends CopiedObject, CopyDestination {
  readonly operation: "copyObject";
  readonly fromScenario?: number | undefined;
  readonly toList: string;
  readonly idSeed: string;
  readonly remove?: readonly string[] | undefined;
  readonly linkIdSeeds?: Readonly<Record<string, string>> | undefined;
  readonly moveTo: WrittenPoint;
  readonly turnY?: number | undefined;
  readonly linkedOffsets?: Readonly<Record<string, WrittenPoint>> | undefined;
  readonly camera?: WrittenCamera | undefined;
  readonly cameraSet?: Readonly<Record<string, WrittenFields>> | undefined;
  readonly cameraFrom?: Readonly<Record<string, NamedObject>> | undefined;
  readonly checkpointName?: WrittenName | undefined;
  readonly takes?: readonly string[] | undefined;
  readonly palette?: string | undefined;
  readonly saveData?: boolean | undefined;
  readonly set?: WrittenFields | undefined;
}

export interface WrittenCopySwitch extends CopiedObject {
  readonly operation: "copySwitch";
  readonly map?: string | undefined;
  readonly link: string;
  readonly idSeed: string;
  readonly saveData?: boolean | undefined;
  readonly saveKept?: boolean | undefined;
  readonly savedAs?: { readonly bananaCollected: string } | undefined;
  readonly set: WrittenFields;
}

export interface WrittenAddBanana extends ChangedMap, WrittenName {
  readonly operation: "addBanana";
  readonly fromMap: string;
  readonly copyOf: string;
  readonly idSeed: string;
  readonly linkIdSeeds?: Readonly<Record<string, string>> | undefined;
  readonly moveTo: WrittenPoint;
  readonly saveData: boolean;
  readonly givenBy?: string | undefined;
  readonly set: WrittenFields;
}

/** What a character says: `line` serves in every language that `lines` does not have. */
export interface WrittenLine {
  /** How it talks. Absent: in a balloon over its head. */
  readonly talk?: "message" | undefined;
  readonly line: string;
  readonly lines: WrittenTexts;
}

/** Another balloon of a character that has two or three of them: `key` says when it shows. */
export interface WrittenBalloon {
  readonly key: "SwitchLow" | "SwitchHigh" | "BreakOn";
  readonly line: string;
  readonly lines: WrittenTexts;
}

/** Everything a character says. */
export interface WrittenTalk extends WrittenLine {
  readonly afterSwitch?: WrittenLine | undefined;
  readonly thirdLine?: WrittenLine | undefined;
  readonly moreBalloons?: readonly WrittenBalloon[] | undefined;
  readonly givesBanana?: true | undefined;
}

/** What the camera shows at the end of a conversation, and for how many frames. */
export interface WrittenScene {
  readonly waitFrames: number;
  readonly playsOnce?: true | undefined;
  readonly camera: WrittenCamera;
}

export interface WrittenAddTalkingNpc extends ChangedMap, WrittenTalk {
  readonly operation: "addTalkingNpc";
  readonly fromMap?: string | undefined;
  readonly copyOf: string;
  readonly idSeed: string;
  readonly remove?: readonly string[] | undefined;
  readonly moveTo: WrittenPoint;
  readonly scene?: WrittenScene | undefined;
  readonly set: WrittenFields;
}

/** A rain painted on a voxel piece (core/voxel/rain/rainfallAreas.ts). */
export interface WrittenRain extends Omit<RainfallPaint, "center" | "rotation" | "scale"> {
  readonly center: WrittenPoint;
  readonly rotation: WrittenPoint;
  readonly scale: WrittenPoint;
}

/** What every turned piece has: its turn, its stretch, the size of its cells, and the rains painted on it. */
interface TurnedPiece {
  readonly rotation: WrittenPoint;
  readonly scale: WrittenPoint;
  readonly cellSize: number;
  readonly rainfalls: readonly WrittenRain[];
}

/** An element of an imported model: its STL file in the package, and the material it is made of. */
export interface WrittenModelElement {
  readonly file: string;
  readonly material: string;
}

/** A piece made from a piece of the game. `materials` says which material each one becomes. */
export interface WrittenDerivedPiece extends TurnedPiece {
  readonly piece: string;
  readonly materials?: Readonly<Record<string, string>> | undefined;
}

/** A piece made from an imported model. */
export interface WrittenModelPiece extends TurnedPiece {
  readonly elements: readonly WrittenModelElement[];
}

/** A Write, Erase or Dig block (core/voxel/solids/solidTypes.ts). */
export interface WrittenSolid {
  readonly form: SolidForm;
  readonly effect: SolidEffect;
  readonly center: WrittenPoint;
  readonly size: WrittenPoint;
  readonly rotation: WrittenPoint;
  readonly material: string;
  readonly model?: readonly WrittenModelElement[] | undefined;
  readonly sides?: number | undefined;
  readonly rounding?: number | undefined;
  readonly relief?: SolidRelief | undefined;
}

/** A piece made of Write blocks, cut by the Erase and Dig blocks. */
export interface WrittenSolidPiece extends TurnedPiece {
  readonly solids: readonly WrittenSolid[];
}

/** An upright cylinder in the frame of its piece (core/voxel/shapes.ts), hollow when it has an `innerRadius`. */
export interface WrittenCylinder {
  readonly shape: "cylinder";
  readonly centerX: number;
  readonly centerZ: number;
  readonly baseY: number;
  readonly height: number;
  readonly radius: number;
  readonly innerRadius?: number | undefined;
  readonly material: string;
}

export interface WrittenAddVoxelPiece extends ChangedMap {
  readonly operation: "addVoxelPiece";
  readonly name: string;
  readonly partsType: string;
  readonly position: WrittenPoint;
  readonly rotationY?: number | undefined;
  readonly idSeed: string;
  readonly comment: string;
  // Exactly one of the four says what the piece is made of.
  readonly derived?: WrittenDerivedPiece | undefined;
  readonly model?: WrittenModelPiece | undefined;
  readonly solids?: WrittenSolidPiece | undefined;
  readonly shapes?: readonly WrittenCylinder[] | undefined;
  readonly objectModel?: NamedObject | undefined;
  readonly palette?: string | undefined;
  readonly removeActorDecor?: true | undefined;
  readonly set?: WrittenFields | undefined;
}

export interface WrittenAddReturnCannon {
  readonly operation: "addReturnCannon";
  readonly idSeed: string;
  readonly position: WrittenPoint;
  readonly rotationY: number;
}

export interface WrittenAddPreloadEntries extends ChangedMap {
  readonly operation: "addPreloadEntries";
  readonly entries: readonly string[];
}

export interface WrittenAddVoxelNpcShape {
  readonly operation: "addVoxelNpcShape";
  readonly shape: string;
}

/** A file of the game's data, and the document it holds. */
interface DataFile {
  readonly file: string;
  readonly member: string;
}

export interface WrittenSetDataValue extends DataFile {
  readonly operation: "setDataValue";
  readonly field: string;
  readonly isNew: true;
  readonly value: WrittenValue;
}

export interface WrittenAppendDataEntry extends DataFile {
  readonly operation: "appendDataEntry";
  readonly list: string;
  readonly copyWhere: WrittenFields;
  readonly set: WrittenFields;
}

export interface WrittenUseEnvEffect {
  readonly operation: "useEnvEffect";
  readonly map: string;
  readonly effect: string;
}

export interface WrittenUseEnvironmentProfile {
  readonly operation: "useEnvironmentProfile";
  readonly environment: string;
  readonly name: string;
  readonly fromEnvironment: string;
  readonly profile: string;
  readonly kinds?: readonly string[] | undefined;
  readonly settings?: MoodSettingsByFile | undefined;
  readonly noGlow?: true | undefined;
  readonly levelGrading?: true | undefined;
}

/** An operation of a patch, as Kongrade writes it. */
export type WrittenOperation =
  | WrittenSetField
  | WrittenCopyObject
  | WrittenCopySwitch
  | WrittenAddBanana
  | WrittenAddTalkingNpc
  | WrittenAddVoxelPiece
  | WrittenAddReturnCannon
  | WrittenAddPreloadEntries
  | WrittenAddVoxelNpcShape
  | WrittenSetDataValue
  | WrittenAppendDataEntry
  | WrittenUseEnvEffect
  | WrittenUseEnvironmentProfile;
