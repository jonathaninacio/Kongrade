/**
 * The operations that add a banana or a character that talks, after they have been read and checked.
 */

import type { Vector3 } from "../geometry/vector3.ts";
import type { FieldChange, FieldPath, ScenarioSelection } from "./bnzonTypes.ts";
import type { TextsByLanguage } from "./gameLanguages.ts";

/**
 * Adds a banana that DK can collect: a copy of a banana of the game, with its name, and its line in the game's list of
 * bananas.
 */
export interface AddBananaOperation {
  readonly operation: "addBanana";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  /** The map of the copied banana. Null: `map`. */
  readonly fromMap: string | null;
  readonly copyOf: string;
  readonly idSeed: string;
  readonly moveTo: Vector3;
  /** The number of its floor, which must be in the game's list of bananas. */
  readonly floor: number;
  /** The name in the languages that `names` does not give. */
  readonly name: string;
  readonly names: TextsByLanguage | null;
  /** The seeds of the objects held in its links (`CopyObjectOperation.linkIdSeeds`). */
  readonly linkIdSeeds: ReadonlyMap<string, string>;
  /**
   * True: the banana gets its place in the save. Without it, DK can take the banana, but his collection never shows it.
   */
  readonly saveData: boolean;
  readonly set: readonly FieldChange[];
  /**
   * The idSeed of the character that gives this banana, which the patch adds before it. Null: the banana is in the map.
   *
   * A given banana exists only in a link of its character, as in the game.
   */
  readonly givenBy: string | null;
}

/** What a character says. */
export interface SpokenText {
  /** The text in the languages that `lines` does not give. The game does not cut the lines: "\n" separates them. */
  readonly line: string;
  readonly lines: TextsByLanguage | null;
}

/**
 * How a character talks. "balloon": a balloon shows when DK passes by. "message": DK must talk to the character. Only a
 * "message" can start something when it ends.
 */
export const TALK_KINDS = ["balloon", "message"] as const;
export type TalkKind = (typeof TALK_KINDS)[number];

export interface NpcLine extends SpokenText {
  readonly talk: TalkKind;
  /** The message of the game that a "message" takes its settings from. Null: the patcher finds one. */
  readonly messageModel: string | null;
}

/**
 * The other balloons of a character that has two or three. The first two follow switches. The use of the last is not
 * known.
 */
export const MORE_BALLOON_KEYS = ["SwitchLow", "SwitchHigh", "BreakOn"] as const;
export type MoreBalloonKey = (typeof MORE_BALLOON_KEYS)[number];

export interface MoreBalloon extends SpokenText {
  readonly key: MoreBalloonKey;
}

/** The end of the game's name for the third line of a conversation. */
export const THIRD_LINE_SUFFIX = "Third";

/** Adds a character that talks: a copy of a character of the game, with lines of its own. */
export interface AddTalkingNpcOperation extends NpcLine {
  readonly operation: "addTalkingNpc";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  /** The map of the copied character. Null: `map`. */
  readonly fromMap: string | null;
  readonly copyOf: string;
  readonly idSeed: string;
  readonly moveTo: Vector3;
  /** What it says once its switch is on. */
  readonly afterSwitch: NpcLine | null;
  /** What it says once DK has the banana that it gives. */
  readonly thirdLine: SpokenText | null;
  /**
   * True: the character gives a banana. It offers it with `line`, gives it with `afterSwitch`, and then says
   * `thirdLine`. The patch must also add that banana, with `givenBy`.
   */
  readonly givesBanana: boolean;
  readonly moreBalloons: readonly MoreBalloon[];
  /** Fields that are taken out of the copy: the links to a step of the story, for example. */
  readonly remove: readonly FieldPath[];
  /**
   * Parts of the character that the copy does not have, by the name of their archive: the flying pod of a Void, for
   * example.
   */
  readonly withoutSubActors: readonly string[];
  /** A body made by the author, for a character made of voxels. Null: the body that it has in the game. */
  readonly silhouette: NpcSilhouette | null;
  /** What the game shows after the conversation. */
  readonly scene?: NpcScene | null | undefined;
  readonly set: readonly FieldChange[];
}

/**
 * A scene that a conversation ends with. The camera goes to its place, and the switch of the character turns on. The
 * camera then waits, and comes back to DK.
 */
export interface NpcScene {
  /** How long the camera waits, in frames: 60 a second. */
  readonly waitFrames: number;
  /**
   * Whether the scene stops playing once the link `NewSwitchEventChange2` of the character is on. The switch of its
   * second line must then be in the link `NewSwitchEventChange`.
   */
  readonly playsOnce: boolean;
  readonly camera: SceneCamera;
}

/** A camera that does not move. */
export interface SceneCamera {
  /** The point that it looks at. */
  readonly lookAt: Vector3;
  /** Its side around that point, in degrees: 0 is towards +Z, and 90 towards +X. */
  readonly angleH: number;
  /** Its height above that point, in degrees: 0 is level, and 90 is right above. */
  readonly angleV: number;
  /** Its distance to that point, in metres. */
  readonly distance: number;
}

/** What the body of a silhouette follows: the place of the character, or the joint of its body. */
export const SILHOUETTE_FOLLOWS = ["place", "joint"] as const;
export type SilhouetteFollow = (typeof SILHOUETTE_FOLLOWS)[number];
/** What holds the eyes of a silhouette. */
export const SILHOUETTE_EYES = ["body", "joint"] as const;
export type SilhouetteEyes = (typeof SILHOUETTE_EYES)[number];
/** The movements of a silhouette: the smallest ones of the voxel characters, or all those of the game. */
export const SILHOUETTE_ANIMATIONS = ["small", "game"] as const;
export type SilhouetteAnimations = (typeof SILHOUETTE_ANIMATIONS)[number];
export const SILHOUETTE_BODY_LOOKS = ["rocket"] as const;
export type SilhouetteBodyLook = (typeof SILHOUETTE_BODY_LOOKS)[number];

/** A body made by the author, for a copied voxel character. DK can break it, and it comes back. */
export interface NpcSilhouette {
  /**
   * The 3D models of the body: STL files of the package, in metres, with Y up. The character stands at 0, 0, 0 and
   * looks towards +Z.
   *
   * The body should start 1 m above the feet. The character stands on a small collision there, and its movements lower
   * the body by up to 40 cm.
   */
  readonly models: readonly string[];
  /** Absent: "place". The body then moves with the character, but does not lean with it. */
  readonly follow?: SilhouetteFollow | undefined;
  /** For tests: the number that the game gives to the skin of the eyes and of the legs. Absent: 0. */
  readonly materialId?: number | undefined;
  /** Absent: "joint". With "body", the eyes did not show in the game. */
  readonly eyes?: SilhouetteEyes | undefined;
  /**
   * The voxel material of each model, by its file, such as "VoxelNPC012". Without one, a model has the copied
   * character's.
   */
  readonly materials?: Readonly<Record<string, string>> | undefined;
  /** Where the eyes are, in metres from the feet. Absent: where the game has them, 3.7 m up and 1 m in front. */
  readonly eyesAt?: Vector3 | undefined;
  /** Absent: "small". The body leans the least with them. */
  readonly animations?: SilhouetteAnimations | undefined;
  /** For tests: the look of the rocket that the body is made from. Absent: a plain look. */
  readonly bodyLook?: SilhouetteBodyLook | undefined;
}
