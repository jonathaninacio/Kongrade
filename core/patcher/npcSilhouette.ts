/**
 * A silhouette of the author's own for a copy of a voxel NPC ("addTalkingNpc" with "silhouette"): a whole character of
 * the mod, beside the game's.
 *
 * Why not change the body of a copy: the game's code takes a voxel NPC's body from a holder it shares between all of
 * them, by a list of shapes fixed in the code. Nothing can be added to that list, and changing a shape there would
 * change every NPC that has it. So the character is made of actors of the mod, put together as the game puts its own:
 *
 *   1. the carrier: the game NPC's actor (skeleton, animations, dialogue, sounds), without its voxel body and the
 *      settings that choose it. Its model has no surface of its own: it cannot be seen. Its placement takes the class
 *      of a talking character that has no voxel body and never turns (SILHOUETTE_CLASS): the voxel NPCs' class fills
 *      its body from the holder whatever the settings say. It makes four actors with it: the eyes, held where their joint is at
 *      rest but not by it (as the game's cutscene voxel NPCs hold them), so that they do not turn without the body; the
 *      legs; and
 *   2. the anchor: a part without a surface, held where the eyes are, in the same way ("PartsModel"). It is
 *      there because the body below follows the place of the actor that makes it, not one of its joints. It makes
 *   3. the body: voxels that break and come back by themselves ("VoxelRegenerateObj", as the parts of the flying rocket
 *      "RisingRocket_2DRegenerateParts00", which another actor carries too), with the author's geometry and the look of
 *      the NPC's own body. It follows the place of the anchor and never turns: the geometry is made already turned as
 *      the character is placed, around the joint of the eyes, so that the eyes stay on it.
 *
 * Or, with "follow": "joint", no anchor: the body is an actor held by the joint of the NPC's body ("Spine_<shape>"),
 * of the class the game gives the voxel parts that its characters hold ("VoxelPartsModel": the clubs of the Zain),
 * made from the club of a cutscene ("DemoActorZainWeapon", which attacks nothing), with the NPC's model (no surface)
 * and its voxel part held by that model's root, built from the geometry. It leans with the animations. The geometry
 * is made around the joint at rest, not turned: the joint turns with the character. Whether it comes back after
 * breaking is not known yet. (A voxel part on the carrier itself was not drawn.)
 *
 * The eyes and the legs are the game's, under names of the mod: their skin and eyelids have a material without textures
 * of its own ("Mt_Replace"), which the voxel NPCs' class gives the body's when it starts; the carrier's class does not.
 * Their models are copied with the textures of the body's material named in it, the skin's waiting turned off, and
 * the colours of the body's model material in the skin's shader params of the same names (core/formats/bfresEdit.ts;
 * naming the textures alone left them white; with the waiting off, too light).
 *
 * The talking characters bump into things with a capsule 1 m wide and 3 m high, which would push the body, another
 * actor; the carrier takes the small sphere of one of the game's insects (25 cm, at its feet) instead.
 */

import { readBfres } from "../formats/bfres.ts";
import { readShaderParams, renameBfresModel, type ShaderParam } from "../formats/bfresEdit.ts";
import { boneWorldMatrices, jointPosition, type Matrix4 } from "../formats/bfresSkeleton.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, type BymlHash, type BymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { Vector3 } from "../voxel/voxelGrid.ts";
import type { PieceVoxelArchives, VoxelMaterialKind } from "../voxel/voxelPieceFiles.ts";
import { redirectAsbAnimations } from "../formats/asb.ts";
import { actorSettingsMember, componentSettingOf, makeActorPack, openGameActor, wholeSetting, type ActorMember, type ActorPackFiles, type GameActor } from "./actorPack.ts";
import type { MemberTemplate } from "./resourceSizes.ts";

/** The cells of a voxel NPC's body, in metres (the type "VoxelNpc": "CellSizeType": "Small"). */
export const SILHOUETTE_CELL_SIZE = 0.5;
/** The column around the legs where a silhouette has no cell, from the feet: its radius and height, in metres. */
export const LEGS_COLUMN_RADIUS = 1.1;
export const LEGS_COLUMN_HEIGHT = 1.3;
/**
 * The class of the carrier's placement: it only waits and talks, and asks nothing of the skeleton. The game reads it in
 * "UnitConfig.ParameterConfigName" (its maps write the same name in "ParameterClassName", which does not choose it).
 */
export const SILHOUETTE_CLASS = "Npc2Banaroot";

/** The joint that holds the eyes, and the body with them. */
const EYES_JOINT = "EyeCenter";
/** The skin's shader param the game's voxel NPCs give the number of their body's material at load (0x25f3b0). */
const MATERIAL_ID = "material_id";
/**
 * The eyes the game's growing trees carry ("GrowNpc"): the voxel NPCs' eyes with an animation of their own, of a class
 * that needs no NPC ("LiveActor"). The NPCs' own ("VoxelNpcEyes") crashed held by the body (seen in game).
 */
