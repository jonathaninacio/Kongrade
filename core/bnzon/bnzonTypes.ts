/**
 * The typed content of a .bnzon patch, after it has been read and checked.
 *
 * A patch is a list of operations on the game's maps and data files. It never holds a piece of an original file: to
 * reuse an object of the game, the patch says "copy object X of map Y", and the copy is made from the player's own
 * game files.
 *
 * A map is named by its stage name, for example "RaceLevelStage". It lives in "StageData/<name>.alsarc.zs" and its
 * document is "<name>.byml". A map document holds one or more scenarios: versions of the map for the steps of the
 * story. Scenarios are numbered from 1, in the order of the map, as the game's stage settings number them. For
 * RaceLevelStage: 1 = before the layer is cleared, 2 = after it is cleared, 3 = after the ending (post-game).
 * An operation applies to all scenarios, or only to the ones it lists.
 */

import type { BymlHash, BymlValue } from "../formats/byml/bymlTypes.ts";
import type { RainfallPaint } from "../voxel/rainfallPaint.ts";
import type { Shape } from "../voxel/shapes.ts";
import type { Solid } from "../voxel/solids.ts";

/**
 * A solid as the patch gives it: a "model" solid names its elements' STL files (below "assets/") and material slots
 * instead of holding their triangles; the patcher reads them from the package (`mesh`).
 */
export type PatchSolid = Omit<Solid, "mesh"> & { readonly model?: readonly { readonly file: string; readonly material: string }[] };
import type { Vector3 } from "../voxel/voxelGrid.ts";

/** The only format version this code reads and writes. */
export const BNZON_FORMAT_VERSION = 1;
export const BNZON_FORMAT_NAME = "bnzon";

/**
 * A path to a value inside an object: keys and array positions, for example ["Translate", "Y"] or
 * ["Links", "SwitchAreaOn", 0, "Id"]. In the JSON it is written as text: "Translate.Y", "Links.SwitchAreaOn.0.Id".
 */
export type FieldPath = readonly (string | number)[];

/** Which scenarios of a map an operation changes: all of them, or a list of scenario numbers (from 1). */
export type ScenarioSelection = "all" | readonly number[];

/**
 * Values in a patch can name an object that an earlier operation of the same patch created: { "$node": "<idSeed>" }
 * stands for that object (found by the identifier computed from the seed), and other keys next to "$node" change fields
 * of this use only (for example { "$node": "door-switch", "LinkType": "Read" }). This is how two objects share one
 * switch: the game stores a switch inside the links of every object that uses it.
 */
export const NODE_REFERENCE_KEY = "$node";

/** Changes one value of an existing object. `expected` is the value before the change: if it differs, the patch stops. */
export interface SetFieldOperation {
  readonly operation: "setField";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  readonly list: string;
  readonly objectId: string;
  readonly field: FieldPath;
  readonly expected: BymlValue;
  readonly value: BymlValue;
}

/** Adds a new object, fully written in the patch, at the end of a list. */
export interface AddObjectOperation {
  readonly operation: "addObject";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  readonly list: string;
  readonly object: BymlHash;
}

/** A change of one value: the field path and its new value. */
export interface FieldChange {
  readonly field: FieldPath;
  readonly value: BymlValue;
}

/**
 * Copies an object of the game (from any map) into a map. The object is taken from scenario `fromScenario` of the
 * source map, or from the first scenario that has it when `fromScenario` is null. Then, in this order:
 *   1. the fields listed in `remove` are taken out of the copy (for example a link that means nothing in the new map);
 *   2. the copy and the objects in its links get new identifiers. The copy's come from `idSeed`; a linked object's come
 *      from its entry in `linkIdSeeds` (by link path, such as "Links.SwitchKeepOpen.0") or else from
 *      "<idSeed>/<link name><position>". A linked object that an earlier copy of this patch already copied (same
 *      source map, same identifier) is not copied again: the link points to that earlier copy, so copied objects stay
 *      linked to each other;
 *   3. with `moveTo`, the copy goes there and its linked objects move by the same offset;
 *   4. the fields listed in `set` are changed.
 * The camera settings of the copied objects ("tickets" of the source map's camera file) are copied with them, moved by
 * the same offset as their object: without them, the game stops when it shows such an object.
 */
