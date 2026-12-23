/**
 * The viewer's work on the game files, without any window: list the maps, read one scenario of a map (optionally with
 * a patch applied in memory, so that the user sees their creation without installing it) and mesh its voxel pieces.
 */

import { reachesHeights, sublayersOf, type HeightRange, type Sublayer } from "./sublayers.ts";
import { railGraphOf } from "./railGraph.ts";
import {
  actorPackNames,
  bananaRowsById,
  cameraTicketCounts,
  fieldNames,
  preloadLines,
  resourcesOf,
  textLabelsById,
  type CapturedResources,
  type ResourceOwner,
} from "./captureResources.ts";
import type { GameNameKind } from "./gameName.ts";
import { gameNameTexts, npcTexts } from "./npcTexts.ts";
import { npcPose, type NpcPoseData } from "./npcPose.ts";
import type { GameNpc } from "./gameNpcList.ts";
import { readGameNpc } from "./gameNpcs.ts";
import { decorOf, readDecorPlacements } from "../../core/voxel/materialDecor.ts";
import { decorInArea, placedDecorOf, type DecorArea, type DecorCount, type PlacedDecor } from "../../core/voxel/placedDecor.ts";
import type { GameLanguage } from "./gameTexts.ts";
import { isDeepStrictEqual } from "node:util";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import type { PatchFile } from "../../core/bnzon/readPatchFile.ts";
import { decodeTaggedValue, encodeTaggedValue, type TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, isBymlScalar, type BymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { compressZstd, decompressZstd } from "../../core/formats/zstd.ts";
import { buildShapedPieceArchives } from "../../core/voxel/voxelPieceFiles.ts";
import type { InstalledVersions } from "../../core/game/installedVersions.ts";
import { openStageMap, type GameFileSource } from "../../core/maps/stageMapFile.ts";
import { boundsOverlap, placedBounds, type Eraser, type Placement } from "../../core/voxel/carve.ts";
import { buildCarvedPieceMesh, buildPieceMesh, buildShapedPieceMesh, DEFAULT_MAX_SAMPLES, hasPieceGeometry, pieceBox, pieceSlotNames, readPieceDensities } from "./pieceMesh.ts";
import type { PreviewJob } from "./terrainPreview.ts";
import { paintRainfalls, readGamePieceVoxels, resamplePiece, withPieceMaterials } from "../../core/voxel/rainfallPaint.ts";
import { buildSolidPiece } from "../../core/voxel/solids.ts";
import { solidOfPreview } from "./terrainPreview.ts";
import { readGameMaps, type GameWorld } from "../../core/game/gameWorlds.ts";
import { readEnvironmentMoods, type EnvironmentMoods } from "../../core/game/environmentMoods.ts";
import type { MoodValue } from "../../core/game/moodSettings.ts";
import { readMoodValues } from "../../core/game/moodValues.ts";
import { buildModifierTerrain, type ModifierTerrainPart } from "./modifierTerrain.ts";
import type {
  AssetShapes,
  BoxPlacement,
  CompressedTexture,
  ElementShape,
  ShapeRequest,
  SinkholeShape,
  DecodedTexture,
  LinkTargetKind,
  ObjectModelData,
  PieceMeshData,
  PreviewPieceMesh,
  PiecePrimitive,
  SceneData,
  SceneLink,
  GameShot,
  SceneObject,
  SceneSwitch,
  Vec3,
  MaterialDecor,
  MaterialDecorPlacement,
  VoxelMaterialLook,
  VoxelMaterialPresets,
} from "./sceneData.ts";
import type { VoxelMaterialSheet } from "../../core/voxel/voxelMaterialTypes.ts";
import { readAllVoxelMaterialPresets, readScenePaletteKeys, readVoxelMaterialLook, readVoxelMaterialPresets, readVoxelMaterialSheet, readEdibleMaterials, sceneOf } from "../../core/voxel/voxelMaterials.ts";
import { readMaterialTable, readVoxelFieldParts, type VoxelFieldMesh } from "../../core/voxel/voxelConst.ts";
import { materialChangeOf } from "../../core/voxel/materialChange.ts";
import { decodeColorTexture, readBc7Texture } from "./gameTextures.ts";
import { buildObjectModel, modelNameInPack } from "./objectModels.ts";
import { buildVoxelNpcModel, isVoxelNpcPack } from "./voxelNpcModel.ts";

/** The lists of a scenario that hold placed objects. */
const OBJECT_LISTS = ["ObjectList", "AreaList", "VoxelObjList", "PlayerList"] as const;
const STAGE_PREFIX = "StageData/";
const STAGE_SUFFIX = ".alsarc.zs";
const GEOMETRY_PATTERN = /Geometry\/([^/]+)\.al__gen__VoxelGeometry\.gyml$/;

/** A source that reads the files a patch changed first, then the game. */
function withChangedFiles(game: GameFileSource, changed: ReadonlyMap<string, Uint8Array>, compressed: boolean): GameFileSource {
  return {
    has: (gamePath) => changed.has(gamePath) || game.has(gamePath),
    readFile: (gamePath) => {
      const stored = changed.get(gamePath);
      if (stored === undefined) {
        return game.readFile(gamePath);
      }
      return compressed && gamePath.endsWith(".zs") ? decompressZstd(stored) : stored;
    },
  };
}

function numberOf(value: BymlValue | undefined): number {
  if (!isBymlScalar(value) || value.bytes.length < 4) {
    return 0;
  }
  const view = new DataView(value.bytes.buffer, value.bytes.byteOffset, 4);
  if (value.typeCode === BymlTypeCode.float32) {
    return view.getFloat32(0, true);
  }
  return value.typeCode === BymlTypeCode.int32 ? view.getInt32(0, true) : 0;
}

function vectorField(object: BymlHash, key: string, fallback: Vec3): Vec3 {
  const value = object.entries.get(key);
  if (!isBymlHash(value)) {
    return fallback;
  }
  return [numberOf(value.entries.get("X")), numberOf(value.entries.get("Y")), numberOf(value.entries.get("Z"))];
}

/** Deep enough for the copies links hold inside copies (a few levels in the game's maps); deeper ones are cut. */
const MAX_LINK_DEPTH = 8;

/**
 * The links of an object (or of a copy a link holds), each with the links inside its target's copy. A target is a
 * switch (a "StageSwitch…"), a placed object of the scene, or another thing that exists only as the link's copy.
 */
function linksOf(object: BymlHash, placedIds: ReadonlySet<string>, depth: number): SceneLink[] {
  const links: SceneLink[] = [];
  const linkHash = object.entries.get("Links");
  for (const [name, targets] of isBymlHash(linkHash) ? linkHash.entries : []) {
    for (const target of isBymlArray(targets) ? targets.items : []) {
      if (!isBymlHash(target)) {
        continue;
      }
      const targetId = textField(target, "Id") ?? "";
      const targetUnit = textField(target, "UnitConfigName") ?? "";
      const targetKind: LinkTargetKind = targetUnit.startsWith("StageSwitch") ? "switch" : placedIds.has(targetId) ? "object" : "other";
      links.push({
        name,
        targetId,
        linkType: textField(target, "LinkType") ?? "",
        targetKind,
        targetLabel: textField(target, "comment") ?? textField(target, "LinkLabel") ?? targetUnit,
        targetUnit,
        targetClass: textField(target, "ParameterClassName") ?? "",
        targetLinks: depth + 1 < MAX_LINK_DEPTH ? linksOf(target, placedIds, depth + 1) : [],
      });
    }
  }
  return links;
}

/** The first copy a link holds, or null. */
function linkedCopy(object: BymlHash, name: string): BymlHash | null {
  const links = object.entries.get("Links");
  const targets = isBymlHash(links) ? links.entries.get(name) : undefined;
  const target = isBymlArray(targets) ? targets.items[0] : undefined;
  return isBymlHash(target) ? target : null;
}

/**
 * The shot of one of the game's barrels as Create draws its own: a `CannonBarrelTarget`
 * (a barrel without a base) holds where DK lands in its link "PlayerTargetPos", or the next barrel in
 * "CannonBarrelTarget_NextBarrel"; a `CannonBarrelSwitch` (a barrel on its base) holds its target in its link. Null for
 * anything else: a `CannonBarrel` of the bonus rooms shoots straight ahead, to no point the game writes.
 */
function gameShotIn(object: BymlHash, className: string): GameShot | null {
  const target = className === "CannonBarrelSwitch" ? linkedCopy(object, "CannonBarrelSwitch_CannonBarrel") : className === "CannonBarrelTarget" ? object : null;
  const landing = target === null ? null : (linkedCopy(target, "PlayerTargetPos") ?? linkedCopy(target, "CannonBarrelTarget_NextBarrel"));
  if (target === null || landing === null) {
    return null;
  }
  return {
    from: vectorField(target, "Translate", [0, 0, 0]),
    landing: vectorField(landing, "Translate", [0, 0, 0]),
    arcHeight: numberOf(target.entries.get("ParabolaHeight")),
    straight: flagField(target, "IsDirect"),
  };
}

/**
 * A RecycleVoxel's box B: the copy its "RecycleTarget" link holds (B exists only there, in no list of the map);
 * null without that link.
 */
function recycleTargetOf(object: BymlHash): BoxPlacement | null {
  const target = linkedCopy(object, "RecycleTarget");
  if (target === null) {
    return null;
  }
  return {
    position: vectorField(target, "Translate", [0, 0, 0]),
    rotation: vectorField(target, "Rotate", [0, 0, 0]),
    scale: vectorField(target, "Scale", [1, 1, 1]),
  };
}

function textField(object: BymlHash, key: string): string | null {
  const value = object.entries.get(key);
  return typeof value === "string" && value !== "" ? value : null;
}

const WORK_PATH = /^Work\/(.+)\.gyml$/;
/** Enough steps to follow an actor's parents; the game's chains are short. */
const MAX_PARENT_STEPS = 8;

function rootOf(data: Uint8Array | undefined): BymlValue | undefined {
  return data === undefined ? undefined : (readByml(data).root ?? undefined);
}

/**
 * The first VoxelParts entry of an actor ("VoxelPartsMap.Default", or its first entry), from its pack, following the
 * actor's parents like `geometryInPack`; null when it has none.
 */
function voxelPartsInPack(files: ReadonlyMap<string, Uint8Array>, actor: string): BymlHash | null {
  let actorMember: string | undefined = `Actor/${actor}.al__Actor__ActorParam.bgyml`;
  for (let step = 0; step < MAX_PARENT_STEPS && actorMember !== undefined; step++) {
    const setting = rootOf(files.get(actorMember));
    if (setting === undefined) {
      break;
    }
    const voxelParts = getAtPath(setting, ["Components", "VoxelParts"]);
    const workPath = typeof voxelParts === "string" ? WORK_PATH.exec(voxelParts) : null;
    if (workPath?.[1] !== undefined) {
      const map = getAtPath(rootOf(files.get(`${workPath[1]}.bgyml`)) ?? "", ["VoxelPartsMap"]);
      if (!isBymlHash(map)) {
        return null;
      }
      const entry = map.entries.get("Default") ?? [...map.entries.values()][0];
      return isBymlHash(entry) ? entry : null;
    }
    const parent = getAtPath(setting, ["$parent"]);
    const parentPath = typeof parent === "string" ? WORK_PATH.exec(parent) : null;
    actorMember = parentPath?.[1] === undefined ? undefined : `${parentPath[1]}.bgyml`;
  }
  return null;
}

/**
 * A piece whose shape the game makes itself ("InitShapeType: Primitive", no geometry file): a cube (the default) or a
 * cylinder ("PrimitiveType"), stretched by the placed object's scale; and its material slot, from the object's fields
 * named by "MaterialParameterName" ("MaterialType" and "MaterialTypeSlotId" by default), as "<Type>_Type_<NN>".
 */
function primitiveOf(parts: BymlHash, object: BymlHash): PiecePrimitive | null {
  if (textField(parts, "InitShapeType") !== "Primitive") {
    return null;
  }
  const kind = textField(parts, "PrimitiveType") === "Cylinder" ? "cylinder" : "cube";
  const parameter = textField(parts, "MaterialParameterName") ?? "MaterialType";
  const type = textField(object, parameter);
  const slotValue = object.entries.get(`${parameter}SlotId`);
  const slotNumber =
    isBymlScalar(slotValue) && slotValue.typeCode === BymlTypeCode.int32
      ? new DataView(slotValue.bytes.buffer, slotValue.bytes.byteOffset, 4).getInt32(0, true)
      : 0;
  const slot = type === null || type === "Invalid" ? "Primitive" : `${type}_Type_${String(slotNumber).padStart(2, "0")}`;
  return { kind, slot };
}

/**
 * The geometry of an actor, from its pack: the actor setting names its VoxelParts setting ("Components.VoxelParts"),
 * or its parent's does ("$parent"); that setting names the geometry. A pack can hold the settings of several actors (a
 * piece of a patch keeps those of the game piece it was made from), so the actor's own chain is followed.
 */
function geometryInPack(files: ReadonlyMap<string, Uint8Array>, actor: string): string | null {
  let actorMember: string | undefined = `Actor/${actor}.al__Actor__ActorParam.bgyml`;
  for (let step = 0; step < MAX_PARENT_STEPS && actorMember !== undefined; step++) {
    const setting = rootOf(files.get(actorMember));
    if (setting === undefined) {
      break;
    }
    const voxelParts = getAtPath(setting, ["Components", "VoxelParts"]);
    const workPath = typeof voxelParts === "string" ? WORK_PATH.exec(voxelParts) : null;
    if (workPath?.[1] !== undefined) {
      const parts = rootOf(files.get(`${workPath[1]}.bgyml`));
      const path = parts === undefined ? undefined : getAtPath(parts, ["VoxelPartsMap", "Default", "Geometry"]);
      const match = typeof path === "string" ? GEOMETRY_PATTERN.exec(path) : null;
      return match?.[1] ?? null;
    }
    const parent = getAtPath(setting, ["$parent"]);
    const parentPath = typeof parent === "string" ? WORK_PATH.exec(parent) : null;
    actorMember = parentPath?.[1] === undefined ? undefined : `${parentPath[1]}.bgyml`;
  }
  return null;
}

/** A boolean field of an object (false when it is missing or not a boolean). */
function flagField(object: BymlHash, key: string): boolean {
  const value = object.entries.get(key);
  return isBymlScalar(value) && value.typeCode === BymlTypeCode.boolean && value.bytes.some((byte) => byte !== 0);
}

/**
 * Whether erasers dig into pieces of this class. The breakable fragments (`VoxelBreakFragmentMapParts`) stay whole in
 * the game (the podium's entrance of the rhinodrome, under the eraser of its reception island); every other piece is dug.
 */
function isCarvedByErasers(className: string): boolean {
  return className !== "VoxelBreakFragmentMapParts";
}

/** An object's `Priority` (0 when missing), from its fields as tagged JSON ({ "$i32": 2 }) or plain. */
export function carvingPriority(fields: Readonly<Record<string, unknown>>): number {
  const field = fields["Priority"];
  const value = typeof field === "object" && field !== null && "$i32" in field ? (field as { $i32: unknown }).$i32 : field;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Whether an eraser digs into a piece by their `Priority`: only into a piece of a lower one. A supposition,
 * not proven: Core's start-area eraser (Priority 0) is the twin of the piece it overlaps (Priority 2) and would
 * otherwise remove it whole, its ramp with it, which the game shows; the rhinodrome's erasers outrank the pieces they dig.
 */
export function erasesByPriority(eraserPriority: number, piecePriority: number): boolean {
  return piecePriority < eraserPriority;
}

export class ViewerSession {
  private readonly game: GameFileSource & { listPaths(): string[] };
  private readonly installed: InstalledVersions | null;
  private source: GameFileSource;
  private readonly geometryOfActor = new Map<string, string | null>();
  private readonly lookOfActor = new Map<string, { readonly model: string | null; readonly voxelNpc: boolean }>();
  private readonly objectModels = new Map<string, ObjectModelData>();
  private readonly voxelNpcModels = new Map<string, ObjectModelData>();
  private readonly meshes = new Map<string, PieceMeshData>();
  /** The worlds of the game (read once, when the window first asks). */
  private worlds: GameWorld[] | null = null;
  /** The game's placements of decor (read once, when the window first asks). */
  private decorPlacements: MaterialDecorPlacement[] | null = null;
  /** The size of a game piece's voxel file made again on a cell size, by "<piece>/<cell size>" (see `pieceFileSize`). */
  private readonly pieceFileSizes = new Map<string, number>();
  /** The decor placed ahead in the level and scenario last asked (one kept: a level's file can be 30 MB). */
  private placedDecor: { readonly key: string; readonly decor: PlacedDecor | null } | null = null;
  /** The most samples one material of a piece keeps (the parameter "Terrain detail"; Infinity: all). */
  private maxSamples = DEFAULT_MAX_SAMPLES;
  /** The pieces of the scene last opened that erasers dig into, and the erasers, by Id. */
  private carving = new Map<string, { geometry: string; placement: Placement; erasers: readonly { geometry: string; placement: Placement }[] }>();
  private readonly carvedMeshes = new Map<string, PieceMeshData>();
  /** The elements of the scene last opened, and the terrain its area shapes make (computed once, when asked). */
  private sceneObjects: readonly SceneObject[] = [];
  private modifierTerrainParts: ModifierTerrainPart[] | null = null;
  /** The precomputed terrain fields of the scene last opened, and their meshes (computed once, when asked). */
  private fieldEntries: { id: string; position: Vec3; rotation: Vec3; size: Vec3 }[] = [];
  /** The elements of the scene last opened that the game does not read (see `ignoredObjects`). */
  private ignoredIdSet = new Set<string>();
  private fieldScene: string | null = null;
  /** The names each actor's pack gives (read at the first capture that needs them). */
  private readonly packNamesOfActor = new Map<string, string[]>();
  /** The map and scenario last opened. */
  private openedStage: { readonly name: string; readonly scenario: number } | null = null;
  /** The placed elements of the scene last opened, as the map writes them, by Id (for captures). */
  private placedById = new Map<string, BymlHash>();
  /** What captures read of the scene last opened (read at the first capture). */
  private captureCache: {
    tickets: Map<string, number>;
    preload: string[];
    texts: Map<string, { file: string; label: string }[]>;
    bananas: Map<string, string>;
  } | null = null;
  /** The material names of the scene's fields (read when a field is first meshed). */
  private materialNames: string[] | null = null;
  /** The fields meshed so far, by Id (meshed when first asked). */
  private fieldMeshes = new Map<string, VoxelFieldMesh>();
  /** The sinkholes of the scene last opened: each peg and the hole it opens. */
  private sinkholeEntries: SinkholeShape[] = [];
  private readonly looks = new Map<string, VoxelMaterialLook>();
  private environmentMoodList: EnvironmentMoods[] | undefined;
  /** Every palette of the game, read at the first need. */
  private palettes: VoxelMaterialPresets | null = null;
  private edible: readonly string[] | null = null;
  private readonly voxelPartsOfActor = new Map<string, BymlHash | null>();

  constructor(game: GameFileSource & { listPaths(): string[] }, installed: InstalledVersions | null) {
    this.game = game;
    this.installed = installed;
    this.source = game;
  }

  /** The names of the game's maps, sorted. */
  listStages(): string[] {
    return this.game
      .listPaths()
      .filter((path) => path.startsWith(STAGE_PREFIX) && path.endsWith(STAGE_SUFFIX) && !path.slice(STAGE_PREFIX.length).includes("/"))
      .map((path) => path.slice(STAGE_PREFIX.length, -STAGE_SUFFIX.length));
  }

  /** Reads one scenario (numbered from 1) of a map, with `creation` applied in memory first when it is given. */
  openScene(stage: string, scenario: number, creation: PatchFile | null): SceneData {
    let source: GameFileSource = this.game;
    let patchReport: readonly string[] = [];
    let warnings: readonly string[] = [];
    if (creation !== null) {
      const result = applyBnzonPatch(creation.patch, this.game, this.installed, creation.assets, { forPreview: true });
      source = withChangedFiles(this.game, result.files, result.compressed);
      patchReport = result.report;
      warnings = result.warnings;
    }
    if (source !== this.source) {
      this.source = source;
      this.meshes.clear();
      this.geometryOfActor.clear();
      this.voxelPartsOfActor.clear();
    }
    this.carvedMeshes.clear();
    const map = openStageMap(source, stage);
    const scenarioData = map.scenarios[scenario - 1];
    this.openedStage = { name: stage, scenario };
    if (scenarioData === undefined) {
      throw new Error(`The map "${stage}" has ${map.scenarios.length} scenario(s); there is no scenario ${scenario}.`);
    }
    /** The objects of the scenario as the game has it, by Id (only with a patch: to see what it added or changed). */
    const originals = new Map<string, BymlHash>();
    if (creation !== null) {
      const original = openStageMap(this.game, stage).scenarios[scenario - 1];
      for (const listName of OBJECT_LISTS) {
        const list = original?.entries.get(listName);
        for (const item of isBymlArray(list) ? list.items : []) {
          const id = isBymlHash(item) ? item.entries.get("Id") : undefined;
          if (isBymlHash(item) && typeof id === "string") {
            originals.set(id, item);
          }
        }
      }
    }

    // The precomputed terrain fields of the scenario (their cells are read when the window asks, see voxelFields).
    this.fieldEntries = [];
    this.fieldScene = sceneOf(source, stage, scenario);
    const fieldList = scenarioData.entries.get("VoxelField");
    for (const item of isBymlArray(fieldList) ? fieldList.items : []) {
      const id = isBymlHash(item) ? textField(item, "Id") : null;
      if (isBymlHash(item) && id !== null) {
        this.fieldEntries.push({ id, position: vectorField(item, "Translate", [0, 0, 0]), rotation: vectorField(item, "Rotate", [0, 0, 0]), size: vectorField(item, "Scale", [1, 1, 1]) });
      }
    }

    const placed: { listName: string; object: BymlHash }[] = [];
    for (const listName of OBJECT_LISTS) {
      const list = scenarioData.entries.get(listName);
      for (const item of isBymlArray(list) ? list.items : []) {
        if (isBymlHash(item) && typeof item.entries.get("Id") === "string") {
          placed.push({ listName, object: item });
        }
      }
    }
    // The sinkholes: each peg (SinkholeGenerator) holds its hole in its links ("Sinkhole"), placed and sized there.
    this.sinkholeEntries = [];
    for (const { object } of placed) {
      const pegId = textField(object, "Id");
      if (textField(object, "ParameterClassName") !== "SinkholeGenerator" || pegId === null) {
        continue;
      }
      const links = object.entries.get("Links");
      const holes = isBymlHash(links) ? links.entries.get("Sinkhole") : undefined;
      const hole = isBymlArray(holes) ? holes.items[0] : undefined;
      if (isBymlHash(hole)) {
        this.sinkholeEntries.push({
          pegId,
          pegPosition: vectorField(object, "Translate", [0, 0, 0]),
          position: vectorField(hole, "Translate", [0, 0, 0]),
          scale: vectorField(hole, "Scale", [1, 1, 1]),
        });
      }
    }
    const placedIds = new Set(placed.map(({ object }) => textField(object, "Id") ?? ""));
    this.placedById = new Map(placed.map(({ object }) => [textField(object, "Id") ?? "", object]));
    this.captureCache = null;
    const switches = new Map<string, { label: string; saved: boolean; writers: string[]; readers: string[] }>();

    const objects: SceneObject[] = placed.map(({ listName, object }) => {
      const id = textField(object, "Id") ?? "";
      const className = textField(object, "ParameterClassName") ?? "";
      const unitName = textField(object, "UnitConfigName") ?? "";
      const { pieceGeometry, piecePrimitive: primitive, modelName, voxelNpc } = this.shapeOf(listName, className, unitName, object);
      const links = linksOf(object, placedIds, 0);
      for (const link of links) {
        if (link.targetKind === "switch") {
          const entry = switches.get(link.targetId) ?? { label: link.targetLabel, saved: link.targetUnit === "StageSwitchSave", writers: [], readers: [] };
          (link.linkType === "Write" ? entry.writers : entry.readers).push(id);
          switches.set(link.targetId, entry);
        }
      }
      const fields: Record<string, unknown> = {};
      for (const [key, value] of object.entries) {
        if (key !== "Links") {
          fields[key] = encodeTaggedValue(value);
        }
      }
      return {
        id,
        list: listName,
        className,
        unitName,
        label: textField(object, "comment") ?? (className !== "" ? className : unitName),
        position: vectorField(object, "Translate", [0, 0, 0]),
        rotation: vectorField(object, "Rotate", [0, 0, 0]),
        scale: vectorField(object, "Scale", [1, 1, 1]),
        pieceGeometry,
        modelName,
        ...(voxelNpc === true ? { voxelNpc } : {}),
        piecePrimitive: primitive,
        addedByPatch: creation !== null && !originals.has(id),
        changedByPatch: originals.has(id) && !isDeepStrictEqual(originals.get(id), object),
        isEraser: false,
        ignoredByGame: false,
        carvedBy: [],
        materialChange: materialChangeOf(className, fields),
        links,
        fields,
        rail: className === "Minecart" ? railGraphOf(object) : null,
        recycleTarget: className === "RecycleVoxel" ? recycleTargetOf(object) : null,
        shot: gameShotIn(object, className),
        eraserFlag: flagField(object, "IsEraser"),
      };
    }).map(({ eraserFlag, ...object }) => ({ ...object, isEraser: eraserFlag && object.pieceGeometry !== null }));
    const carvedObjects = this.findCarving(objects);
    this.sceneObjects = objects;
    this.fieldMeshes = new Map();
    this.materialNames = null;
    this.modifierTerrainParts = null;
    let materialPresets: VoxelMaterialPresets = {};
    try {
      materialPresets = readVoxelMaterialPresets(source, stage, scenario);
    } catch (error) {
      warnings = [...warnings, `The terrain materials could not be read: ${error instanceof Error ? error.message : String(error)}`];
    }

    const sceneSwitches: SceneSwitch[] = [...switches].map(([id, entry]) => ({ id, ...entry }));
    const ignoredIds = this.ignoredObjects(source, carvedObjects);
    this.ignoredIdSet = ignoredIds;
    return {
      stage,
      scenario,
      scenarioCount: map.scenarios.length,
      objects: carvedObjects.map((object) => (ignoredIds.has(object.id) ? { ...object, ignoredByGame: true } : object)),
      switches: sceneSwitches,
      patchName: creation?.patch.name ?? null,
      patchReport,
      warnings,
      materialPresets,
    };
  }

  /**
   * Which erasers dig into which pieces: an eraser digs into every other piece of a lower `Priority` whose box (once
   * placed) overlaps its own, except the breakable fragments (`VoxelBreakFragmentMapParts`), which the game leaves whole. Kept for `carvedPieceMesh`.
   */
  private findCarving(objects: readonly SceneObject[]): SceneObject[] {
    this.carving = new Map();
    const erasers = objects.filter((object) => object.isEraser && object.pieceGeometry !== null);
    if (erasers.length === 0) {
      return [...objects];
    }
    const placementOf = (object: SceneObject): Placement => ({ position: object.position, rotation: object.rotation, scale: object.scale });
    const boxes = new Map<string, ReturnType<typeof pieceBox>>();
    const boundsOf = (object: SceneObject): { min: Vec3; max: Vec3 } | null => {
      const geometry = object.pieceGeometry;
      if (geometry === null) {
        return null;
      }
      if (!boxes.has(geometry)) {
        try {
          boxes.set(geometry, pieceBox(this.source, geometry));
        } catch {
          boxes.set(geometry, null);
        }
      }
      const box = boxes.get(geometry) ?? null;
      return box === null ? null : placedBounds(box, placementOf(object));
    };
    const eraserBounds = erasers.map((eraser) => ({ eraser, bounds: boundsOf(eraser) }));
    return objects.map((object) => {
      if (object.isEraser || object.pieceGeometry === null || !isCarvedByErasers(object.className)) {
        return object;
      }
      const bounds = boundsOf(object);
      const priority = carvingPriority(object.fields);
      const digging = eraserBounds.filter(
        (entry) =>
          bounds !== null &&
          entry.bounds !== null &&
          erasesByPriority(carvingPriority(entry.eraser.fields), priority) &&
          boundsOverlap(bounds, entry.bounds),
      );
      if (digging.length === 0) {
        return object;
      }
      this.carving.set(object.id, {
        geometry: object.pieceGeometry,
        placement: placementOf(object),
        erasers: digging.map(({ eraser }) => ({ geometry: eraser.pieceGeometry ?? "", placement: placementOf(eraser) })),
      });
      return { ...object, carvedBy: digging.map(({ eraser }) => eraser.id) };
    });
  }

  /** The terrain that the area shapes of the scene last opened add, dug by the ones that dig (editor/viewer/modifierTerrain.ts). */
  modifierTerrain(): ModifierTerrainPart[] {
    this.modifierTerrainParts ??= buildModifierTerrain(this.sceneObjects.filter((object) => !this.ignoredIdSet.has(object.id)));
    return this.modifierTerrainParts;
  }

  /**
   * The precomputed terrain of the scenario last opened: each field of its "VoxelField" list, meshed by material, in
   * the field's own frame (core/voxel/voxelConst.ts). Computed once per scene.
   */
  /**
   * The precomputed fields of the scene last opened; with `heights`, only those that reach into them (a sublayer), the
   * others are not even read.
   */
  voxelFields(heights: HeightRange | null = null): VoxelFieldMesh[] {
    const scene = this.fieldScene;
    const wanted = this.fieldEntries.filter((entry) => heights === null || reachesHeights(entry.position[1], entry.size[1], heights));
    if (wanted.some((entry) => !this.fieldMeshes.has(entry.id))) {
      this.materialNames ??= scene === null ? [] : readMaterialTable(this.source, scene);
    }
    const materials = this.materialNames ?? [];
    return wanted.map((entry) => {
      const known = this.fieldMeshes.get(entry.id);
      if (known !== undefined) {
        return known;
      }
      const made = this.meshField(entry, scene, materials);
      this.fieldMeshes.set(entry.id, made);
      return made;
    });
  }

  /** What these captured elements need, and the placed ones among them as the map writes them (see `ViewerApi`). */
  captureResources(owners: readonly ResourceOwner[]): { resources: CapturedResources; objects: Record<string, unknown> } {
    const stage = this.openedStage;
    if (stage === null) {
      throw new Error("No map is open.");
    }
    this.captureCache ??= {
      tickets: cameraTicketCounts(this.source, stage.name),
      preload: preloadLines(this.source, stage.name, stage.scenario),
      texts: textLabelsById(this.source),
      bananas: bananaRowsById(this.source),
    };
    const objects: Record<string, unknown> = {};
    const named = owners.map((owner) => {
      const placed = this.placedById.get(owner.id);
      if (placed !== undefined) {
        objects[owner.id] = encodeTaggedValue(placed);
      }
      let packNames = this.packNamesOfActor.get(owner.unitName);
      if (packNames === undefined) {
        packNames = actorPackNames(this.source, owner.unitName);
        this.packNamesOfActor.set(owner.unitName, packNames);
      }
      return { ...owner, names: [...packNames, ...(placed === undefined ? [] : fieldNames(placed))] };
    });
    const resources = resourcesOf(named, stage.name, this.captureCache);
    // A preload list can name a file the game does not have (the lagoon names an "NpcCommon" camera setting that is
    // nowhere): such a line cannot be added to another list, the patcher refuses it.
    const source = this.source;
    const existing = resources.preloadPaths.filter((path) => source.has(path) || source.has(`${path}.zs`));
    return { resources: { ...resources, preloadPaths: existing }, objects };
  }

  /**
   * The sublayers of a scenario of a map, read from the game without opening it (only its FloorArea_Area zones):
   * for the Sublayer list before a map is loaded.
   */
  sublayersOfScenario(stage: string, scenario: number): Sublayer[] {
    const data = openStageMap(this.game, stage).scenarios[scenario - 1];
    if (data === undefined) {
      return [];
    }
    const areas: Pick<SceneObject, "list" | "className" | "pieceGeometry" | "position" | "scale" | "fields">[] = [];
    for (const listName of OBJECT_LISTS) {
      const list = data.entries.get(listName);
      for (const item of isBymlArray(list) ? list.items : []) {
        if (!isBymlHash(item) || textField(item, "ParameterClassName") !== "FloorArea") {
          continue;
        }
        const floor = item.entries.get("FloorIdx");
        areas.push({
          list: listName,
          className: "FloorArea",
          pieceGeometry: null,
          position: vectorField(item, "Translate", [0, 0, 0]),
          scale: vectorField(item, "Scale", [1, 1, 1]),
          fields: { FloorIdx: floor === undefined ? null : encodeTaggedValue(floor), ModelName: textField(item, "ModelName") },
        });
      }
    }
    return sublayersOf(areas);
  }

  /** One field meshed under the terrain detail's budget (its problem kept when it cannot be read). */
  private meshField(entry: { id: string; position: Vec3; rotation: Vec3; size: Vec3 }, scene: string | null, materials: readonly string[]): VoxelFieldMesh {
    try {
      if (scene === null) {
        throw new Error("the scenario has no scene.");
      }
      const { parts, reduction } = readVoxelFieldParts(this.source, scene, entry.id, materials, this.maxSamples === Number.POSITIVE_INFINITY ? 64_000_000 : this.maxSamples);
      return { ...entry, parts, reduction, problem: null };
    } catch (error: unknown) {
      return { ...entry, parts: [], reduction: 1, problem: error instanceof Error ? error.message : String(error) };
    }
  }

  /** The sinkholes of the scene last opened: each peg (SinkholeGenerator) and the hole under it (its "Sinkhole"). */
  sinkholes(): SinkholeShape[] {
    return this.sinkholeEntries;
  }

  /** The maps of the game: the worlds in its order, then the other kinds of map, with their scenarios (core/game/gameWorlds.ts). */
  listWorlds(): GameWorld[] {
    this.worlds ??= readGameMaps(this.source);
    return this.worlds;
  }

  /** Changes how finely pieces are meshed; the meshes already made are forgotten (made again when asked). */
  setMaxSamples(maxSamples: number): void {
    if (maxSamples !== this.maxSamples) {
      this.maxSamples = maxSamples;
      this.meshes.clear();
      this.carvedMeshes.clear();
      this.fieldMeshes = new Map();
    this.materialNames = null;
    }
  }

  /** The mesh of a piece of the scene last opened that erasers dig into (computed once, then kept). */
  carvedPieceMesh(objectId: string): PieceMeshData {
    const carving = this.carving.get(objectId);
    if (carving === undefined) {
      throw new Error("No eraser digs into this element of the scene.");
    }
    let mesh = this.carvedMeshes.get(objectId);
    if (mesh === undefined) {
      try {
        const erasers: Eraser[] = carving.erasers.map(({ geometry, placement }) => ({
          grids: readPieceDensities(this.source, geometry, this.maxSamples).materials.map(({ grid }) => grid),
          placement,
        }));
        mesh = buildCarvedPieceMesh(readPieceDensities(this.source, carving.geometry, this.maxSamples), carving.placement, erasers);
      } catch (error: unknown) {
        mesh = { geometry: carving.geometry, materials: [], reduction: 1, problem: error instanceof Error ? error.message : String(error) };
      }
      this.carvedMeshes.set(objectId, mesh);
    }
    return mesh;
  }

  /** The mesh of a voxel piece of the scene last opened (computed once, then kept). */
  pieceMesh(geometry: string): PieceMeshData {
    let mesh = this.meshes.get(geometry);
    if (mesh === undefined) {
      try {
        mesh = buildPieceMesh(this.source, geometry, this.maxSamples);
      } catch (error: unknown) {
        mesh = { geometry, materials: [], reduction: 1, problem: error instanceof Error ? error.message : String(error) };
      }
      this.meshes.set(geometry, mesh);
    }
    return mesh;
  }

  /**
   * Create's terrain preview: each job's game piece (read from the player's game, never from a patch), made again on its
   * cells, or a Write block's solids, with its rains painted as the patcher paints them, then meshed. Nothing is kept or written: only to see.
   */
  terrainPreview(jobs: readonly PreviewJob[], progress?: (share: number) => void): PreviewPieceMesh[] {
    // How far it is, weighed by the drops of each rain (its area over its interval squared); reading, making the piece
    // again and meshing it count for a quarter of its drops, half before the rains, half after.
    const dropsOf = (job: PreviewJob): number[] =>
      job.rainfalls.map((rain) => ((10 * Math.abs(rain.scale[0])) / rain.interval) * ((10 * Math.abs(rain.scale[2])) / rain.interval));
    const weights = jobs.map((job) => {
      const drops = dropsOf(job);
      const base = Math.max(1, 0.25 * drops.reduce((sum, value) => sum + value, 0));
      return { drops, base };
    });
    const total = weights.reduce((sum, { drops, base }) => sum + base + drops.reduce((all, value) => all + value, 0), 0) || 1;
    let done = 0;
    const tell = (amount: number): void => {
      done += amount;
      progress?.(Math.min(1, done / total));
    };
    return jobs.map((job, jobIndex) => {
      const { drops, base } = weights[jobIndex] ?? { drops: [], base: 1 };
      const start = done;
      try {
        // A Write block: made of its solids, as the patcher makes it; a copy: its game piece made again.
        const remade =
          job.solids !== undefined && job.cellSize !== null
            ? buildSolidPiece(job.solids.map(solidOfPreview), job.cellSize)
            : ((gamePiece) => withPieceMaterials(job.cellSize === null ? gamePiece : resamplePiece(gamePiece, job.cellSize), job.materials))(readGamePieceVoxels(this.game, job.piece));
        tell(base / 2);
        const { piece, report } = paintRainfalls(remade, job.placement, job.rainfalls, undefined, (index) => {
          if (index > 0) {
            tell(drops[index - 1] ?? 0);
          }
        });
        const mesh = buildShapedPieceMesh(job.piece, piece, this.maxSamples);
        tell(base / 2);
        return { ...mesh, placementId: job.placementId, drops: report.drops, hits: report.hits };
      } catch (error: unknown) {
        const problem = error instanceof Error ? error.message : String(error);
        tell(Math.max(0, start + base + drops.reduce((sum, value) => sum + value, 0) - done));
        return { geometry: job.piece, materials: [], reduction: 1, problem, placementId: job.placementId, drops: 0, hits: 0 };
      }
    });
  }

  /** How a material of the game looks (kept: the same from map to map). */
  voxelMaterialLook(material: string): VoxelMaterialLook {
    let look = this.looks.get(material);
    if (look === undefined) {
      look = readVoxelMaterialLook(this.game, material);
      this.looks.set(material, look);
    }
    return look;
  }

  /** A packed texture of the terrain ("_Pnrm", BC7), from level `fromLevel` (kept compressed: the card reads BC7). */
  voxelPackedTexture(texture: string, fromLevel: number): CompressedTexture {
    return readBc7Texture(this.game, texture, fromLevel);
  }

  /** A colour texture of the terrain, decoded at level `level` (0 = full size). */
  colorTexture(texture: string, level: number): DecodedTexture {
    return decodeColorTexture(this.game, texture, level);
  }

  /**
   * The elements of the scene last opened that the game does not read (see `SceneObject.ignoredByGame`), by Id: none
   * when its terrain is built at load. In the game's 168 maps, the fields of one map are either all precomputed (21 maps)
   * or none (147), and no map has shapes without a field. Measured in three precomputed maps: the voxel list's terrain
   * pieces whose "IsCreateActor" is false are in the precomputed terrain (58 of 59, 1,100 of 1,194, 404 of 416); those
   * with true mostly are not (the game creates them apart). Inside the material change areas, the precomputed cells are
   * mostly in the output material already (1,293 against 86 in the rhinodrome, 24,068 against 4,425 in the lake).
   */
  private ignoredObjects(source: GameFileSource, objects: readonly SceneObject[]): Set<string> {
    const scene = this.fieldScene;
    const precomputed =
      scene !== null && this.fieldEntries.length > 0 && this.fieldEntries.every((entry) => source.has(`Voxel/Const/${scene}/${entry.id}/Info.bin`));
    if (!precomputed) {
      return new Set();
    }
    const isIgnored = (object: SceneObject): boolean => {
      if (object.list !== "VoxelObjList") {
        return false;
      }
      const createActor = object.fields["IsCreateActor"];
      const createsActor = typeof createActor === "object" && createActor !== null && "$bool" in createActor && createActor.$bool === true;
      if (object.className === "VoxelFixMapParts") {
        return !createsActor;
      }
      // The material change pieces, even with a geometry of their own: what they paint is already in the precomputed
      // cells (measured above). Drawn as solid pieces, Wild's would cover the map (a sand floor 271 m wide, rock 612 m).
      if (object.materialChange !== null) {
        return true;
      }
      // The shapes and the tools (the wet zones apart: whether the game bakes them is not known).
      return object.pieceGeometry === null && !object.className.includes("WetArea");
    };
    return new Set(objects.filter(isIgnored).map((object) => object.id));
  }

  /** How an element looks (see `ElementShape`), from its list, class, actor and fields. */
  private shapeOf(listName: string, className: string, unitName: string, object: BymlHash): ElementShape {
    // A piece the game shapes itself ("InitShapeType: Primitive") reads no geometry file, even when its setting names one
    // (Wild's rotating fragments name a geometry marked "unused": drawn from it at their Scale, they were 340 m wide).
    const isVoxelActor = listName === "VoxelObjList" || className.startsWith("Voxel");
    const piecePrimitive = isVoxelActor ? this.primitiveOfActor(unitName, object) : null;
    const pieceGeometry = isVoxelActor && piecePrimitive === null ? this.geometryOf(unitName) : null;
    // A "MapModel" is a model of the in-game map (a floor's partition, the edge of the terrain for the map), not of
    // the world: drawn as a marker (Wild's floor 1 partition alone is 1,193 × 1,716 m).
    const modelName =
      pieceGeometry === null && piecePrimitive === null && listName !== "VoxelObjList" && className !== "MapModel" ? this.modelOf(unitName) : null;
    const voxelNpc = modelName !== null && this.readActorLook(unitName).voxelNpc;
    return { pieceGeometry, piecePrimitive, modelName, ...(voxelNpc ? { voxelNpc } : {}) };
  }

  /** A character of the catalogue's "NPCs" category, read from the game (editor/viewer/gameNpcs.ts); null: not in it. */
  gameNpc(unit: string): GameNpc | null {
    return readGameNpc(this.game, unit, (actor) => this.modelOf(actor));
  }

  /** An NPC's lines in every language of the game (its messages "<Id>_<line>" in its map: editor/viewer/npcTexts.ts). */
  npcTexts(stage: string, npcId: string): Partial<Record<GameLanguage, Record<string, string>>> {
    return npcTexts(this.game, stage, npcId);
  }

  /** A banana's or a checkpoint's names in every language of the game (editor/viewer/npcTexts.ts). */
  gameNameTexts(stage: string, id: string, kind: GameNameKind): Partial<Record<GameLanguage, Record<string, string>>> {
    return gameNameTexts(this.game, stage, id, kind);
  }

  /**
   * An NPC's skeleton posed as an animation starts (editor/viewer/npcPose.ts); `waitLists` gives the game's lists of
   * waits, read from its program, or null.
   */
  npcPose(actor: string, waitAnim: number | null, animation: string | null, waitLists: (() => readonly (readonly string[])[]) | null): NpcPoseData {
    return npcPose(this.game, actor, waitAnim, animation, waitLists);
  }

  /** The decor the game puts on one of its materials (core/voxel/materialDecor.ts); the game's placements are read once. */
  materialDecor(material: string): MaterialDecor {
    this.decorPlacements ??= readDecorPlacements(this.game);
    return decorOf(this.decorPlacements, material);
  }

  /**
   * How many bytes a game piece's voxel file weighs once made again on cells of `cellSize` (compressed as installed),
   * before any rain or material change: what a copy's cell size costs (2026-12-04: the rhinodrome's island, 70 KB in
   * 1.2 m cells, 380 KB in 0.5 m). Kept once measured.
   */
  pieceFileSize(piece: string, cellSize: number): number {
    const key = `${piece}/${cellSize}`;
    let size = this.pieceFileSizes.get(key);
    if (size === undefined) {
      const remade = resamplePiece(readGamePieceVoxels(this.game, piece), cellSize);
      size = compressZstd(buildShapedPieceArchives(piece, remade).voxelDataArchive).length;
      this.pieceFileSizes.set(key, size);
    }
    return size;
  }

  /**
   * The decor a level of the game placed ahead inside an area, by model (core/voxel/placedDecor.ts), or null when the
   * game has none for that level and scenario.
   */
  decorUnder(stage: string, scenario: number, area: DecorArea): DecorCount | null {
    const key = `${stage}/${scenario}`;
    if (this.placedDecor?.key !== key) {
      this.placedDecor = { key, decor: placedDecorOf(this.game, stage, scenario) };
    }
    return this.placedDecor.decor === null ? null : decorInArea(this.placedDecor.decor, area);
  }

  /**
   * How captured elements look, found as `openScene` finds them (Create draws its copies with them), and the material
   * presets of the map they were captured in. Fields that cannot be read count as none.
   */
  assetShapes(stage: string, scenario: number, elements: readonly ShapeRequest[]): AssetShapes {
    let materialPresets: VoxelMaterialPresets = {};
    try {
      materialPresets = readVoxelMaterialPresets(this.game, stage, scenario);
    } catch {
      materialPresets = {};
    }
    const shapes = elements.map((element) => {
      let object: BymlHash = { kind: "hash", entries: new Map() };
      try {
        const decoded = decodeTaggedValue(element.fields as TaggedJson, "fields");
        if (isBymlHash(decoded)) {
          object = decoded;
        }
      } catch {
        // Unreadable fields: the actor alone decides.
      }
      return this.shapeOf(element.list, element.className, element.unitName, object);
    });
    let paletteKeys: Record<string, string> = {};
    try {
      paletteKeys = readScenePaletteKeys(this.game, stage, scenario);
    } catch {
      paletteKeys = {};
    }
    return { shapes, materialPresets, paletteKeys };
  }

  /** A game piece's material slots, from its description (for the AI without the window: editor/ai/editorCommands.ts). */
  pieceSlots(geometry: string): string[] {
    return pieceSlotNames(this.game, geometry);
  }

  /** What the game says of a material: its type and how it behaves. */
  voxelMaterialSheet(material: string): VoxelMaterialSheet {
    return readVoxelMaterialSheet(this.game, material);
  }

  /**
   * The materials of the game's palettes that DK eats when he breaks them (read once): the material window and
   * Properties mark them.
   */
  edibleMaterials(): readonly string[] {
    this.edible ??= readEdibleMaterials(this.game, Object.values(this.voxelPalettes()).flatMap((palette) => Object.values(palette).flat()));
    return this.edible;
  }

  /** Every palette of the game, each type's materials in order (read once). */
  voxelPalettes(): VoxelMaterialPresets {
    this.palettes ??= readAllVoxelMaterialPresets(this.game);
    return this.palettes;
  }

  /** The moods a sublayer may borrow: the levels' environment profiles (read once). */
  environmentMoods(): EnvironmentMoods[] {
    this.environmentMoodList ??= readEnvironmentMoods(this.game);
    return this.environmentMoodList;
  }

  /** The values a level's profile starts with, for the settings a mood changes by hand (read each time: small). */
  moodValues(environment: string, profile: string): Record<string, MoodValue> {
    return readMoodValues(this.game, environment, profile);
  }

  /** The palettes a scenario's scene declares: key → the game's preset name (none when it cannot be read). */
  scenePalettes(stage: string, scenario: number): Record<string, string> {
    try {
      return readScenePaletteKeys(this.game, stage, scenario);
    } catch {
      return {};
    }
  }

  /** A game model at one level of detail (computed once per name and level). */
  objectModel(name: string, level: number): ObjectModelData {
    const key = `${name}|${level}`;
    let model = this.objectModels.get(key);
    if (model === undefined) {
      model = buildObjectModel(this.source, name, level);
      this.objectModels.set(key, model);
    }
    return model;
  }

  /**
   * One of the game's voxel people, whole, as it looks in a map (editor/viewer/voxelNpcModel.ts); kept once made. Only
   * DK Island has its own materials for them: the other maps show the same.
   */
  voxelNpcModel(actor: string, stage: string): ObjectModelData {
    const key = `${actor}|${stage.startsWith("IslandLevel") ? "island" : ""}`;
    let model = this.voxelNpcModels.get(key);
    if (model === undefined) {
      model = buildVoxelNpcModel(this.source, actor, stage, (geometry) => this.pieceMesh(geometry));
      this.voxelNpcModels.set(key, model);
    }
    return model;
  }

  /** The model an actor shows (see editor/viewer/objectModels.ts), or null. */
  private modelOf(actor: string): string | null {
    return this.readActorLook(actor).model;
  }

  /** What an actor's pack says of its look: its model, and whether it is one of the voxel people; read once per actor. */
  private readActorLook(actor: string): { readonly model: string | null; readonly voxelNpc: boolean } {
    const known = this.lookOfActor.get(actor);
    if (known !== undefined) {
      return known;
    }
    const packPath = `Pack/Actor/${actor}.pack.zs`;
    let look: { readonly model: string | null; readonly voxelNpc: boolean } = { model: null, voxelNpc: false };
    if (actor !== "" && this.source.has(packPath)) {
      try {
        const files = readSarc(this.source.readFile(packPath)).files;
        look = { model: modelNameInPack(files, actor), voxelNpc: isVoxelNpcPack(files) };
      } catch {
        // An unreadable pack: no model.
      }
    }
    this.lookOfActor.set(actor, look);
    return look;
  }

  /** The primitive shape of a placed piece whose actor has no geometry file (see `primitiveOf`), or null. */
  private primitiveOfActor(actor: string, object: BymlHash): PiecePrimitive | null {
    let parts = this.voxelPartsOfActor.get(actor);
    if (parts === undefined) {
      const packPath = `Pack/Actor/${actor}.pack.zs`;
      parts = this.source.has(packPath) ? voxelPartsInPack(readSarc(this.source.readFile(packPath)).files, actor) : null;
      this.voxelPartsOfActor.set(actor, parts);
    }
    return parts === null ? null : primitiveOf(parts, object);
  }

  /**
   * The voxel geometry an actor shows: the "Geometry" of the VoxelParts setting in its pack, or a geometry of the same
   * name as the actor; null when it has none.
   */
  private geometryOf(actor: string): string | null {
    const known = this.geometryOfActor.get(actor);
    if (known !== undefined) {
      return known;
    }
    let geometry: string | null = null;
    const packPath = `Pack/Actor/${actor}.pack.zs`;
    if (this.source.has(packPath)) {
      geometry = geometryInPack(readSarc(this.source.readFile(packPath)).files, actor);
    }
    if (geometry === null && hasPieceGeometry(this.source, actor)) {
      geometry = actor;
    }
    if (geometry !== null && !hasPieceGeometry(this.source, geometry)) {
      geometry = null;
    }
    this.geometryOfActor.set(actor, geometry);
    return geometry;
  }
}