const LONE_EYES = "VoxelNPCEyeCenterNoSync";
const LONE_EYES_CLASS = "LiveActor";
/**
 * The class of the game's eyes: the carrier names their joint, as the game's voxel characters of other classes do
 * ("YocchiParent", "TadoruyaNpc").
 */
const EYES_CLASS = "VoxelNpcEyes";
/** The class of the game's legs: no joint holds them, their own animations have their height (90 cm) already. */
const LEGS_CLASS = "VoxelNpcLegs";
/** The small collision the carrier takes: a sphere of 25 cm at its feet. */
const SMALL_COLLISION = "Work/Phive/ControllerSetParam/SmallBug.phive__ControllerSetParam.gyml";
/** The game actor the anchor is made from: the voxel NPCs' legs, a part held by a joint, moved with its NPC. */
const ANCHOR_MODEL = "VoxelNPCLegCenter";
/** The game actor the body is made from: voxels that come back, carried by another actor. */
const BODY_MODEL = "RisingRocket_2DRegenerateParts00";
/** A setting with one carried actor, whose room the anchor's takes: the rocket that carries BODY_MODEL. */
const CARRYING_MODEL = "RisingRocket_2DFloaterModel00";
/** The game's body whose files give the room of ours in the resource size table. */
const SIZE_MODEL = "VoxelBodyDefault";
/** The room of each actor of a "CreatorList", once loaded (the rule fitted on the game's 1 119 lists). */
const ROOM_PER_SUB_ACTOR = 224;
/** How far the animations take the body from its place at rest, in metres (the voxel NPC's jump: 2.2). */
const ANIMATION_REACH = 3;

/** The material of the eyes' and legs' skin that takes the body's textures, and its samplers for them. */
const SKIN_MATERIAL = "Mt_Replace";
const SKIN_COLOUR_SAMPLER = "_va0";
const SKIN_NORMAL_SAMPLER = "_vn0";
/** At "1", the skin waits for textures given by the code and draws its model's dummies (main+0x5bbe74, 0x5bbfb0). */
const SKIN_WAITS = ["use_replace_texture", "use_auto_replace_texture"];

const BODY_PART = "Body";
const DEFAULT_SHAPE = "Default";
const VOXEL_PARTS = "VoxelParts";
const VOXEL_SHAPE = "NpcVoxelParam";
const SUB_ACTOR = "SubActor";
const CREATOR_LIST = "CreatorList";
/** What makes the body look as the NPC's: how it is drawn, with which material and what kind of voxels. */
const LOOK_KEYS: readonly string[] = ["DisplayType", "MaterialResource", "MaterialResourceCopyType", "ModelClusterSettings", "ModelDrawOrder", "Type"];

/** What a silhouette needs to know of the voxel NPC it is for. */
export interface SilhouetteNpc {
  /** Where the joint of its eyes is, from its feet, at rest. */
  readonly eyes: Vector3;
  /** The material of its body. */
  readonly material: { readonly name: string; readonly kind: VoxelMaterialKind };
  /** The joint of its body ("Spine_<shape>") and where it is, from its feet, at rest. */
  readonly body: { readonly joint: string; readonly matrix: Matrix4 };
}

/** How the body follows the character (bnzonTypes.ts "NpcSilhouette.follow"). */
export type SilhouetteFollow = "place" | "joint";
export type SilhouetteEyes = "body" | "joint";

/** The club of a cutscene: a voxel part that a character holds by a joint, and nothing that attacks. */
const HELD_BODY_ACTOR = "DemoActorZainWeapon";
const HELD_BODY_CLASS = "VoxelPartsModel";
/** The joint of the NPC's model (no surface) that holds the voxel part, at the body actor's own place. */
const HELD_BODY_ROOT = "Root";
/** The body actor of the rocket's: a collider of voxels, nothing else (the club's is a club). */
const HELD_BODY_PHYSICS = { IsUseCollider: true } as const;

export interface SilhouetteRequest {
  /** The name of the author's geometry ("Voxel/Geometry/<name>"), made around the joint of the eyes, or the body's. */
  readonly geometry: string;
  readonly follow: SilhouetteFollow;
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
  /** The number given to the eyes' and legs' skin, its "material_id" (0 in the game's model); see NpcSilhouette. */
  readonly materialId?: number | undefined;
  /** Who holds the eyes in "place" mode: the body (absent), or the carrier by their joint (bnzonTypes.ts "NpcSilhouette.eyes"). */
  readonly eyes?: SilhouetteEyes | undefined;
  /** The animations of a "place" character: the "Small" ones (absent) or the game's (bnzonTypes.ts "NpcSilhouette.animations"). */
  readonly animations?: "small" | "game" | undefined;
  /** Where the eyes are, from the NPC's feet; absent: the game's place (bnzonTypes.ts "NpcSilhouette.eyesAt"). */
  readonly eyesAt?: Vector3 | undefined;
  /** The first model's colour (a voxel material of the game), whose textures the eyes' and legs' skin takes; absent: the body's. */
  readonly colour?: string | undefined;
  /** For tests: "rocket" keeps the rocket's material model (bnzonTypes.ts "NpcSilhouette.bodyLook"). */
  readonly bodyLook?: "rocket" | undefined;
}