export interface CopyObjectOperation {
  readonly operation: "copyObject";
  readonly fromMap: string;
  readonly fromScenario: number | null;
  readonly fromList: string;
  readonly objectId: string;
  readonly toMap: string;
  readonly scenarios: ScenarioSelection;
  readonly toList: string;
  readonly idSeed: string;
  readonly remove: readonly FieldPath[];
  readonly linkIdSeeds: ReadonlyMap<string, string>;
  readonly moveTo: Vector3 | null;
  readonly set: readonly FieldChange[];
  /**
   * The palette the copy reads its material slots in, by the game's preset name ("LakeLevel00"): the patcher adds it
   * to the scene's palette list (as `addVoxelPiece`'s `palette`) and gives the copy its key ("MaterialPresetKeyName").
   * For a water piece copied whole (the lagoon's floating balls, 2026-12-18): the Rhinodrome's palette has no Water.
   * Absent: the copy keeps its own key.
   */
  readonly palette?: string;
  /**
   * The copy gets its own case in the save data list, like the original's: a member named murmur3 of its Id or of its
   * Guid (whichever the original has). A peg (SinkholeGenerator) saves "destroyed" that way, by its Id: without its
   * case, the copy is back after a change of stratum (found in game). False when absent.
   */
  readonly saveData?: boolean;
  /**
   * With `moveTo`: after `set`, the copy is turned by this angle (degrees) around the vertical through its place, its
   * linked objects (except earlier copies) around it too, places and "Rotate" alike (core/bnzon/turnAround.ts). The
   * placing of a sublayer turns it so (core/bnzon/placeSublayer.ts). Absent: not turned. Camera tickets are only moved.
   */
  readonly turnY?: number;
  /**
   * With `moveTo`: where some linked objects go, by link path ("Links.RecycleTarget.0"), as offsets from the copy's new
   * place, applied after `moveTo` and before `set` and `turnY` (so a turn turns them around the copy too). Without it, a
   * linked object keeps its distance to the copy. A RecycleVoxel's box B is such a linked object.
   */
  readonly linkedOffsets?: ReadonlyMap<string, Vector3>;
  /**
   * With `moveTo`: where the points of a rail in the copy's links go, by the rail's link path
   * ("Links.WaterFlowGraphRail.0"), as offsets from the copy's new place, one per node of the rail, in its order; each
   * edge's two control points go with its two ends (a straight rail). Applied with `linkedOffsets`. A water flow's rail
   * (a waterfall: two points, one above the other) is shaped so.
   */
  readonly railPoints?: ReadonlyMap<string, readonly Vector3[]>;
  /**
   * Changes to the camera settings ("tickets" of the map's camera file) copied with the copy, by object: "" for the copy
   * itself, else a link path ("Links.LevelIntroCamera.0"); each a list of field changes inside the ticket
   * ("Param.Poser.AngleV"…). A floor intro's framing is set so (to define the intro camera's view).
   * Applied after the tickets are moved; an object without a ticket is refused.
   */
  readonly cameraSet?: ReadonlyMap<string, readonly FieldChange[]>;
  /**
   * Tickets taken from another object instead of the original's (key "cameraFrom": { "<"" or link path>": { "map",
   * "objectId" } }): the copy (or its linked object there) gets that object's camera ticket, then "cameraSet". To give
   * a copied camera another kind of camera (the floor intro's rail camera).
   */
  readonly cameraFrom?: ReadonlyMap<string, { readonly map: string; readonly objectId: string }>;
  /**
   * The fixed camera of a copied camera zone (key "camera": { "lookAt", "angleH", "angleV", "distance" }): what it shows
   * while DK is inside, in the patch's places (turned and moved with a sublayer, as an NPC's "scene"). Set after
   * "cameraSet"; a copy whose own camera is not a fixed one is refused.
   */
  readonly camera?: SceneCamera;
  /**
   * A copied checkpoint's name on the map (key "checkpointName": { "name", "names" }): its message
   * "<its Id>_<its kind>" is added to `toMap`'s places ("Glossary/LevelMsg/Develop/<map>/Location"), as the game names
   * its own. A map without such texts leaves it without a name.
   */
  readonly checkpointName?: GameNameTexts;
  /**
   * Objects this patch made before (their idSeeds, key "takes") that the copy's links hold (as { "$node": … }): they
   * leave the map's list, and exist only in that link, as the game writes the enemies an AllDeadWatcher watches (never
   * placed too: read in its maps, 2026-12-22; the watcher makes them itself).
   */
  readonly takes?: readonly string[];
}

/** A name the game shows, given by a mod. */
export interface GameNameTexts {
  readonly name: string;
  /** The name in some languages (by code, such as "EUfr"), or null: `name` in all of them. */
  readonly names: Readonly<Record<string, string>> | null;
}

/**
 * Changes one value in a data file of the game (not a map): a BYML file, or a BYML file inside a SARC archive
 * (`member`). `expected` is the value before the change; null means that the field must not exist yet (it is added).
 */
export interface SetDataValueOperation {
  readonly operation: "setDataValue";
  readonly file: string;
  readonly member: string | null;
  readonly field: FieldPath;
  readonly expected: BymlValue | null;
  readonly value: BymlValue;
}

/**
 * Adds an entry at the end of a list in a data file: a copy of the one entry of that list whose fields have the values
 * in `copyWhere`, with the changes in `set`.
 */
export interface AppendDataEntryOperation {
  readonly operation: "appendDataEntry";
  readonly file: string;
  readonly member: string | null;
  readonly list: FieldPath;
  readonly copyWhere: ReadonlyMap<string, BymlValue>;
  readonly set: readonly FieldChange[];
}

/**
 * Adds game files to a map's preload lists (one list per scenario), for objects that the map did not use before.
 * Paths are written as in the lists, without ".zs", for example "Pack/Actor/CannonBarrel.pack".
 */
export interface AddPreloadEntriesOperation {
  readonly operation: "addPreloadEntries";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  readonly entries: readonly string[];
}

/**
 * Adds a profile `name` to a level's environment file ("Env/<environment>…genvb"): a copy of its Default profile, whose
 * files of the kinds `kinds` (".baglccr" colours, ".baglblm" bloom, ".bprojgfxbase" graphics base…) are those of the
 * profile `profile` of another level's environment file ("Env/<fromEnvironment>…genvb"), added under the new profile's
 * own names. A floor area naming it (GraphicsEnvName) then shows that mood on its floor.
 */
export interface UseEnvironmentProfileOperation {
  readonly operation: "useEnvironmentProfile";
  readonly environment: string;
  readonly name: string;
  readonly fromEnvironment: string;
  readonly profile: string;
  /** Absent: every kind the profile has (that Default has too). */
  readonly kinds?: readonly string[];
  /** Settings changed in the borrowed files (see EnvironmentSettings). */
  readonly settings?: EnvironmentSettings;
  /**
   * True: without the glow, its bloom file (".baglblm") that of `NO_GLOW_BLOOM` (the black desert's), whatever the
   * profile borrowed (seen in game: the Rhinodrome's bloom makes its pale sky glow).
   */
  readonly noGlow?: true;
  /**
   * True: the colour grading file (".baglccr") is `environment`'s own, its Default profile's, whatever the profile
   * borrowed; its settings are changed in that copy. The grading is a chain of steps each level orders its own way, so
   * a setting's hash means brightness, contrast or saturation only in the level's own (seen in game).
   */
  readonly levelGrading?: true;
}

/** Where the bloom without glow comes from (`noGlow`): DesertLevel01Black of the desert (seen in game). */
export const NO_GLOW_BLOOM = { environment: "DesertLevel", profile: "DesertLevel01Black", kind: "baglblm" } as const;

/**
 * Makes a level load an ambient effect of the game ("EnvEffectIceLevelBlizzard": snowflakes, confetti, leaves…), so an
 * area can show it (its "EnvEffectObjId"): in each scenario's scene settings ("Pack/SceneParam/<map>ScenarioNN.pack"),
 * the effect is added to the EnvironmentalEffectSettings' "UsedSettings" and its EffectParam member copied from a
 * level that has it; and it is added to the level's preload lists. Nothing of the level is taken away.
 */
export interface UseEnvEffectOperation {
  readonly operation: "useEnvEffect";
  readonly map: string;
  readonly effect: string;
}

/**
 * Adds one body shape of DK Island's voxel NPCs ("VoxelBodyDodgeBoy") to the shapes every other map has, for a copy of
 * an NPC of the island in another map: without it the game crashes (core/patcher/voxelNpcShapes.ts). An addition the
 * user accepted (2026-12-16): the shapes already there are not changed. Nothing is done when the shape is already there
 * (another mod added it).
 */
export interface AddVoxelNpcShapeOperation {
  readonly operation: "addVoxelNpcShape";
  readonly shape: string;
}

/** A sublayer's ambient effect: "none" (the level's taken away on its floor) or an effect of the game's name. */
export type PatchEnvEffect = "none" | string;

/** A setting's new value: a number, a boolean, or a vector's or colour's numbers. */
export type EnvironmentSettingValue = number | boolean | readonly number[];
/**
 * Settings changed in a borrowed mood's files: by kind ("bprojgfxbase"), then by the setting's hash (8 hex digits, as
 * the file stores its names).
 */
export type EnvironmentSettings = Readonly<Record<string, Readonly<Record<string, EnvironmentSettingValue>>>>;

/** Removes an existing object. */
export interface RemoveObjectOperation {
  readonly operation: "removeObject";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  readonly list: string;
  readonly objectId: string;
}

/**
 * Where the voxel data of a new piece comes from:
 *   - "shapes": simple shapes written in the patch; the patcher builds the voxel data on the player's computer;
 *   - "asset": the author's own voxel files, in the package's "assets/" folder (for a piece that shapes cannot
 *     describe, such as a sculpted mountain). `geometry` is the description archive and `voxelData` the archive of
 *     .vgeob files, both as paths below "assets/", not compressed;
 *   - "derived": a piece of the player's game, read at install, with shape rains painted on it as the game paints them
 *     on its precomputed terrain (core/voxel/rainfallPaint.ts): the game never paints a piece created on the fly. The
 *     piece is placed with `rotation` and `scale` (the operation's `rotationY` must then be 0), and keeps the game
 *     piece's actor pack (its visibility box, its decorations); no game file goes into the mod. With `cellSize`, the
 *     piece is first made again on a grid of that cell (a coarser grid is much lighter); null keeps the game's grid.
 *     With `materials`, its material slots are changed (slot → slot, two slots joined when they become one) before
 *     the rains are painted;
 *   - "model": the author's own 3D models (binary STL files in the package's "assets/" folder, one per element, each
 *     in its material slot), turned into voxels on the player's computer (core/voxel/meshPiece.ts) on a grid of
 *     `cellSize`, then painted with the rains as a derived piece, and placed with `rotation` and `scale` (the
 *     operation's `rotationY` must then be 0). Made by Kongrade Editor's Import environment;
 *   - "solids": Write, Erase and Dig solids (cubes, spheres, upright cylinders, models, turned and stretched; core/voxel/solids.ts)
 *     in the piece's own frame, made into voxels on the player's computer on a grid of `cellSize` (the Write solids
 *     joined, the Erase and Dig ones cutting them), painted with the rains, and placed with `rotation` and `scale` (the
 *     operation's `rotationY` must then be 0). Made by Kongrade Editor's Create (its Write / Erase / Dig blocks).
 */
export type VoxelPieceSource =
  | { readonly kind: "shapes"; readonly shapes: readonly Shape[] }
  | { readonly kind: "asset"; readonly geometry: string; readonly voxelData: string }
  | {
      readonly kind: "derived";
      readonly piece: string;
      readonly rotation: Vector3;
      readonly scale: Vector3;
      readonly cellSize: number | null;
      /** The slot each of the game piece's slots becomes before the rains ("Rock_Type_00" → "Grass_Type_01"). */
      readonly materials: Readonly<Record<string, string>>;
      readonly rainfalls: readonly RainfallPaint[];
    }
  | {
      readonly kind: "model";
      /** Each model: its STL file (a path below "assets/") and its material slot ("Rock_Type_00"). */
      readonly elements: readonly { readonly file: string; readonly material: string }[];
      readonly rotation: Vector3;
      readonly scale: Vector3;
      readonly cellSize: number;
      readonly rainfalls: readonly RainfallPaint[];
    }
  | {
      readonly kind: "solids";
      readonly solids: readonly PatchSolid[];
      readonly rotation: Vector3;
      readonly scale: Vector3;
      readonly cellSize: number;
      readonly rainfalls: readonly RainfallPaint[];
    };