/** What a silhouette adds to the carrier, what it takes from it, and the packs of the actors it carries. */
export interface SilhouetteActors {
  readonly carrierMembers: readonly ActorMember[];
  readonly carrierWithout: readonly string[];
  /** Components of the carrier that name a file outside its pack: its own animation graph. */
  readonly carrierReferences: ReadonlyMap<string, string>;
  readonly carried: readonly ActorPackFiles[];
  /** Files outside the packs (the carrier's animation graph), by game path (with ".zs"), not compressed. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /** Their lines in the map's preload lists (the game's name its animation graphs, "AS/<name>.root.asb"). */
  readonly preloadPaths: readonly string[];
}

const ANIMATION_GRAPH = "AS";
/** The voxel NPCs' "Small" animations (VoxelNpcAnimType "Small"): the eyes' joint leans the least (seen in game). */
const SMALL = "Small";

/**
 * The carrier's own animation graph: the game's, its animations of the default kind playing their "Small" twin
 * ("Wait" plays "WaitSmall"). The voxel NPCs' code picks the kind of a body of the reserve (0x502680); the carrier,
 * not of their class, always plays the default kind.
 */
function smallAnimationGraph(source: GameFileSource, game: GameActor, actorName: string): Pick<SilhouetteActors, "carrierReferences" | "files" | "sizeTemplates" | "preloadPaths"> {
  const settings = wholeSetting(game.files, actorSettingsMember(game.name)).root.entries.get("Components");
  const reference = isBymlHash(settings) ? settings.entries.get(ANIMATION_GRAPH) : undefined;
  const graph = typeof reference === "string" ? /^Work\/AS\/Root\/(.+)\.root\.as$/.exec(reference)?.[1] : undefined;
  if (graph === undefined) {
    throw new Error(`the actor "${game.name}" of the game has no animation graph.`);
  }
  const gamePath = `AS/${graph}.root.asb.zs`;
  const path = `AS/${actorName}.root.asb.zs`;
  if (source.has(path)) {
    throw new Error(`the game already has an animation graph "${actorName}": the mod's needs a name of its own.`);
  }
  const plain = (name: string): boolean => !/Small|Arrow|Gate|Quiz/.test(name);
  const { data, redirected } = redirectAsbAnimations(source.readFile(gamePath), (name) => (plain(name) ? `${name}${SMALL}` : undefined));
  if (redirected === 0) {
    throw new Error(`the animation graph of "${game.name}" has no "${SMALL}" animations.`);
  }
  // The game finds a graph's animation events by the graph's name ("AnimationEvent/AsNode/<name>.root.baev"): the same
  // under the carrier's, the graph's nodes being the game's.
  const gameEvents = `AnimationEvent/AsNode/${graph}.root.baev.zs`;
  const events = `AnimationEvent/AsNode/${actorName}.root.baev.zs`;
  const withEvents = source.has(gameEvents);
  return {
    carrierReferences: new Map([[ANIMATION_GRAPH, `Work/AS/Root/${actorName}.root.as`]]),
    files: new Map([[path, data], ...(withEvents ? [[events, source.readFile(gameEvents)] as const] : [])]),
    sizeTemplates: new Map([[path, gamePath], ...(withEvents ? [[events, gameEvents] as const] : [])]),
    preloadPaths: [path, ...(withEvents ? [events] : [])].map((one) => one.replace(/\.zs$/, "")),
  };
}

function boolean(value: boolean): BymlScalar {
  return { kind: "scalar", typeCode: BymlTypeCode.boolean, bytes: new Uint8Array([value ? 1 : 0, 0, 0, 0]) };
}

function float32(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float32, bytes };
}

const hash = (entries: Iterable<readonly [string, BymlValue]>): BymlHash => ({ kind: "hash", entries: new Map(entries) });

type ComponentSetting = NonNullable<ReturnType<typeof componentSettingOf>>;

/** A component that an actor of the game is known to have. */
function settingOf(game: GameActor, component: string): ComponentSetting {
  const setting = componentSettingOf(game, component);
  if (setting === null) {
    throw new Error(`the actor "${game.name}" of the game has no "${component}" setting.`);
  }
  return setting;
}

/** The one body of a voxel NPC, or an error: another actor, or one that has parts of its own (DodgeBoy). */
function bodyOf(game: GameActor): BymlHash {
  const parts = componentSettingOf(game, VOXEL_PARTS);
  if (parts === null || componentSettingOf(game, VOXEL_SHAPE) === null) {
    throw new Error(`"${game.name}" is not a voxel NPC: only a copy of one can have a silhouette of its own.`);
  }
  const map = parts.root.entries.get("VoxelPartsMap");
  const body = isBymlHash(map) ? map.entries.get(BODY_PART) : undefined;
  if (!isBymlHash(map) || !isBymlHash(body) || map.entries.size !== 1) {
    throw new Error(`"${game.name}" does not have one voxel part, its body: it cannot have a silhouette of the mod.`);
  }
  return body;
}

/**
 * The place of the eyes of a voxel NPC of the game, and the material of its body. Refused when the game has no body by
 * its shape's name: a shape the game's code chooses (Random, the arrows).
 */
export function readSilhouetteNpc(source: GameFileSource, gameActor: string): SilhouetteNpc {
  const game = openGameActor(source, gameActor);
  bodyOf(game);
  const named = settingOf(game, VOXEL_SHAPE).root.entries.get("VoxelShape");
  const shape = typeof named === "string" && named !== "" ? named : DEFAULT_SHAPE;
  const geometry = `VoxelBody${shape}`;
  const geometryPath = `Voxel/Geometry/${geometry}.alsarc.zs`;
  if (!source.has(geometryPath)) {
    throw new Error(`the body of "${gameActor}" ("${shape}") is not one of the game's own: copy another voxel NPC, such as "Npc2VoxelTalkerDefault".`);
  }
  const description = readSarc(source.readFile(geometryPath)).files.get(`${geometry}.al__gen__VoxelGeometry.bgyml`);
  const root = description === undefined ? undefined : (readByml(description).root ?? undefined);
  const materials = isBymlHash(root) ? root.entries.get("MaterialList") : undefined;
  const [material] = materials !== undefined && isBymlArray(materials) ? materials.items : [];
  const name = isBymlHash(material) ? material.entries.get("Name") : undefined;
  const kind = isBymlHash(material) ? material.entries.get("Type") : undefined;
  if (typeof name !== "string" || (kind !== "Material" && kind !== "MaterialType")) {
    throw new Error(`the body "${geometry}" of the game names no material.`);
  }
  const model = settingOf(game, "Model").root.entries.get("ModelArcName");
  const modelPath = typeof model === "string" ? `Model/${model}.${model}.bfres.zs` : "";
  const skeleton = source.has(modelPath) ? readBfres(source.readFile(modelPath)).models[0]?.skeleton : undefined;
  const eyes = skeleton === undefined || skeleton === null ? null : jointPosition(skeleton, EYES_JOINT);
  if (eyes === null) {
    throw new Error(`the skeleton of "${gameActor}" has no joint "${EYES_JOINT}" to hold a silhouette.`);
  }
  const joint = `Spine_${shape}`;
  const index = skeleton?.bones.findIndex((bone) => bone.name === joint) ?? -1;
  const matrix = skeleton === undefined || skeleton === null || index < 0 ? undefined : boneWorldMatrices(skeleton)[index];
  if (matrix === undefined) {
    throw new Error(`the skeleton of "${gameActor}" has no joint "${joint}" to hold its body.`);
  }
  return { eyes, material: { name, kind }, body: { joint, matrix } };
}

const componentMember = (folder: string, actor: string, kind: string): string => `Component/${folder}/${actor}.al__Actor__${kind}.bgyml`;

/** A setting of an actor of the mod, written as the game's setting it comes from, and with its room. */
function memberLike(component: string, member: string, root: BymlHash, like: ComponentSetting, pack: string, extraRoom = 0): ActorMember {
  const template: MemberTemplate = { pack, member: like.member, ...(extraRoom > 0 ? { extraRoom } : {}) };
  return { component, member, data: writeByml(root, { version: like.version }), template };
}

/** An actor that another one makes, as a list of the game names it. */
function carriedActor(archive: string, className: string, more: readonly (readonly [string, BymlValue])[]): BymlHash {
  return hash([["ArchiveName", archive], ["ClassName", className], ["ObjectName", archive], ...more]);
}

/**
 * How a carried actor is held: by a joint, or by the carrier itself at a place of its own (no joint, as the game's
 * cutscene voxel NPCs hold their eyes): then it moves and turns with the character, not with its animations.
 */
type Hold = { readonly joint: string; readonly offset?: Vector3 | undefined } | { readonly at: Vector3 };

const vector = (at: Vector3): BymlHash => hash([["X", float32(at[0])], ["Y", float32(at[1])], ["Z", float32(at[2])]]);
/** By a joint (and that far from it, in its frame: at rest, the character's), or by the character itself at a place. */
const heldBy = (hold: Hold): readonly [string, BymlValue] => [
  "FixInfo",
  "joint" in hold
    ? hash([["JointName", hold.joint], ...(hold.offset === undefined ? [] : [["LocalTrans", vector(hold.offset)] as const])])
    : hash([["JointName", ""], ["LocalTrans", vector(hold.at)]]),
];

/** The carrier's own settings: what it makes with it, what it bumps into things with, and how far it is drawn. */
/** What the carrier holds: the anchor (where the eyes are), or the body itself (by the joint of the body). */
interface Holding {
  readonly name: string;
  readonly className: string;
  readonly hold: Hold;
}