/** The sources placed with their own rotation and scale (the piece's "Rotate" and "Scale"; `rotationY` stays 0). */
export function isTurnedSource(
  source: VoxelPieceSource,
): source is Extract<VoxelPieceSource, { readonly kind: "derived" | "model" | "solids" }> {
  return source.kind === "derived" || source.kind === "model" || source.kind === "solids";
}

/** Adds a new voxel piece, placed as terrain (its damage is kept in the save). */
/** A game object chosen as the model of a new object: its map and its Id. */
export interface ObjectModel {
  readonly map: string;
  readonly objectId: string;
  /**
   * Links of the model kept by the new object, with new identifiers: for example "KeyMoveNext", the next point of a
   * moving piece, which exists only in that link. Their positions stay the model's: change them with "set".
   */
  readonly keepLinks: readonly string[];
}

export interface AddVoxelPieceOperation {
  readonly operation: "addVoxelPiece";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  /** The piece's name: letters, digits and "_"; it must not be the name of a game piece. */
  readonly name: string;
  /** The piece type (in-game cell size), for example "MapObjDefault80cm". */
  readonly partsType: string;
  /** The game terrain piece whose actor is copied; null = the first terrain piece of the map that has an actor. */
  readonly baseActor: string | null;
  /**
   * A game object made of voxels in a map's ObjectList (for example a piece that breaks into fragments): the piece takes
   * its actor and its settings, and goes into the ObjectList. null = a terrain piece, in the VoxelObjList.
   */
  readonly objectModel: ObjectModel | null;
  /** Where the piece's own origin goes in the map, and its turn around the vertical axis, in degrees. */
  readonly position: Vector3;
  readonly rotationY: number;
  readonly idSeed: string;
  /** The voxel data, in the piece's own frame (its origin is `position`). */
  readonly source: VoxelPieceSource;
  /** The "comment" of the map entry; null gives "MOD: voxel piece <name>". */
  readonly comment: string | null;
  /**
   * The palette the piece takes its materials from, by the game's preset name ("MeltLevel00"); absent: the palette key
   * of the model entry. At install, the piece gets the scene's key for that preset, the one the scene already has, or
   * the preset's own name, added to the scene's list when missing (an added key works in game). A
   * scene holds at most PALETTE_LIMIT keys: past it the game crashes at loading, so the install is refused.
   */
  readonly palette?: string;
  /**
   * True: the piece's actor gets no decor (its "ModelClusterUser" emptied: the tufts of grass the game puts on some
   * pieces whatever their material). Absent: the decor of the actor it is made from. Set by the editor's World mood.
   */
  readonly removeActorDecor?: boolean;
  /** Changes of the map entry, for example a link that makes the piece appear with a switch. */
  readonly set: readonly FieldChange[];
}

/**
 * Bakes shapes into the precomputed terrain of the map's scenes ("Voxel/Const/<scene>/", core/voxel/constWriter.ts), at
 * install: the shapes become part of the terrain the game loads, joined to it (a cell changes only where a shape is
 * denser). Each shape is in the map's frame; its material is a name of the scene's MaterialTable, for example
 * "BaseRock026". A scene shared by several selected scenarios is baked once. Parts outside the fields are left out.
 */
export interface BakeVoxelShapesOperation {
  readonly operation: "bakeVoxelShapes";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  readonly shapes: readonly Shape[];
}

/**
 * Adds a collectable banana: a copy of a banana (`copyOf`, in the ObjectList of `fromMap`, or of the same map), put at
 * `moveTo`, with its line in the banana list (in the section of floor `floor`, which must exist, whichever level's list
 * has it), saying it lives in `map` ("Stage"), and its name in every language of the game (the message files and their
 * attributes): `names` by language code, `name` in the others. Its name goes in the names of `map`'s bananas
 * ("Glossary/LevelMsg/Develop/<map>/Bananamond"), as the game's own bananas of that map. The patch holds only the
 * names, never a game text.
 */
export interface AddBananaOperation {
  readonly operation: "addBanana";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  /** The map of the banana copied; null: `map`. */
  readonly fromMap: string | null;
  readonly copyOf: string;
  readonly idSeed: string;
  readonly moveTo: Vector3;
  readonly floor: number;
  readonly name: string;
  /** The name in some languages (by code, such as "EUfr"), or null: `name` in all of them. */
  readonly names: Readonly<Record<string, string>> | null;
  /** Links of the copy to objects copied before it (as copyObject's `linkIdSeeds`). */
  readonly linkIdSeeds: ReadonlyMap<string, string>;
  /**
   * True: also declares the banana's cases in the game's save data list, so that the game can remember it as collected
   * (without them, it can be collected but the collection does not show it). This changes the layout of the save file.
   */
  readonly saveData: boolean;
  readonly set: readonly FieldChange[];
  /**
   * The idSeed of a character added earlier in the patch (by addTalkingNpc, or a copy of a game banana giver by
   * copyObject) that gives this banana, or null. The banana is then not
   * in the map's list but in the character's "BananamondSub" link, as the game's banana givers hold theirs (183 links in
   * the game's maps: one banana each, never also in a list). It is still registered (list line, name, save cases).
   */
  readonly givenBy: string | null;
}