function carrierMembers(game: GameActor, actorName: string, holding: Holding, eyes: Hold | null, face: ReadonlyMap<string, string>, silhouette: SilhouetteRequest, held: Vector3): ActorMember[] {
  const made = settingOf(game, SUB_ACTOR);
  const gameList = made.root.entries.get(CREATOR_LIST);
  const gameItems = gameList !== undefined && isBymlArray(gameList) ? gameList.items : [];
  // The eyes and legs, under the names of the mod (`face`); not the rest (a lion's ears), made for the game's body.
  const renamed = (item: BymlHash): BymlHash => {
    const archive = item.entries.get("ArchiveName");
    const name = typeof archive === "string" ? face.get(archive) : undefined;
    return name === undefined ? item : hash([...item.entries, ["ArchiveName", name], ["ObjectName", name]]);
  };
  const faceItems = gameItems.filter(isBymlHash).flatMap((item) => {
    const className = item.entries.get("ClassName");
    // Without a hold, the eyes are the body's (bodyPack).
    return className === EYES_CLASS ? (eyes === null ? [] : [hash([...renamed(item).entries, heldBy(eyes)])]) : className === LEGS_CLASS ? [renamed(item)] : [];
  });
  const synced = ["IsSyncAlphaMask", "IsSyncAppear", "IsSyncClipping", "IsSyncHide"].map((key) => [key, boolean(true)] as const);
  const items = [...faceItems, carriedActor(holding.name, holding.className, [heldBy(holding.hold), ...synced])];
  const physics = settingOf(game, "PhysicsParam");
  const clipping = settingOf(game, "Clipping");
  const clippingEntries = new Map(clipping.root.entries);
  // The game's bodies hide what is behind them; a silhouette may have holes.
  clippingEntries.delete("IsForceDynamicOccluder");
  const corner = silhouette.aabbMin.map((low, axis) => Math.max(Math.abs(low), Math.abs(silhouette.aabbMax[axis as 0 | 1 | 2])));
  clippingEntries.set("Radius", float32(Math.ceil(Math.hypot(...corner) + Math.hypot(...held) + ANIMATION_REACH)));
  return [
    memberLike(SUB_ACTOR, componentMember(SUB_ACTOR, actorName, "SubActorParam"), hash([...made.root.entries, [CREATOR_LIST, { kind: "array", items }]]), made, game.packPath, ROOM_PER_SUB_ACTOR * Math.max(0, items.length - gameItems.length)),
    memberLike("PhysicsParam", `PhysicsParam/${actorName}.al__PhysicsParam.bgyml`, hash([...physics.root.entries, ["ControllerSetPath", SMALL_COLLISION]]), physics, game.packPath),
    memberLike("Clipping", componentMember("Clipping", actorName, "ClippingParam"), hash(clippingEntries), clipping, game.packPath),
  ];
}

/** The anchor: a part without a surface (the NPC's own skeleton as its model), that makes the body. */
function anchorPack(source: GameFileSource, game: GameActor, actorName: string, body: string): ActorPackFiles {
  const model = settingOf(game, "Model");
  const rocket = openGameActor(source, CARRYING_MODEL);
  const list = settingOf(rocket, SUB_ACTOR);
  const items = [
    carriedActor(body, "VoxelRegenerateObj", [["IsSyncAppear", boolean(true)], ["IsSyncCalcAnim", boolean(false)], ["IsSyncClipping", boolean(true)], ["IsSyncHide", boolean(true)]]),
  ];
  const members = [
    memberLike("Model", componentMember("Model", actorName, "ModelParam"), model.root, model, game.packPath),
    memberLike(SUB_ACTOR, componentMember(SUB_ACTOR, actorName, "SubActorParam"), hash([[CREATOR_LIST, { kind: "array", items }]]), list, rocket.packPath),
  ];
  return makeActorPack(source, openGameActor(source, ANCHOR_MODEL), actorName, members, ["AnimInfo"]);
}

/**
 * The body: voxels that break and come back, the author's geometry drawn as the maps' voxels: the rocket's settings
 * without a material model, as most voxel parts of the maps (1 602 of the game's). Drawn as the NPCs' bodies
 * ("ModelCpu", "VoxelNPCNormal"), it showed bare crystal without its colours (seen in game).
 */
function bodyPack(source: GameFileSource, actorName: string, geometry: string, eyes: BymlHash | null, bodyLook?: "rocket"): ActorPackFiles {
  const game = openGameActor(source, BODY_MODEL);
  const parts = settingOf(game, VOXEL_PARTS);
  const map = parts.root.entries.get("VoxelPartsMap");
  const [part] = isBymlHash(map) ? [...map.entries] : [];
  if (part === undefined || !isBymlHash(part[1])) {
    throw new Error(`the actor "${BODY_MODEL}" of the game has no voxel part.`);
  }
  const entries = new Map(part[1].entries);
  if (bodyLook !== "rocket") {
    entries.delete("MaterialResource");
  }
  entries.set("Geometry", `Work/Voxel/Geometry/${geometry}.al__gen__VoxelGeometry.gyml`);
  entries.set("Label", "Silhouette");
  const root = hash([...parts.root.entries, ["VoxelPartsMap", hash([[part[0], { kind: "hash", entries }]])]]);
  const members = [memberLike(VOXEL_PARTS, componentMember(VOXEL_PARTS, actorName, "VoxelPartsParam"), root, parts, game.packPath)];
  if (eyes !== null) {
    // The eyes held by the body itself, at its origin (the place of the eyes' joint): they move as it does, without turning.
    const rocket = openGameActor(source, CARRYING_MODEL);
    const list = settingOf(rocket, SUB_ACTOR);
    const items = [hash([...eyes.entries, heldBy({ at: [0, 0, 0] })])];
    members.push(memberLike(SUB_ACTOR, componentMember(SUB_ACTOR, actorName, "SubActorParam"), hash([[CREATOR_LIST, { kind: "array", items }]]), list, rocket.packPath));
  }
  // Without the rocket's own voxel part setting, which nothing names any more.
  const own: GameActor = { ...game, files: new Map([...game.files].filter(([member]) => !member.startsWith(`Component/${VOXEL_PARTS}/`))) };
  return makeActorPack(source, own, actorName, members);
}

/** The game NPC's eyes, under the mod's name (`face`), as its list makes them. */
function eyesItem(game: GameActor, face: ReadonlyMap<string, string>): BymlHash {
  const list = settingOf(game, SUB_ACTOR).root.entries.get(CREATOR_LIST);
  const item = (list !== undefined && isBymlArray(list) ? list.items : []).filter(isBymlHash).find((one) => one.entries.get("ClassName") === EYES_CLASS);
  const archive = item?.entries.get("ArchiveName");
  const name = typeof archive === "string" ? face.get(archive) : undefined;
  if (item === undefined || name === undefined) {
    throw new Error(`the actor "${game.name}" of the game makes no eyes.`);
  }
  return hash([...item.entries, ["ArchiveName", name], ["ObjectName", name], ["ClassName", LONE_EYES_CLASS]]);
}

/** The body for "follow": "joint": the club's actor, with the NPC's model and look, its part built from the geometry. */
function heldBodyPack(source: GameFileSource, game: GameActor, actorName: string, geometry: string): ActorPackFiles {
  const club = openGameActor(source, HELD_BODY_ACTOR);
  const parts = settingOf(club, VOXEL_PARTS);
  const map = parts.root.entries.get("VoxelPartsMap");
  const [part] = isBymlHash(map) ? [...map.entries] : [];
  if (part === undefined || !isBymlHash(part[1]) || !isBymlHash(map) || map.entries.size !== 1) {
    throw new Error(`the actor "${HELD_BODY_ACTOR}" of the game has not one voxel part.`);
  }
  const look = bodyOf(game);
  const entries = new Map(part[1].entries);
  for (const key of LOOK_KEYS) {
    const value = look.entries.get(key);
    if (value !== undefined) {
      entries.set(key, value);
    }
  }
  // The club takes its material from its placement; the body has the NPC's.
  entries.delete("MaterialParameterName");
  entries.set("IsOverwriteMaterialByPlacement", boolean(false));
  entries.set("FixInfo", hash([["JointName", HELD_BODY_ROOT]]));
  entries.set("Geometry", `Work/Voxel/Geometry/${geometry}.al__gen__VoxelGeometry.gyml`);
  entries.set("Label", "Silhouette");
  // As the voxel NPCs' own body: the club keeps nothing to rebuild from (it never rebuilt).
  entries.set("IsRegisterRestoreData", boolean(true));
  entries.set("IsRegisterVoxelResultReceiver", boolean(true));
  // The club's other entries name joints of its own model ("DecoPartsJoint").
  const root = hash([["VoxelPartsMap", hash([[part[0], { kind: "hash", entries }]])]]);
  const model = settingOf(club, "Model");
  const physics = settingOf(club, "PhysicsParam");
  const members = [
    memberLike(VOXEL_PARTS, componentMember(VOXEL_PARTS, actorName, "VoxelPartsParam"), root, parts, club.packPath),
    memberLike("Model", componentMember("Model", actorName, "ModelParam"), settingOf(game, "Model").root, model, club.packPath),
    memberLike("PhysicsParam", `PhysicsParam/${actorName}.al__PhysicsParam.bgyml`, hash(Object.entries(HELD_BODY_PHYSICS).map(([key, value]) => [key, boolean(value)])), physics, club.packPath),
  ];
  return makeActorPack(source, club, actorName, members);
}

/** The eyes and legs that a voxel NPC of the game makes (game archive names), if it has them. */
function faceArchives(game: GameActor): string[] {
  const list = settingOf(game, SUB_ACTOR).root.entries.get(CREATOR_LIST);
  return (list !== undefined && isBymlArray(list) ? list.items : []).filter(isBymlHash).flatMap((item) => {
    const [className, archive] = [item.entries.get("ClassName"), item.entries.get("ArchiveName")];
    return (className === EYES_CLASS || className === LEGS_CLASS) && typeof archive === "string" ? [archive] : [];
  });
}