/**
 * Adds a talking character: a copy of a character of the same map (`copyOf`), put at `moveTo`, with its own line `line`
 * in every language (lines separated by "\n": the game does not cut them itself).
 *   - talk "balloon": the line shows in a balloon when DK passes by (message "<Id>_TalkBalloon"; the model character
 *     must have one);
 *   - talk "message": DK talks to the character (message "<Id>_TalkMessage"), whose message settings are copied from
 *     the message `messageModel` of the same message file. Only a conversation ends with an event, so only it can turn
 *     a switch on (link "SwitchEventEndOn").
 */
export interface AddTalkingNpcOperation {
  readonly operation: "addTalkingNpc";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
  /**
   * The map of the character copied; null (absent in the patch): `map` (in a sublayer, the floor above's). Another
   * map's character: its lines go to a message file of `map` that already has a balloon (or a conversation), whose
   * settings they take.
   */
  readonly fromMap: string | null;
  readonly copyOf: string;
  readonly idSeed: string;
  readonly moveTo: Vector3;
  readonly line: string;
  /** The line in some languages (by code, such as "EUfr"), or null: `line` in all of them. */
  readonly lines: Readonly<Record<string, string>> | null;
  readonly talk: "balloon" | "message";
  /** For talk "message": an existing message label of the same kind, such as "<Id>_TalkMessage". */
  readonly messageModel: string | null;
  /**
   * What the character says once its event switch is on (a link such as SwitchEventChangeSave, with an event file
   * that has two states, such as "SimpleLookCameraTalk_Balloon"): label "<Id>_TalkBalloon_SwitchOn" or
   * "<Id>_TalkMessage_SwitchOn". null = a single line.
   */
  readonly afterSwitch: NpcLine | null;
  /**
   * The third line of a conversation (talk "message"): label "<Id>_Third", with the first line's message settings.
   * The dialogue of a character that gives a banana says it once DK has the banana (core/patcher/bananaDialogue.ts).
   * null = none.
   */
  readonly thirdLine: ThirdLine | null;
  /**
   * True: the character gives a banana. DK talks to it; it offers its banana ("line"), gives it ("afterSwitch", said as
   * it gives) and, once DK has it, says so ("thirdLine"). Needs talk "message", both other lines, and a banana given by
   * it ("addBanana" with "givenBy"). On the player's computer, from the player's game, the patcher makes the dialogue
   * (core/patcher/bananaDialogue.ts), its parameter file and an actor of the mod for the character (named from the
   * patch's idNamespace); the character keeps the class of the game character it copies. Not for Grumpy, who plays his
   * own dialogue.
   */
  readonly givesBanana: boolean;
  /**
   * The other balloons of a character of two or three balloons (its event file "SimpleBalloon_2Balloon" or
   * "_3Balloon"): "SwitchLow" and "SwitchHigh" (its links NewSwitchEventChange and NewSwitchEventChange2), "BreakOn"
   * (when the game says it: unknown). Each message "<Id>_TalkBalloon_<key>".
   */
  readonly moreBalloons: readonly MoreBalloon[];
  /**
   * Fields taken away from the copy before it is placed, as "copyObject"'s "remove" (such as "Links" or
   * "Links.SwitchSaveAppear"): the game character's links that the copy must not keep (a story step it would wait
   * for, a mission it would show). Empty: it keeps them all.
   */
  readonly remove: readonly FieldPath[];
  /**
   * The game character's sub-actors that the copy does not make, by archive name: the plain Void's flying pod
   * ("Npc2KongTalkerVoidPod"). The patcher then makes an actor of the mod for it, as for a banana giver
   * (core/patcher/npcActorPack.ts), named from the patch's idNamespace; "set" may not change `UnitConfigName` or
   * `ObjectName`. Empty: it makes them all.
   */
  readonly withoutSubActors: readonly string[];
  /**
   * The author's own silhouette for the copy of a voxel NPC, or null: the game's. The patcher then makes the whole
   * character with actors of the mod (core/patcher/npcSilhouette.ts) and gives its placement another class of the game;
   * the game's voxel NPCs keep their bodies.
   */
  readonly silhouette: NpcSilhouette | null;
  /**
   * What the conversation shows once its line is said (talk "message" only), or null (absent): the camera goes to a
   * place, the NPC's end-of-talk switch turns on, the dialogue waits, then the camera comes back to DK. On the player's
   * computer, the patcher makes the dialogue (core/patcher/sceneDialogue.ts), its parameter file, an actor of the mod
   * for the character and its camera ticket. Not with "givesBanana", "withoutSubActors" or "silhouette".
   */
  readonly scene?: NpcScene | null;
  readonly set: readonly FieldChange[];
}

/** A scene shown by an NPC's conversation: where the camera looks, from where, and how long. */
export interface NpcScene {
  /** How long the camera stays once the switch is on, in frames (60 a second). */
  readonly waitFrames: number;
  readonly camera: SceneCamera;
}

/** A fixed camera: it stands at `distance` metres of `lookAt`, on the side `angleH` says, `angleV` degrees above it. */
export interface SceneCamera {
  /** The point looked at, as "moveTo" gives a place. */
  readonly lookAt: Vector3;
  /** The side it stands on, around the vertical, in degrees: 0 is +Z of the point, 90 is +X. */
  readonly angleH: number;
  /** How high it stands, in degrees: 0 level with the point, 90 right above it. */
  readonly angleV: number;
  readonly distance: number;
}