/**
 * The textures of a voxel material of the game ("Voxel/VoxelMaterial/<name>.vmat"), by the skin's samplers: its colour
 * and its packed normals, as its shader settings name them.
 */
function materialTextures(source: GameFileSource, material: SilhouetteNpc["material"]): Map<string, string> {
  const path = `Voxel/VoxelMaterial/${material.name}.vmat.zs`;
  if (material.kind !== "Material" || !source.has(path)) {
    throw new Error(`the material "${material.name}" is not a voxel material of the game: the eyes and legs cannot take its colour.`);
  }
  const shader = readSarc(source.readFile(path)).files.get(`${material.name}.al__VoxelMaterialShaderType.bgyml`);
  const root = shader === undefined ? undefined : (readByml(shader).root ?? undefined);
  const texture = (key: string): string => {
    const value = isBymlHash(root) ? root.entries.get(key) : undefined;
    const name = typeof value === "string" ? (value.split("/").pop() ?? "").replace(/\.ftxb$/, "") : "";
    if (name === "" || !source.has(`Tex/${name}.bntx.zs`)) {
      throw new Error(`the voxel material "${material.name}" names no texture "${key}" of the game.`);
    }
    return name;
  };
  return new Map([
    [SKIN_COLOUR_SAMPLER, texture("BaseColorTextureName")],
    [SKIN_NORMAL_SAMPLER, texture("PackNRMTextureName")],
  ]);
}

/**
 * The shader params of the material that the body's voxel material draws with: "Mt_<voxel material>" of the model its
 * "MaterialResource" names (".../VoxelNPCNormal.fmdb": "Model/VoxelNPCNormal.VoxelNPCNormal.bfres").
 */
function bodyShaderParams(source: GameFileSource, look: BymlHash, material: SilhouetteNpc["material"]): Map<string, ShaderParam> {
  const resource = look.entries.get("MaterialResource");
  const name = typeof resource === "string" ? (resource.split("/").pop() ?? "").replace(/\.fmdb$/, "") : "";
  const path = `Model/${name}.${name}.bfres.zs`;
  if (name === "" || !source.has(path)) {
    throw new Error(`the body's material model "${String(resource)}" is not in the game.`);
  }
  return readShaderParams(source.readFile(path), `Mt_${material.name}`);
}

/** Eyes or legs of the mod: the game's actor and model under `actorName`, the skin with the body's textures. */
function facePack(source: GameFileSource, gameArchive: string, actorName: string, textures: ReadonlyMap<string, string>, colours: ReadonlyMap<string, ShaderParam>, materialId: number | undefined): ActorPackFiles {
  const game = openGameActor(source, gameArchive);
  const model = settingOf(game, "Model");
  const gameModel = model.root.entries.get("ModelArcName");
  const gameModelPath = typeof gameModel === "string" ? `Model/${gameModel}.${gameModel}.bfres.zs` : "";
  if (!source.has(gameModelPath)) {
    throw new Error(`the model of "${gameArchive}" is not in the game.`);
  }
  const modelPath = `Model/${actorName}.${actorName}.bfres.zs`;
  if (source.has(modelPath)) {
    throw new Error(`the game already has a model "${actorName}": the mod's needs a name of its own.`);
  }
  const gameData = source.readFile(gameModelPath);
  const skin = readShaderParams(gameData, SKIN_MATERIAL);
  // The body's values of the params the skin has too, of the same kind.
  const shared = new Map([...colours].filter(([name, param]) => skin.get(name)?.kind === param.kind && skin.get(name)?.value.length === param.value.length));
  if (materialId !== undefined) {
    const id = skin.get(MATERIAL_ID);
    if (id === undefined || id.value.length !== 4) {
      throw new Error(`the skin of "${gameArchive}" has no "${MATERIAL_ID}" to set.`);
    }
    const value = new Uint8Array(4);
    new DataView(value.buffer).setInt32(0, materialId, true);
    shared.set(MATERIAL_ID, { kind: id.kind, value });
  }
  const data = renameBfresModel(gameData, {
    modelName: actorName,
    textures: new Map([[SKIN_MATERIAL, textures]]),
    settings: new Map([[SKIN_MATERIAL, new Map(SKIN_WAITS.map((setting) => [setting, "0"]))]]),
    params: new Map([[SKIN_MATERIAL, shared]]),
  });
  const members = [memberLike("Model", componentMember("Model", actorName, "ModelParam"), hash([...model.root.entries, ["ModelArcName", actorName]]), model, game.packPath)];
  const pack = makeActorPack(source, game, actorName, members);
  return {
    files: new Map([...pack.files, [modelPath, data]]),
    sizeTemplates: new Map([...pack.sizeTemplates, [modelPath, gameModelPath]]),
    packMemberTemplates: pack.packMemberTemplates,
    preloadPaths: pack.preloadPaths,
  };
}