/** A voxel NPC's silhouette made by the author, with the material of the copied NPC's body. It breaks and comes back. */
export interface NpcSilhouette {
  /**
   * Its models, closed, joined together: STL files (paths below "assets/"), in metres, Y up, the NPC looking to +Z.
   * Their origin is the NPC's feet. They become cells of 0.5 m. The NPC's eyes stay where the game has them: 3.7 m up,
   * 1 m in front. The silhouette follows their place as the NPC moves, but does not lean with it. It should stay 1 m or
   * more above the feet: the NPC stands on a small collision there, and the animations lower it by up to 40 cm.
   */
  readonly models: readonly string[];
  /**
   * How the body follows the character. "place" (absent): an actor of its own that breaks and comes back, and follows
   * the eyes' place without leaning (seen in game). "joint": a voxel part of the character held by the joint of its
   * body ("Spine_<shape>"), as the game's cutscene NPC has it: it leans with the animations; whether it comes back
   * after breaking is not known yet.
   */
  readonly follow?: SilhouetteFollow | undefined;
  /**
   * For tests, while the right one is not known: the number given to the skin of the eyes and legs ("material_id", 0
   * when absent). The game's voxel NPCs give it the number of their body's material when they load (0x25f3b0); the
   * skin takes its colour from the voxel materials by that number (seen in game).
   */
  readonly materialId?: number | undefined;
  /**
   * For tests: who holds the eyes. "joint" (absent): the character, by the eyes' joint; they then move with the
   * animations, the body follows their place without leaning (seen in game). "body": the body itself, with the eyes
   * the growing trees carry; they did not show (and the NPCs' own crashed there).
   */
  readonly eyes?: SilhouetteEyes | undefined;
  /**
   * The colour of each model, by its file: a voxel material of the game, such as the voxel NPCs' own colours
   * ("VoxelNPC012"; files "Voxel/VoxelMaterial/<name>.vmat"; they have no white: "Rock217" is a light one). A model not named has the copied NPC's body's material. The colours are added to
   * the material table of the scene of each scenario that has the character (a scene only draws the materials it lists),
   * and the eyes' and legs' skin takes the first model's colour (its number in that table).
   */
  readonly materials?: Readonly<Record<string, string>> | undefined;
  /**
   * Where the eyes are, from the NPC's feet (metres, as the models); absent: where the game has them, (0, 3.71, 1.04).
   * They stay held by the eyes' joint, that far from its place at rest, and move with the animations.
   */
  readonly eyesAt?: readonly [number, number, number] | undefined;
  /**
   * For tests: the animations of a "place" character. "small" (absent): the voxel NPCs' "Small" ones, where the eyes'
   * joint leans the least (2 to 15 degrees against 3 to 28), through a copy of the game's animation graph that plays
   * them in place of the others; "game": the game's graph as it is.
   */
  readonly animations?: SilhouetteAnimations | undefined;
  /**
   * For tests: "rocket" keeps the rocket's material model (`RocketVoxelMaterial00.fmdb`) on the body;
   * absent: none, which looked right.
   */
  readonly bodyLook?: "rocket" | undefined;
}

export type SilhouetteFollow = "place" | "joint";
export const SILHOUETTE_FOLLOWS: readonly SilhouetteFollow[] = ["place", "joint"];
export type SilhouetteEyes = "body" | "joint";
export const SILHOUETTE_EYES: readonly SilhouetteEyes[] = ["body", "joint"];
export type SilhouetteAnimations = "small" | "game";
export const SILHOUETTE_ANIMATIONS: readonly SilhouetteAnimations[] = ["small", "game"];

/** The game's label ending of a conversation's third line (the game's Cranky: "you already had your banana"). */
export const THIRD_LINE_SUFFIX = "Third";

export interface ThirdLine {
  readonly line: string;
  readonly lines: Readonly<Record<string, string>> | null;
}

export const MORE_BALLOON_KEYS = ["SwitchLow", "SwitchHigh", "BreakOn"] as const;
export type MoreBalloonKey = (typeof MORE_BALLOON_KEYS)[number];

export interface MoreBalloon {
  readonly key: MoreBalloonKey;
  readonly line: string;
  readonly lines: Readonly<Record<string, string>> | null;
}

/** The languages of the game's texts (the "Mals/<language>.Product…" archives). */
export const GAME_TEXT_LANGUAGES = [
  "CNzh", "EUde", "EUen", "EUes", "EUfr", "EUit", "EUnl", "EUpl", "EUru",
  "JPja", "KRko", "THth", "TWzh", "USen", "USes", "USfr", "USpt",
] as const;


/** A line of a character: its text and its kind. */
export interface NpcLine {
  /** The text, in every language that `lines` does not give. */
  readonly line: string;
  /** The text in some languages (by code, such as "EUfr"), or null: `line` everywhere. */
  readonly lines: Readonly<Record<string, string>> | null;
  readonly talk: "balloon" | "message";
  readonly messageModel: string | null;
}

/**
 * Copies a switch of the game (a "StageSwitch" or "StageSwitchSave" stored in the links of an object) with new
 * identifiers, so that objects of the patch can use it through { "$node": idSeed }. A switch lives only in links: the
 * copy is not added to a list of the map by itself.
 */