/** The actors of a character with a silhouette of the mod (see the file's header), made from a voxel NPC of the game. */
export function makeSilhouetteActors(source: GameFileSource, game: GameActor, actorName: string, silhouette: SilhouetteRequest): SilhouetteActors {
  const anchor = `${actorName}Anchor`;
  const body = `${actorName}Body`;
  const npc = readSilhouetteNpc(source, game.name);
  // The eyes' and legs' skin takes the first colour's textures (the body's gave light blue feet to coloured shapes).
  const textures = materialTextures(source, silhouette.colour === undefined ? npc.material : { name: silhouette.colour, kind: "Material" });
  // "VoxelNPCEyeCenter" -> "<actor>EyeCenter", "VoxelNPCLegCenter" -> "<actor>LegCenter".
  const face = new Map(faceArchives(game).map((archive) => [archive, `${actorName}${archive.replace(/^VoxelNPC/, "")}`]));
  const colours = bodyShaderParams(source, bodyOf(game), npc.material);
  // Held by the body, the eyes are the trees' (LONE_EYES), under the same name.
  const eyesOnBody = silhouette.follow !== "joint" && silhouette.eyes === "body";
  if (silhouette.eyesAt !== undefined && (eyesOnBody || silhouette.follow === "joint")) {
    throw new Error(`a silhouette's eyes are placed ("eyesAt") only when held by their joint, in "place" mode.`);
  }
  // At rest, the eyes' joint has the character's frame: the eyes' place from it is a move in that frame.
  const eyesOffset: Vector3 | undefined = silhouette.eyesAt === undefined ? undefined : [silhouette.eyesAt[0] - npc.eyes[0], silhouette.eyesAt[1] - npc.eyes[1], silhouette.eyesAt[2] - npc.eyes[2]];
  const facePacks = [...face].map(([archive, name]) =>
    facePack(source, eyesOnBody && name.endsWith("EyeCenter") ? LONE_EYES : archive, name, textures, colours, silhouette.materialId),
  );
  if (silhouette.follow === "joint") {
    const joint: Vector3 = [npc.body.matrix[12] ?? 0, npc.body.matrix[13] ?? 0, npc.body.matrix[14] ?? 0];
    const held = { name: body, className: HELD_BODY_CLASS, hold: { joint: npc.body.joint } };
    return {
      carrierMembers: carrierMembers(game, actorName, held, { joint: EYES_JOINT }, face, silhouette, joint),
      carrierWithout: [VOXEL_PARTS, VOXEL_SHAPE, "ModelClusterUser"],
      carried: [...facePacks, heldBodyPack(source, game, body, silhouette.geometry)],
      carrierReferences: new Map(),
      files: new Map(),
      sizeTemplates: new Map(),
      preloadPaths: [],
    };
  }
  const graph = silhouette.animations === "game" ? { carrierReferences: new Map<string, string>(), files: new Map<string, Uint8Array>(), sizeTemplates: new Map<string, string>(), preloadPaths: [] } : smallAnimationGraph(source, game, actorName);
  return {
    ...graph,
    // The anchor by the eyes' joint, where the eyes are ("eyesAt"): the body follows its place (not its turns), and holds the eyes, which then stay on it (seen in game);
    // or, with "eyes": "joint", the carrier holds them by that joint, and they turn alone.
    carrierMembers: carrierMembers(game, actorName, { name: anchor, className: "PartsModel", hold: { joint: EYES_JOINT, offset: eyesOffset } }, eyesOnBody ? null : { joint: EYES_JOINT, offset: eyesOffset }, face, silhouette, npc.eyes),
    carrierWithout: [VOXEL_PARTS, VOXEL_SHAPE, "ModelClusterUser"],
    carried: [
      ...facePacks,
      anchorPack(source, game, anchor, body),
      bodyPack(source, body, silhouette.geometry, eyesOnBody ? eyesItem(game, face) : null, silhouette.bodyLook),
    ],
  };
}

export interface SilhouetteGeometryFiles {
  /** The geometry's two archives, by game path (with ".zs"), not compressed. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /** As the preload lists name the geometry. */
  readonly preloadLine: string;
}

/** The game files of the author's geometry. */
export function silhouetteGeometryFiles(name: string, archives: PieceVoxelArchives): SilhouetteGeometryFiles {
  const paths = (geometry: string): [string, string] => [`Voxel/Geometry/${geometry}.alsarc.zs`, `ObjectData/Voxel/${geometry}.alsarc.zs`];
  const [geometryPath, dataPath] = paths(name);
  const [geometryModel, dataModel] = paths(SIZE_MODEL);
  return {
    files: new Map([[geometryPath, archives.geometryArchive], [dataPath, archives.voxelDataArchive]]),
    sizeTemplates: new Map([[geometryPath, geometryModel], [dataPath, dataModel]]),
    preloadLine: geometryPath.replace(/\.zs$/, ""),
  };
}