export interface CopySwitchOperation {
  readonly operation: "copySwitch";
  readonly map: string;
  readonly fromMap: string;
  readonly fromList: string;
  readonly objectId: string;
  /** The place of the switch in the object, such as "Links.SaveDestroyedOn.0". */
  readonly link: FieldPath;
  readonly idSeed: string;
  /**
   * True for a saved switch: also declares its case in the game's save data list (copied from the model switch's).
   * Without it, the game turns the switch on during the visit but forgets it (found in game).
   */
  readonly saveData: boolean;
  /**
   * With saveData: its case is kept until the save is erased (its reset 1, as a banana's "in the collection" case), not
   * reset at a change of stratum as the game's saved switches' cases (33). Kongrade Editor's scripts and saved
   * switches use it (a rule on bananas taken in several visits never played).
   */
  readonly saveKept: boolean;
  /**
   * The idSeed of a banana of this patch (added with "saveData": true): the switch then uses that banana's
   * "in the collection" case as its saved case, so it is on exactly when the banana is in the collection. Not with
   * saveData. Resolved at the end of the patch, so the banana can come after the switch.
   */
  readonly savedAsBananaCollected: string | null;
  readonly set: readonly FieldChange[];
}

/**
 * A sublayer patch only: a cannon that sends the player back up, to the floor above. The patch
 * gives only where it stands (relative to the arrival, as every place of a sublayer) and its turn around Y (degrees);
 * Kongrade Patcher makes it when it places the sublayer (core/bnzon/placeSublayer.ts), with the recipe validated in game
 * (the Lagoon's cannon), and aims it at the rim of the exit tunnel of the floor above.
 */
export interface AddReturnCannonOperation {
  readonly operation: "addReturnCannon";
  readonly map: string;
  readonly scenarios: ScenarioSelection;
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

/**
 * The `map` of a sublayer patch (`kind: "sublayer"`): it names no map of the game. A sublayer is a floor the patcher adds
 * under the last one of the parent map; its
 * operations name no map, and their places are relative to the arrival tunnel. Not a stage name (it starts with "$"), so
 * it never matches one.
 */
export const SUBLAYER_MAP = "$sublayer";

/**
 * A tunnel the patch declares: where it opens (the top of its ring), its turn around Y (degrees: the player lands facing
 * it), its radius. The patch holds only that: Kongrade Patcher makes the tunnel at installation.
 */
export interface PatchTunnel {
  readonly position: Vector3;
  readonly direction: number;
  readonly radius: number;
}

/**
 * The tunnels a patch declares. A sublayer has both, the arrival at 0, 0, 0 (its places are relative to it); a game
 * layer may have either (the modatory mod: an exit at the bottom of its map), in its map's places.
 */
export interface PatchTunnels {
  readonly arrival: PatchTunnel | null;
  readonly exit: PatchTunnel | null;
}

/**
 * A box of a sublayer's floor (AreaCubeCenter: its centre, its scale the game's, 10 m per unit), relative to the arrival
 * as every place of a sublayer, unturned. The patch holds only that: Kongrade Patcher makes the area at installation.
 */
export interface PatchFloorBox {
  readonly position: Vector3;
  readonly scale: Vector3;
}

/**
 * The boxes that make a sublayer a floor of its level: the map's camera border
 * ("mapBorder", a MapCameraBorderArea), the floor area ("floorArea", a FloorArea_Area: the current floor, its music and
 * environment) and the landing ("landing", a SwitchOnPlayerGroundInArea whose middle is where DK lands: it plays the
 * floor's intro). Keys of a sublayer patch; absent in patches made before them (the patcher then puts them around the
 * tunnels). Then its world limit, each absent in patches made before it: the box DK cannot leave
 * ("worldWall", a WorldEndBorderArea) and the one that catches his falls ("deathZone", a DeathArea).
 */
/**
 * A mood borrowed from another level's environment file: "Env/<from>…genvb", the files of the kinds `kinds` of its
 * profile `profile` (the others stay the level's own); absent: all its files.
 */
export interface PatchEnvironment {
  readonly from: string;
  readonly profile: string;
  readonly kinds?: readonly string[];
  readonly settings?: EnvironmentSettings;
  /** True: the sublayer without the glow (see UseEnvironmentProfileOperation.noGlow). */
  readonly noGlow?: true;
  /** True: the level's own colour grading (see UseEnvironmentProfileOperation.levelGrading). */
  readonly levelGrading?: true;
}

export interface PatchFloorBoxes {
  readonly mapBorder: PatchFloorBox;
  readonly floorArea: PatchFloorBox;
  readonly landing: PatchFloorBox;
  readonly worldWall?: PatchFloorBox;
  readonly deathZone?: PatchFloorBox;
}

export interface BnzonPatch {
  readonly formatVersion: number;
  /**
   * "map": the patch changes the game map `map`. "sublayer": a new floor, placed by the patcher (`map` is
   * `SUBLAYER_MAP`, its two tunnels in `tunnels`). A patch that does not say is "map".
   */
  readonly kind: "map" | "sublayer";
  /** The tunnels the patch declares, for the patcher to make (keys "arrival" and "exit" of the file). */
  readonly tunnels: PatchTunnels;
  /** A sublayer's floor boxes (keys "mapBorder", "floorArea", "landing", "worldWall", "deathZone"), or null: not given. */
  readonly floorBoxes: PatchFloorBoxes | null;
  /**
   * A sublayer's intro camera (key "introCamera": { "position": {X, Y, Z} }, relative to the arrival): the point the
   * floor's intro camera turns around and zooms on (the game's KeyMoveCameraZoom, linked to the FloorIntroCamera; its
   * angles stay the game's). Absent: where the game has it, 34.2 m above the landing.
   */
  readonly introCamera?: Vector3;
  /**
   * The framing of the floor intro's camera cuts (key "introCamera": { "cameraSet": … }), as a copy's "cameraSet" says
   * it ("Links.LevelIntroCamera.0", "Links.FloorIntroCamera.0": { "Param.Poser.AngleV": … }), kept as written (JSON) and
   * given to the intro's copy. Absent: the Lagoon's framing.
   */
  readonly introCameraSet?: Readonly<Record<string, unknown>>;
  /**
   * Fields set on the floor intro's copy (key "introCamera": { "set": { field path: tagged value } }), after its own:
   * to try another camera in its place (seen in game). Kept as written, checked when the copy is read.
   */
  readonly introSet?: Readonly<Record<string, unknown>>;
  /** Packs the floor intro needs on top of its own (key "introCamera": { "preload": ["Pack/Actor/….pack"] }). */
  readonly introPreload?: readonly string[];
  /**
   * The floor intro made a rail camera (key "introCamera": { "rail": { "keys": [{ "camera": {X,Y,Z}, "target": {X,Y,Z} }],
   * "duration": steps } }, points relative to the arrival as the rest): the camera goes from key to key, each looking
   * at its target (the game's KeyMoveCameraRailMove, seen turning in game).
   */
  readonly introRail?: IntroRail;
  /**
   * What a save that starts again at the sublayer's checkpoint shows (key "returnCamera": { "position": {X, Y, Z},
   * "rail": { … } }, as "introCamera" says them): the intro's other camera, its LevelIntroCamera. Absent: the intro's.
   */
  readonly returnCamera?: Vector3;
  readonly returnRail?: IntroRail;
  /**
   * A sublayer's own mood (key "environment": { "from": "<level>", "profile": "<profile>", "kinds": ["baglccr", …] }):
   * the sublayer's floor gets a profile of its own, the level's Default with those files of that level's profile.
   * Absent: the mood of the level above.
   */
  readonly environment?: PatchEnvironment;
  /**
   * A sublayer's ambient effect (key "envEffect"): "none", the level's (the Rhinodrome's paper confetti) forbidden on
   * its floor; or the name of an effect of the game ("EnvEffectIceLevelBlizzard"), shown on its floor. Absent: the
   * level's.
   */
  readonly envEffect?: PatchEnvEffect;
  /**
   * The recomp version the patch was made with, as the recomp records it (for example "0.5.1+44ba6b1"). A newer recomp
   * may read files differently, so the patcher warns when the installed one is different.
   */
  readonly recompVersion: string;
  readonly game: string;
  readonly gameVersion: string;
  readonly tool: string;
  readonly name: string;
  readonly author: string;
  /** The creation's own version, as its author writes it ("1.2", "beta 3"…); null when the patch does not say. */
  readonly version: string | null;
  /** What the creation is, in its author's words; null when the patch does not say. */
  readonly description: string | null;
  /** How to reach the author (an e-mail address, a pseudonym on a forum…), as they write it; null when not given. */
  readonly contact: string | null;
  /** A web page of the creation or of its author; null when not given. */
  readonly website: string | null;
  /** What changed in this version, in its author's words (Kongrade Patcher shows it when it updates the mod); null: not said. */
  readonly releaseNotes: string | null;
  /**
   * The text from which the identifiers of new objects are computed. Two patches with different texts never give the
   * same identifiers, so they can be used together.
   */
  readonly idNamespace: string;
  /**
   * The one map the patch changes. Every operation that changes a map must name this one: a patch cannot change other
   * maps, even by surprise (it may still read them, to copy an object). The editor opens this map.
   */
  readonly map: string;
  /** The scenario the editor opens (numbered from 1): the first the patch gives. */
  readonly scenario: number;
  /**
   * The scenarios of its map that the mod is played in, in order: its tunnels are made in each, and so are the sublayers
   * under it. Written in the patch as "scenario": a list, the first the one the editor opens (`scenario`); its operations
   * that name none change these. "scenario" as a number: that one alone, and an operation that names none changes them all.
   */
  readonly scenarios: readonly number[];
  /**
   * How many layers ("strates") of the game the creation makes: 1 today, more when a creation adds several layers.
   * Written after `scenario`; a patch without it makes 1.
   */
  readonly layerCount: number;
  /**
   * The names of the layers, in order (the first: the top one), as their author wrote them in the editor's details;
   * at most `layerCount`, empty when the patch gives none (key "sublayerNames").
   */
  readonly sublayerNames: readonly string[];
  /**
   * True for a patch that changes what the game already has (its maps' own objects, its data lists), not only what it
   * adds: editing it may break the game's integrity, and the editor warns when it opens one. Set by the author; written
   * after `layerCount`; a patch without it is not risky.
   */
  readonly risky: boolean;
  /**
   * A remix: the creation this one was made from, credited (a .bnzmap
   * imported into the editor gets it). Null: an original creation.
   */
  readonly remix: RemixCredit | null;
  readonly operations: readonly BnzonOperation[];
}

/** The creation a remix was made from: its details as its author wrote them, and the one it remixed itself (null: none). */
export interface RemixCredit {
  readonly name: string;
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  readonly remix: RemixCredit | null;
}

/** The floor intro's rail camera (BnzonPatch.introRail). */
export interface IntroRail {
  readonly keys: readonly { readonly camera: Vector3; readonly target: Vector3 }[];
  readonly duration: number;
}
