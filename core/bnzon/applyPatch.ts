/**
 * The patcher: applies the operations of a .bnzon patch to the player's own game files, and returns the changed files.
 *
 * Each operation works on the scenarios it lists (all of them by default) that hold the list or the object.
 * Operations run in the order of the patch, so an operation sees the result of the ones before it.
 *
 * Versions: the patch says which recomp and game versions it was made for. A difference gives a warning, not a
 * refusal; when the patch then fails, the error message recalls the difference.
 *
 * Safety:
 *   - "setField" checks the value before the change ("expected"). If the game changed (an update) or another patch
 *     already changed this field, the patcher stops with a message instead of writing something wrong.
 *   - An operation that finds no object, or adds an identifier that already exists, stops the patcher.
 *   - Nothing is written to disk here: the caller gets the files and decides what to do with them.
 *
 * Besides the maps, the patcher writes what the game needs for new pieces: their files, new lines in the maps'
 * preload lists (one list per scenario), and a resource size table with room for every changed or new file.
 */

import { tunnelOperations, type ExitStopper } from "./patchTunnels.ts";
import { isDeepStrictEqual } from "node:util";
import { isBymlArray, isBymlHash, type BymlArray, type BymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { computeUuid5, URL_NAMESPACE } from "../identity/uuid5.ts";
import { openStageMap, serializeStageMap, type GameFileSource, type StageMap } from "../maps/stageMapFile.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { BymlTypeCode, type BymlScalar } from "../formats/byml/bymlTypes.ts";
import { compressZstd } from "../formats/zstd.ts";
import { addSceneCameraTicket, copyCameraTickets, fixedCameraChanges, type CopiedObjectCamera } from "../patcher/cameraTickets.ts";
import { makeSceneDialogueFile, makeSceneParameterFile, SCENE_DIALOGUE_BASE, SCENE_PARAMETER_MODEL } from "../patcher/sceneDialogue.ts";
import { DataFileStore, type BymlRoot } from "../patcher/dataFiles.ts";
import { addSaveEntriesLike, hasSaveMember, KEPT_RESET_TYPE, useBananaCollectedCase } from "../patcher/saveData.ts";
import { raiseCapacities } from "../patcher/resourceCapacity.ts";
import { RESOURCE_SIZE_TABLE_PATH, updateResourceSizes, type MemberTemplate } from "../patcher/resourceSizes.ts";
import { BANANA_DIALOGUE_BASE, dialogueGamePath, makeBananaDialogueFile } from "../patcher/bananaDialogue.ts";
import {
  BANANA_PARAMETER_MODEL,
  makeBananaParameterFile,
  parameterFileGamePath,
  readBananaParameterModel,
} from "../patcher/bananaParameterFile.ts";
import { actorPackGamePath, makeNpcActorFiles, type NpcParameterFile } from "../patcher/npcActorPack.ts";
import { readSilhouetteNpc, LEGS_COLUMN_HEIGHT, LEGS_COLUMN_RADIUS, SILHOUETTE_CELL_SIZE, SILHOUETTE_CLASS, silhouetteGeometryFiles } from "../patcher/npcSilhouette.ts";
import { makeVoxelNpcShapeFiles, preloadListsWithoutShape } from "../patcher/voxelNpcShapes.ts";
import { addMsbtMessage, msbtLabels, msbtTextCodes, readMsbt, writeMsbt } from "../formats/msbt.ts";
import { namesGameData, textParts, writtenTextCode } from "../formats/textCodes.ts";
import { readPieceAssets } from "../voxel/pieceAssets.ts";
import { paintRainfalls, readGamePieceVoxels, resamplePiece, withPieceMaterials } from "../voxel/rainfallPaint.ts";
import { buildShapedPiece, type ShapedPiece } from "../voxel/shapes.ts";
import { affineOf, applyAffine, type Placement } from "../voxel/carve.ts";
import { hasGroundInTube } from "../voxel/groundInTube.ts";
import { hasSmallestCells, holdsNothing, safeBallSize, solidsWithMeshes, writesHoldNoCell } from "../voxel/erasedBlock.ts";
import { buildSolidPiece } from "../voxel/solids.ts";
import { buildMeshPiece } from "../voxel/meshPiece.ts";
import { readStl } from "../formats/stl.ts";
import { ConstField } from "../voxel/constWriter.ts";
import { extendMaterialTable, readMaterialTable } from "../voxel/voxelConst.ts";
import { presetOfReference, presetReference, sceneOf, scenePaletteFile } from "../voxel/voxelMaterials.ts";
import { PALETTE_LIMIT } from "../voxel/voxelMaterialTypes.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";
import { readAamp, withAampValues, writeAamp } from "../formats/aamp.ts";
import { environmentKinds, environmentProfileFiles, withEnvironmentProfile } from "../formats/environmentProfiles.ts";
import type { Vector3 } from "../voxel/voxelGrid.ts";
import {
  buildPieceGameFiles,
  inPositiveFrame,
  buildShapedPieceArchives,
  CELL_SIZE_BY_PARTS_TYPE,
  type PieceVoxelArchives,
} from "../voxel/voxelPieceFiles.ts";
import type { InstalledVersions } from "../game/installedVersions.ts";
import { GAME_TEXT_LANGUAGES, isTurnedSource, NO_GLOW_BLOOM, type UseEnvEffectOperation, NODE_REFERENCE_KEY, type GameNameTexts, type NpcLine, THIRD_LINE_SUFFIX } from "./bnzonTypes.ts";
import { OWN_DIALOGUE_ACTOR } from "./bananaGivers.ts";
import type {
  AddBananaOperation,
  CopySwitchOperation,
  FieldChange,
  AddTalkingNpcOperation,
  AddVoxelNpcShapeOperation,
  AddObjectOperation,
  AddPreloadEntriesOperation,
  UseEnvironmentProfileOperation,
  AddVoxelPieceOperation,
  AppendDataEntryOperation,
  BakeVoxelShapesOperation,
  BnzonPatch,
  CopyObjectOperation,
  FieldPath,
  NpcSilhouette,
  RemoveObjectOperation,
  ScenarioSelection,
  SetDataValueOperation,
  SetFieldOperation,
} from "./bnzonTypes.ts";
import { checkCompatibility } from "./compatibility.ts";
import { getAtPath, removeAtPath, setAtPath } from "./fieldPath.ts";
import { encodeTaggedValue } from "./taggedValue.ts";
import { rotatePoint, turnPoint, turnRotation } from "./turnAround.ts";

/** The banana lists of all layers: one member per layer key ("Race.ss__BananamondInfoList.bgyml"). */
const BANANA_LIST_FILE = "BananamondInfoList.alsarc.zs";
/** The languages of the game's texts, and the versions of their archives, newest first. */
const GAME_LANGUAGES = GAME_TEXT_LANGUAGES;
const MESSAGE_ARCHIVE_VERSIONS = ["300", "200", "100"];

function readInt32(value: BymlValue | undefined): number | undefined {
  if (!isBymlScalarValue(value) || value.typeCode !== BymlTypeCode.int32) {
    return undefined;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getInt32(0, true);
}

/** What one copy operation learns while it gives new identifiers to an object and its links. */
interface Renewal {
  readonly linkIdSeeds: ReadonlyMap<string, string>;
  readonly usedLinkSeeds: Set<string>;
  /** Each object that got new identifiers, in the order met (the copy first, then its links, depth first). */
  readonly renewed: { readonly originalId: string; readonly newId: string; readonly original: BymlHash }[];
  /** Linked objects that are earlier copies of this patch, kept as they are. */
  readonly reused: Set<BymlHash>;
  /**
   * The seed each linked object got, by its original Id. An object linked at several places of the copy (the switch
   * that Cranky's banana turns on and that his dialogue reads) is one object: it gets the same identifiers everywhere,
   * as in the game.
   */
  readonly seedsByOriginal: Map<string, string>;
}

function asHash(value: BymlValue): BymlHash {
  if (!isBymlHash(value)) {
    throw new Error("internal error: changing a field did not give an object.");
  }
  return value;
}

function asRoot(value: BymlValue, where: string): BymlRoot {
  if (typeof value === "string" || (value.kind !== "array" && value.kind !== "hash")) {
    throw new Error(`${where} is not an object or a list.`);
  }
  return value;
}

function readFloat32(value: BymlValue | undefined): number | undefined {
  if (!isBymlScalarValue(value) || value.typeCode !== BymlTypeCode.float32) {
    return undefined;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getFloat32(0, true);
}

/** The Translate of an object, when it has one made of three 32-bit floats. */
function translateOf(object: BymlHash): Vector3 | undefined {
  return vectorOf(object, "Translate");
}

/** A vector field ({X, Y, Z} of 32-bit floats) of an object, or undefined. */
function vectorOf(object: BymlHash, key: string): Vector3 | undefined {
  const vector = object.entries.get(key);
  if (!isBymlHash(vector)) {
    return undefined;
  }
  const [x, y, z] = ["X", "Y", "Z"].map((axis) => readFloat32(vector.entries.get(axis)));
  return x === undefined || y === undefined || z === undefined ? undefined : [x, y, z];
}

/** Calls `visit` on an object and on every object in its links, depth first. */
/** The object and its linked objects, where the actor `from` (UnitConfigName, ObjectName, ModelName) becomes `to`. */
function renameActor(object: BymlHash, from: string, to: string): BymlHash {
  const entries = new Map(object.entries);
  for (const key of ["UnitConfigName", "ObjectName", "ModelName"]) {
    if (entries.get(key) === from) {
      entries.set(key, to);
    }
  }
  const links = entries.get("Links");
  if (isBymlHash(links)) {
    const renamed = new Map<string, BymlValue>();
    for (const [name, targets] of links.entries) {
      renamed.set(
        name,
        isBymlArray(targets)
          ? { kind: "array", items: targets.items.map((target) => (isBymlHash(target) ? renameActor(target, from, to) : target)) }
          : targets,
      );
    }
    entries.set("Links", { kind: "hash", entries: renamed });
  }
  return { kind: "hash", entries };
}

function forEachLinkedObject(object: BymlHash, visit: (node: BymlHash) => void): void {
  visit(object);
  const links = object.entries.get("Links");
  if (!isBymlHash(links)) {
    return;
  }
  for (const targets of links.entries.values()) {
    for (const target of isBymlArray(targets) ? targets.items : []) {
      if (isBymlHash(target)) {
        forEachLinkedObject(target, visit);
      }
    }
  }
}

export interface ApplyOptions {
  /**
   * True for a preview in memory of the maps and pieces: the files stay uncompressed, and the data files (texts, save
   * data list, banana list, size table) are not written, since a map preview does not read them. Compressing and
   * checking them takes most of the time of a patch.
   */
  readonly forPreview: boolean;
}

/** How far a patch's voxel pieces are built: the ones done, and how many it has. */
export interface PieceProgress {
  readonly done: number;
  readonly count: number;
}

export interface PatchResult {
  /**
   * The changed game files, by game path, as the game stores them (compressed when their path ends with ".zs"), or
   * all uncompressed when `compressed` is false.
   */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly compressed: boolean;
  /** One line per operation, for the user. */
  readonly report: readonly string[];
  /** Version differences between the patch and the installation, and what was left out of it, for the user. */
  readonly warnings: readonly string[];
}

function objectIdOf(value: BymlValue): string | undefined {
  if (!isBymlHash(value)) {
    return undefined;
  }
  const id = value.entries.get("Id");
  return typeof id === "string" ? id : undefined;
}

function listOf(scenario: BymlHash, listName: string): BymlArray | undefined {
  const list = scenario.entries.get(listName);
  return isBymlArray(list) ? list : undefined;
}

function withList(scenario: BymlHash, listName: string, items: readonly BymlValue[]): BymlHash {
  const entries = new Map(scenario.entries);
  entries.set(listName, { kind: "array", items });
  return { kind: "hash", entries };
}

function assertNever(value: never): never {
  throw new Error(`internal error: unknown operation ${JSON.stringify(value)}`);
}

function isBymlScalarValue(value: BymlValue | undefined): value is BymlScalar {
  return typeof value === "object" && value.kind === "scalar";
}

/**
 * A new object's `GuidUInt64`, or nothing when its model row has none.
 *
 * PROVEN (reading, 2026-12-04): every FixMapParts, BreakMapParts, BlowBreakMapParts and CoverMapParts row has its own
 * GuidUInt64, found in the scenario's baked static collision (Phive/StaticCompoundBody/<map>Scenario0N.bphsc); no two
 * objects share one. A copy that keeps its model's value has no collision of its own (test 30: the player went through
 * every copied piece): it gets one of its own, made from its seed like its Guid.
 */
function freshGuidUInt64(entries: ReadonlyMap<string, BymlValue>, namespace: string, seed: string): BymlScalar | undefined {
  const model = entries.get("GuidUInt64");
  if (!isBymlScalarValue(model) || model.typeCode !== BymlTypeCode.uint64) {
    return undefined;
  }
  const hex = computeUuid5(namespace, `${seed}/guid-uint64`).replaceAll("-", "").slice(0, 16);
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, BigInt(`0x${hex}`), true);
  return { kind: "scalar", typeCode: BymlTypeCode.uint64, bytes };
}

function float32Value(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float32, bytes };
}

function vectorValue(vector: readonly [number, number, number]): BymlHash {
  return {
    kind: "hash",
    entries: new Map<string, BymlValue>([
      ["X", float32Value(vector[0])],
      ["Y", float32Value(vector[1])],
      ["Z", float32Value(vector[2])],
    ]),
  };
}

/** "scenarios 1, 3" for the report. */
function describeScenarios(numbers: readonly number[]): string {
  return `${numbers.length === 1 ? "scenario" : "scenarios"} ${numbers.join(", ")}`;
}

function show(value: BymlValue | undefined): string {
  return value === undefined ? "nothing" : JSON.stringify(encodeTaggedValue(value));
}

/** Every identifier used anywhere in a value: top-level objects and their links. */
function collectIds(value: BymlValue, found: Set<string>): void {
  if (typeof value === "string") {
    return;
  }
  if (value.kind === "hash") {
    const id = value.entries.get("Id");
    if (typeof id === "string") {
      found.add(id);
    }
    for (const item of value.entries.values()) {
      collectIds(item, found);
    }
  } else if (value.kind === "array") {
    for (const item of value.items) {
      collectIds(item, found);
    }
  }
}

/** The message file of the simple NPCs of a map (`StageMsg/<map>/SimpleNpcEvent.msbt`): where their lines are read. */
export const SIMPLE_NPC_MESSAGES = "SimpleNpcEvent";
/** The link of a character that holds the banana it gives (the game's Cranky). */
const GIVEN_BANANA_LINK = "BananamondSub";
/** The settings of a linked object that say how it is linked; the game's banana links all have the same. */
const LINK_SETTINGS = ["LinkType", "LinkLabel"] as const;
/**
 * A map whose game banana giver (its Cranky) shows how a banana link is written, for a map that has none: the
 * rhinodrome, where the banana givers of the mod were tested in the game.
 */
const BANANA_LINK_REFERENCE_MAP = "RaceLevelStage";
/** How many hexadecimal digits of the patch's own mark go in the names of its banana givers' files. */
const NAME_MARK_LENGTH = 8;

/** The geometry of a silhouette of the mod, once made. */
interface SilhouetteGeometry {
  readonly name: string;
  readonly preloadLine: string;
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
  /** For the report. */
  readonly made: string;
}

/** A silhouette of the mod as its character stands: its shape is made already turned (core/patcher/npcSilhouette.ts). */
interface PlacedSilhouette extends NpcSilhouette {
  /** The character's rotation ("Rotate", degrees). */
  readonly rotation: Vector3;
}

/** What an actor of the mod has that the game actor it is made from has not. */
interface ActorChanges {
  readonly withoutSubActors: readonly string[];
  readonly silhouette: PlacedSilhouette | null;
}

/** The files of the banana givers of a patch, made once for all of them (one actor per game character copied). */
interface BananaGiverFiles {
  readonly dialogue: string;
  readonly parameterFile: string;
  readonly actorName: string;
}

/** What the banana givers' files are marked from; a scene's: "scene/<frames>". */
const BANANA_GIVER_MARK = "banana-giver";
/** An NPC's placement setting: its line is said under its own "Look1" camera. */
const OWN_TALK_CAMERA = "IsUseCameraLook1";
const BYML_FALSE: BymlValue = { kind: "scalar", typeCode: BymlTypeCode.boolean, bytes: new Uint8Array(4) };

/** The game actor of a character copied (its `UnitConfigName`). */
function gameActorOf(model: BymlHash): string {
  const gameActor = model.entries.get("UnitConfigName");
  if (typeof gameActor !== "string") {
    throw new Error("the character copied has no actor (UnitConfigName).");
  }
  return gameActor;
}

/** The silhouette of a copy of `model`, with the rotation the copy has: the game character's, or the one `set` gives. */
function placedSilhouette(model: BymlHash, silhouette: NpcSilhouette, set: readonly FieldChange[]): PlacedSilhouette {
  let placed = model;
  for (const { field, value } of set) {
    if (field[0] === "Rotate" || field[0] === "Scale") {
      placed = asHash(setAtPath(placed, field, value));
    }
  }
  if ((vectorOf(placed, "Scale") ?? [1, 1, 1]).some((size) => Math.abs(size - 1) > 1e-4)) {
    throw new Error("a character with a silhouette of the mod keeps its size (Scale 1): make its models larger or smaller instead.");
  }
  // Held by a joint, the shape does not depend on how the character is turned: one actor for every turn.
  const held = silhouette.follow === "joint";
  return { models: silhouette.models, follow: silhouette.follow, materialId: silhouette.materialId, eyes: silhouette.eyes, animations: silhouette.animations, materials: silhouette.materials, eyesAt: silhouette.eyesAt, bodyLook: silhouette.bodyLook, rotation: held ? [0, 0, 0] : (vectorOf(placed, "Rotate") ?? [0, 0, 0]) };
}

export class PatchSession {
  private readonly source: GameFileSource;
  private readonly idNamespace: string;
  private readonly openMaps = new Map<string, StageMap>();
  private readonly changedMaps = new Set<string>();
  private readonly report: string[] = [];
  /** What the mod's author should know: the patch is applied, without something it asked for. */
  private readonly warnings: string[] = [];
  /** New game files (not compressed), and what the size table and the preload lists need for them. */
  private readonly newFiles = new Map<string, Uint8Array>();
  /** The precomputed terrain fields that shapes are baked into, by folder ("Voxel/Const/<scene>/<Id>/"). */
  private readonly bakedFields = new Map<string, ConstField>();
  /** Materials added at the end of a scene's MaterialTable, by scene, in order. */
  private readonly addedMaterials = new Map<string, string[]>();
  private readonly sizeTemplates = new Map<string, string>();
  private readonly packMemberTemplates = new Map<string, MemberTemplate>();
  /** The silhouettes of the mod already made, by their models and material. */
  private readonly silhouettes = new Map<string, SilhouetteGeometry>();
  /** The preload lines of each actor of the mod already made: its pack, those of the actors it carries, its shape. */
  private readonly actorPreloads = new Map<string, readonly string[]>();
  /** Lines to add to the preload list of each map scenario, by "<map>_<scenario number>". */
  private readonly preloadAdditions = new Map<string, string[]>();
  /** The banana givers of the patch (their idSeeds), and those that got a banana ("addBanana" with "givenBy"). */
  private readonly bananaGivers = new Set<string>();
  private readonly givenBananaGivers = new Set<string>();
  /** The author's files of the package, by their path below "assets/". */
  private readonly assets: ReadonlyMap<string, Uint8Array>;
  private readonly dataFiles: DataFileStore;
  /** The copies made from other maps, by "<source map>\n<original Id>": later copies link to them. */
  private readonly copiedNodes = new Map<string, BymlHash>();
  /** Saved switches that use a banana's "in the collection" case, resolved when every operation has run. */
  private readonly switchesOnBananas: { readonly modelGuid: string; readonly switchGuid: string; readonly bananaSeed: string }[] = [];
  /** Every object this patch created (copies, their linked objects, switches), by new identifier, for "$node". */
  private readonly createdNodes = new Map<string, BymlHash>();
  /** The one map this patch may change (set when the patch starts). */
  private patchMap = "";
  /** A preview in memory: no compression, no data files (see ApplyOptions). */
  private readonly forPreview: boolean;
  /** The stopper its open exit needs while no piece has ground there, or null; the game's pieces it copied, read last. */
  private exitStopper: ExitStopper | null = null;
  private readonly copiedGround: { readonly piece: string; readonly placement: Placement }[] = [];

  constructor(
    source: GameFileSource,
    idNamespaceText: string,
    assets: ReadonlyMap<string, Uint8Array> = new Map(),
    forPreview = false,
  ) {
    this.forPreview = forPreview;
    this.source = source;
    this.idNamespace = computeUuid5(URL_NAMESPACE, idNamespaceText);
    this.assets = assets;
    this.dataFiles = new DataFileStore(source);
  }

  /**
   * Applies the patch. `compress` false gives every file uncompressed, data files and size table included (for the
   * next patch of a chain to read, core/bnzon/applyPatches.ts); by default they are compressed, unless for a preview.
   */
  applyPatch(patch: BnzonPatch, installed: InstalledVersions | null, compress = !this.forPreview, tunnelsPlugged = true): PatchResult {
    const steps = this.applyPatchSteps(patch, installed, compress, tunnelsPlugged);
    for (;;) {
      const next = steps.next();
      if (next.done === true) {
        return next.value;
      }
    }
  }

  /**
   * The same work, step by step: it yields before each voxel piece it builds, the long part of an install (a piece can
   * take seconds), so that Kongrade Patcher's bar moves piece by piece. `stopper`: what closes
   * its open exit when nothing it places puts ground there.
   */
  *applyPatchSteps(
    patch: BnzonPatch,
    installed: InstalledVersions | null,
    compress = !this.forPreview,
    tunnelsPlugged = true,
    stopper: ExitStopper | null = null,
  ): Generator<PieceProgress, PatchResult> {
    this.exitStopper = stopper;
    if (patch.kind === "sublayer") {
      // Placed first under the floor above (core/bnzon/placeSublayer.ts, done by applyBnzonPatches): it then changes that floor's map.
      throw new Error(`"${patch.name}" is a sublayer mod: it is applied once placed under the floor above (in a list of mods, after the modatory mod).`);
    }
    // The tunnels it declares, made here (core/bnzon/patchTunnels.ts): plugged unless a mod follows in the list.
    const operations = [...patch.operations, ...tunnelOperations(patch, tunnelsPlugged)];
    this.patchMap = patch.map;
    const compatibility = checkCompatibility(patch, installed);
    const pieces = operations.filter((operation) => operation.operation === "addVoxelPiece").length;
    let piece = 0;
    for (const [index, operation] of operations.entries()) {
      if (operation.operation === "addVoxelPiece") {
        yield { done: piece, count: pieces };
        piece += 1;
      }
      const where = index < patch.operations.length ? `operation ${index + 1} (${operation.operation})` : `the declared tunnel (${operation.operation})`;
      try {
        switch (operation.operation) {
          case "setField":
            this.setField(operation);
            break;
          case "addObject":
            this.addObject(operation);
            break;
          case "copyObject":
            this.copyObject(operation);
            break;
          case "removeObject":
            this.removeObject(operation);
            break;
          case "addVoxelPiece":
            this.addVoxelPiece(operation);
            break;
          case "setDataValue":
            this.setDataValue(operation);
            break;
          case "appendDataEntry":
            this.appendDataEntry(operation);
            break;
          case "addPreloadEntries":
            this.addPreloadEntries(operation);
            break;
          case "addBanana":
            this.addBanana(operation);
            break;
          case "addTalkingNpc":
            this.addTalkingNpc(operation);
            break;
          case "copySwitch":
            this.copySwitch(operation);
            break;
          case "bakeVoxelShapes":
            this.bakeVoxelShapes(operation);
            break;
          case "useEnvironmentProfile":
            this.useEnvironmentProfile(operation);
            break;
          case "useEnvEffect":
            this.useEnvEffect(operation);
            break;
          case "addVoxelNpcShape":
            this.addVoxelNpcShape(operation);
            break;
          case "addReturnCannon":
            // Made by the placing of its sublayer (core/bnzon/placeSublayer.ts), which knows the floor above.
            throw new Error("a return cannon is made when its sublayer is placed under the floor above.");
          default:
            // ⚠️ Never reached: TypeScript stops here if an operation kind has no case above.
            return assertNever(operation);
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`${where}: ${message}${compatibility.failureHint}`);
      }
    }
    this.closeEmptyExit();
    const withoutBanana = [...this.bananaGivers].find((seed) => !this.givenBananaGivers.has(seed));
    if (withoutBanana !== undefined) {
      throw new Error(`the character "${withoutBanana}" gives a banana, but no banana of the patch is given by it ("addBanana" with "givenBy").`);
    }
    return { files: this.assembleFiles(compress), compressed: compress, report: [...this.report], warnings: [...compatibility.warnings, ...this.warnings] };
  }

  /** All changed and new files (compressed as the game stores them when `compress`), with the updated size table. */
  private assembleFiles(compress: boolean): Map<string, Uint8Array> {
    for (const { modelGuid, switchGuid, bananaSeed } of this.switchesOnBananas) {
      const bananaGuid = computeUuid5(this.idNamespace, `${bananaSeed}/guid`);
      this.report.push(useBananaCollectedCase(this.dataFiles, this.source, modelGuid, switchGuid, bananaGuid));
    }
    const uncompressed = new Map<string, Uint8Array>();
    for (const stageName of this.changedMaps) {
      const stageMap = this.map(stageName);
      uncompressed.set(stageMap.gamePath, serializeStageMap(stageMap));
    }
    /** For each map, the most lines added to one of its preload lists. */
    const addedLines = new Map<string, number>();
    for (const [listName, additions] of this.preloadAdditions) {
      const gamePath = `SystemData/PreLoadList/${listName}.byml.zs`;
      const list = this.extendPreloadList(gamePath, additions);
      uncompressed.set(gamePath, list.data);
      const mapName = listName.replace(/_\d+$/, "");
      addedLines.set(mapName, Math.max(addedLines.get(mapName) ?? 0, list.added));
    }
    for (const [gamePath, data] of this.newFiles) {
      uncompressed.set(gamePath, data);
    }
    for (const field of this.bakedFields.values()) {
      for (const [gamePath, data] of field.files()) {
        uncompressed.set(gamePath, data);
      }
    }
    for (const [scene, added] of this.addedMaterials) {
      const gamePath = `Voxel/Const/${scene}/MaterialTable.bin`;
      uncompressed.set(gamePath, extendMaterialTable(this.source.readFile(gamePath), added));
    }
    if (this.forPreview) {
      return uncompressed;
    }
    for (const [gamePath, data] of this.dataFiles.serializeChanged()) {
      uncompressed.set(gamePath, data);
    }
    // Over the table as this mod leaves it, should one of its data operations change it too.
    const capacities = raiseCapacities(
      { has: (path) => this.source.has(path), readFile: (path) => uncompressed.get(path) ?? this.source.readFile(path) },
      addedLines,
    );
    if (capacities !== null) {
      uncompressed.set(capacities.gamePath, capacities.data);
      this.report.push(...capacities.report);
    }
    if (uncompressed.size > 0 && this.source.has(RESOURCE_SIZE_TABLE_PATH)) {
      const sizes = updateResourceSizes(this.source, {
        files: uncompressed,
        sizeTemplates: this.sizeTemplates,
        packMemberTemplates: this.packMemberTemplates,
      });
      uncompressed.set(RESOURCE_SIZE_TABLE_PATH, sizes.table);
      this.report.push(...sizes.report.map((line) => `size table: ${line}`));
    }
    if (!compress) {
      return uncompressed;
    }
    const files = new Map<string, Uint8Array>();
    for (const [gamePath, data] of uncompressed) {
      files.set(gamePath, gamePath.endsWith(".zs") ? compressZstd(data) : data);
    }
    return files;
  }

  /** The preload list with new lines at its end (lines it already has are not added twice), and how many were added. */
  private extendPreloadList(gamePath: string, additions: readonly string[]): { readonly data: Uint8Array; readonly added: number } {
    if (!this.source.has(gamePath)) {
      throw new Error(`the game has no preload list "${gamePath}", which a new piece needs.`);
    }
    const original = this.source.readFile(gamePath);
    const document = readByml(original);
    const root = document.root;
    if (root === null || root.kind !== "array" || !root.items.every((item) => typeof item === "string")) {
      throw new Error(`the preload list "${gamePath}" is not a list of paths.`);
    }
    const options = { endianness: document.endianness, version: document.version };
    if (Buffer.compare(writeByml(root, options), original) !== 0) {
      throw new Error(`the preload list "${gamePath}" cannot be rewritten without changes; it is not patched.`);
    }
    // Each line once: two operations may need the same file (two banana givers share their dialogue).
    const lines = [...root.items];
    for (const line of additions) {
      if (!lines.includes(line)) {
        lines.push(line);
      }
    }
    return { data: writeByml({ kind: "array", items: lines }, options), added: lines.length - root.items.length };
  }

  private addVoxelPiece(operation: AddVoxelPieceOperation): void {
    const cellSize = Object.hasOwn(CELL_SIZE_BY_PARTS_TYPE, operation.partsType) ? CELL_SIZE_BY_PARTS_TYPE[operation.partsType] : undefined;
    if (cellSize === undefined) {
      throw new Error(
        `the piece type "${operation.partsType}" is unknown. Known types: ${Object.keys(CELL_SIZE_BY_PARTS_TYPE).join(", ")}.`,
      );
    }
    for (const gamePath of [`Voxel/Geometry/${operation.name}.alsarc.zs`, `ObjectData/Voxel/${operation.name}.alsarc.zs`]) {
      if (this.source.has(gamePath) || this.newFiles.has(gamePath)) {
        throw new Error(`a piece named "${operation.name}" already exists ("${gamePath}"); choose another name.`);
      }
    }
    const template =
      operation.objectModel === null
        ? this.findTerrainTemplate(operation.map, operation.baseActor)
        : this.findVoxelObjectModel(operation.objectModel.map, operation.objectModel.objectId);
    const baseActor = template.entries.get("UnitConfigName");
    if (typeof baseActor !== "string") {
      throw new Error("internal error: the model of the piece has no UnitConfigName.");
    }
    let archives: PieceVoxelArchives;
    let made: string;
    // Where the piece stands: moved when a built piece is moved into the positive part of its frame (`placedPiece`).
    let position: Vector3 = operation.position;
    const placedPiece = (built: ShapedPiece, rotation: Vector3, scale: Vector3): ShapedPiece => {
      const toWorld = affineOf({ position: [0, 0, 0], rotation, scale });
      const fitted = inPositiveFrame(built, position, (point) => applyAffine(toWorld, point));
      position = fitted.position;
      this.lookForGround(fitted.piece, { position, rotation, scale });
      return fitted.piece;
    };
    if (operation.source.kind === "shapes") {
      const piece = placedPiece(buildShapedPiece(operation.source.shapes, cellSize), [0, operation.rotationY, 0], [1, 1, 1]);
      archives = buildShapedPieceArchives(operation.name, piece);
      const [sizeX, sizeY, sizeZ] = piece.grid.size;
      made = `${operation.source.shapes.length} shape(s), grid ${sizeX}×${sizeY}×${sizeZ}, ${[...piece.cellsByMaterial.keys()].join(", ")}`;
    } else if (operation.source.kind === "derived") {
      const { piece: gamePiece, rotation, scale, cellSize: derivedCell, materials, rainfalls } = operation.source;
      const gameVoxels = readGamePieceVoxels(this.source, gamePiece);
      const derived = paintRainfalls(
        withPieceMaterials(derivedCell === null ? gameVoxels : resamplePiece(gameVoxels, derivedCell), materials),
        { position: operation.position, rotation, scale },
        rainfalls,
      );
      archives = buildShapedPieceArchives(operation.name, derived.piece);
      this.lookForGround(derived.piece, { position, rotation, scale });
      made =
        `derived from ${gamePiece}${derivedCell === null ? "" : ` on cells of ${derivedCell} m`}` +
        `${Object.keys(materials).length === 0 ? "" : ` (materials ${Object.entries(materials).map(([from, into]) => `${from} → ${into}`).join(", ")})`}, ` +
        `${rainfalls.length} rain(s) painted (${derived.report.hits} of ` +
        `${derived.report.drops} drops on it), ${[...derived.piece.cellsByMaterial.keys()].join(", ")}`;
    } else if (operation.source.kind === "solids") {
      const { solids: given, rotation, scale, cellSize: solidCell, rainfalls } = operation.source;
      // A model solid's triangles: its elements' STL files of the package.
      const solids = solidsWithMeshes(given, this.assets, operation.name);
      const built = buildSolidPiece(solids, solidCell);
      // Wholly inside an Erase block, or too small for its cells: nothing is left of it. The game crashes while loading
      // the map when such an empty piece is one that breaks (it asks for the piece's material: Banana Beach,
      // 2026-12-19), so it is left out, and the reason said (too small first: the cuts change nothing then).
      if (holdsNothing(built)) {
        const why = writesHoldNoCell(solids, solidCell)
          ? `it is too small for its cells of ${solidCell} m, so it holds none of them. Make it bigger (a ball ${safeBallSize(solidCell)} m across always holds a cell)` +
            (hasSmallestCells(solidCell) ? `; cells of ${solidCell} m are the smallest.` : ", or give it smaller cells.")
          : "the blocks that erase take all of it away.";
        this.warnings.push(`${operation.map}: voxel piece ${operation.name} (${operation.comment ?? operation.idSeed}) is left out: ${why}`);
        return;
      }
      const painted = paintRainfalls(built, { position: operation.position, rotation, scale }, rainfalls);
      archives = buildShapedPieceArchives(operation.name, placedPiece(painted.piece, rotation, scale));
      const [sizeX, sizeY, sizeZ] = painted.piece.grid.size;
      const writes = solids.filter((solid) => solid.effect === "write").length;
      made =
        `made from ${writes} Write and ${solids.length - writes} Erase/Dig solid(s) on cells of ${solidCell} m, ` +
        `grid ${sizeX}×${sizeY}×${sizeZ}, ${rainfalls.length} rain(s) painted (${painted.report.hits} of ` +
        `${painted.report.drops} drops on it), ${[...painted.piece.cellsByMaterial.keys()].join(", ")}`;
    } else if (operation.source.kind === "model") {
      const { elements, rotation, scale, cellSize: modelCell, rainfalls } = operation.source;
      const meshes = elements.map(({ file, material }) => {
        const bytes = this.assets.get(file);
        if (bytes === undefined) {
          throw new Error(`the package has no asset "${file}" for piece "${operation.name}".`);
        }
        return { triangles: readStl(bytes), material };
      });
      const painted = paintRainfalls(buildMeshPiece(meshes, modelCell), { position: operation.position, rotation, scale }, rainfalls);
      archives = buildShapedPieceArchives(operation.name, placedPiece(painted.piece, rotation, scale));
      const [sizeX, sizeY, sizeZ] = painted.piece.grid.size;
      made =
        `made from ${elements.length} model(s) on cells of ${modelCell} m, grid ${sizeX}×${sizeY}×${sizeZ}, ` +
        `${rainfalls.length} rain(s) painted (${painted.report.hits} of ${painted.report.drops} drops on it), ` +
        `${[...painted.piece.cellsByMaterial.keys()].join(", ")}`;
    } else {
      const geometry = this.assets.get(operation.source.geometry);
      const voxelData = this.assets.get(operation.source.voxelData);
      if (geometry === undefined || voxelData === undefined) {
        throw new Error(
          `the package has no asset "${geometry === undefined ? operation.source.geometry : operation.source.voxelData}" ` +
            `for piece "${operation.name}".`,
        );
      }
      archives = readPieceAssets(operation.name, geometry, voxelData);
      // Its cells are not read: taken as ground, its exit left as it always was.
      this.exitStopper = null;
      made = "from the package's files";
    }
    const derivedFrom = operation.source.kind === "derived" ? operation.source.piece : null;
    const files = buildPieceGameFiles(
      this.source,
      operation.name,
      archives,
      operation.partsType,
      derivedFrom ?? baseActor,
      derivedFrom,
      operation.removeActorDecor === true,
    );
    for (const [gamePath, data] of files.files) {
      this.newFiles.set(gamePath, data);
    }
    for (const [gamePath, templatePath] of files.sizeTemplates) {
      this.sizeTemplates.set(gamePath, templatePath);
    }
    for (const [member, memberTemplate] of files.packMemberTemplates) {
      this.packMemberTemplates.set(member, memberTemplate);
    }
    let entry = this.makePieceEntry(template, { ...operation, position }, files.actorName);
    if (operation.objectModel !== null && operation.objectModel.keepLinks.length > 0) {
      entry = this.keepModelLinks(entry, template, operation, baseActor, files.actorName);
    }
    if (operation.palette !== undefined) {
      entry = asHash(setAtPath(entry, ["MaterialPresetKeyName"], this.usePalette(operation.map, operation.scenarios, operation.palette)));
    }
    const linkedIds = new Set<string>();
    for (const { field, value } of operation.set) {
      const resolved = this.resolveNodes(value);
      collectIds(resolved, linkedIds);
      entry = asHash(setAtPath(entry, field, resolved));
    }
    linkedIds.delete(objectIdOf(entry) ?? "");
    const listName = operation.objectModel === null ? "VoxelObjList" : "ObjectList";
    const added = this.appendObject(operation.map, operation.scenarios, listName, entry, linkedIds);
    // Other objects of the patch can link to the piece (for example a watcher of broken pieces) with { "$node": idSeed }.
    const pieceId = objectIdOf(entry);
    if (pieceId !== undefined) {
      this.createdNodes.set(pieceId, entry);
    }
    for (const scenarioNumber of added) {
      const key = `${operation.map}_${scenarioNumber}`;
      this.preloadAdditions.set(key, [...(this.preloadAdditions.get(key) ?? []), ...files.preloadPaths]);
    }
    this.report.push(`${operation.map}: voxel piece ${operation.name} added (${describeScenarios(added)}; ${made}).`);
  }

  /** The open exit needs no stopper once a piece has ground in its ring. */
  private lookForGround(piece: ShapedPiece, placement: Placement): void {
    if (this.exitStopper !== null && hasGroundInTube(piece, placement, this.exitStopper.tube)) {
      this.exitStopper = null;
    }
  }

  /** Closes the open exit when nothing the patch placed puts ground in its ring: the game's pieces it copied are read now. */
  private closeEmptyExit(): void {
    for (const { piece, placement } of this.copiedGround) {
      if (this.exitStopper === null) {
        return;
      }
      this.lookForGround(readGamePieceVoxels(this.source, piece), placement);
    }
    if (this.exitStopper !== null) {
      this.addVoxelPiece(this.exitStopper.piece);
    }
  }

  /**
   * Gives the piece the links `keepLinks` of its model, with new identifiers ("<idSeed>/<link><position>", as a copy);
   * a linked point of the model's own actor (the next point of a moving piece) gets the piece's actor.
   */
  private keepModelLinks(
    entry: BymlHash,
    model: BymlHash,
    operation: AddVoxelPieceOperation,
    modelActor: string,
    actorName: string,
  ): BymlHash {
    const objectModel = operation.objectModel;
    const modelLinks = model.entries.get("Links");
    if (objectModel === null || !isBymlHash(modelLinks)) {
      throw new Error("internal error: keepLinks without a model that has links.");
    }
    const kept = new Map<string, BymlValue>();
    for (const name of objectModel.keepLinks) {
      const targets = modelLinks.entries.get(name);
      if (targets === undefined) {
        throw new Error(`the model "${objectModel.objectId}" has no link "${name}" to keep.`);
      }
      kept.set(name, targets);
    }
    const renewal: Renewal = { linkIdSeeds: new Map(), usedLinkSeeds: new Set(), renewed: [], reused: new Set(), seedsByOriginal: new Map() };
    const asCopy: CopyObjectOperation = {
      operation: "copyObject",
      fromMap: objectModel.map,
      fromScenario: null,
      fromList: "ObjectList",
      objectId: objectModel.objectId,
      toMap: operation.map,
      scenarios: operation.scenarios,
      toList: "ObjectList",
      idSeed: operation.idSeed,
      remove: [],
      linkIdSeeds: new Map(),
      moveTo: null,
      set: [],
    };
    const holder: BymlHash = { kind: "hash", entries: new Map([["Links", { kind: "hash", entries: kept }]]) };
    const renamed = renameActor(this.renewIdentifiers(holder, operation.idSeed, asCopy, [], renewal), modelActor, actorName);
    const links = renamed.entries.get("Links");
    if (links === undefined) {
      throw new Error("internal error: the kept links were lost.");
    }
    return { kind: "hash", entries: new Map([...entry.entries, ["Links", links]]) };
  }

  /** An object of a map's ObjectList whose class is a voxel one ("Voxel…"): the model of a piece of the ObjectList. */
  private findVoxelObjectModel(stageName: string, objectId: string): BymlHash {
    const model = this.findObject(stageName, null, "ObjectList", objectId);
    const className = model.entries.get("ParameterClassName");
    if (typeof className !== "string" || !className.startsWith("Voxel")) {
      throw new Error(
        `the object "${objectId}" of map "${stageName}" is not made of voxels (its class is ` +
          `"${typeof className === "string" ? className : "?"}"); it cannot be the model of a piece.`,
      );
    }
    return model;
  }

  /** A terrain piece of the map that has its own actor: its entry is the model of ours. */
  private findTerrainTemplate(stageName: string, baseActor: string | null): BymlHash {
    for (const scenario of this.map(stageName).scenarios) {
      for (const item of listOf(scenario, "VoxelObjList")?.items ?? []) {
        if (!isBymlHash(item) || item.entries.get("ParameterClassName") !== "VoxelFixMapParts") {
          continue;
        }
        const createsActor = item.entries.get("IsCreateActor");
        const hasActor = isBymlScalarValue(createsActor) && createsActor.bytes.some((byte) => byte !== 0);
        if (hasActor && (baseActor === null || item.entries.get("UnitConfigName") === baseActor)) {
          return item;
        }
      }
    }
    throw new Error(
      `map "${stageName}" has no terrain piece with an actor${baseActor === null ? "" : ` named "${baseActor}"`} to copy.`,
    );
  }

  private makePieceEntry(template: BymlHash, operation: AddVoxelPieceOperation, actorName: string): BymlHash {
    const entries = new Map(template.entries);
    const guid = computeUuid5(this.idNamespace, `${operation.idSeed}/guid`);
    entries.set("Id", computeUuid5(this.idNamespace, `${operation.idSeed}/id`));
    entries.set("Guid", guid);
    entries.set("PreviousIds", { kind: "array", items: [guid] });
    const guidUInt64 = freshGuidUInt64(entries, this.idNamespace, operation.idSeed);
    if (guidUInt64 !== undefined) {
      entries.set("GuidUInt64", guidUInt64);
    }
    entries.set("Links", { kind: "hash", entries: new Map() });
    entries.set("comment", operation.comment ?? `MOD: voxel piece ${operation.name}`);
    for (const key of ["UnitConfigName", "ObjectName", "ModelName"]) {
      entries.set(key, actorName);
    }
    if (typeof entries.get("PlacementFileName") === "string") {
      entries.set("PlacementFileName", operation.map);
    }
    const displayName = `MOD：${operation.name}`;
    entries.set("DisplayName", displayName);
    const unitConfig = entries.get("UnitConfig");
    if (isBymlHash(unitConfig)) {
      entries.set("UnitConfig", { kind: "hash", entries: new Map([...unitConfig.entries, ["DisplayName", displayName]]) });
    }
    entries.set("Translate", vectorValue(operation.position));
    const turned = isTurnedSource(operation.source) ? operation.source : null;
    entries.set("Rotate", vectorValue(turned?.rotation ?? [0, operation.rotationY, 0]));
    entries.set("Scale", vectorValue(turned?.scale ?? [1, 1, 1]));
    return { kind: "hash", entries };
  }

  /**
   * Bakes the shapes into each precomputed field of the selected scenarios' scenes (core/voxel/constWriter.ts); a field
   * shared by several scenarios is baked once.
   */
  private bakeVoxelShapes(operation: BakeVoxelShapesOperation): void {
    if (operation.map !== this.patchMap) {
      throw new Error(`this patch only changes the map "${this.patchMap}"; it cannot change "${operation.map}".`);
    }
    const stageMap = this.map(operation.map);
    const lines: string[] = [];
    const seen = new Set<string>();
    for (const position of [...this.selectedPositions(operation.map, operation.scenarios)].sort((a, b) => a - b)) {
      const scene = sceneOf(this.source, operation.map, position + 1);
      if (scene === null) {
        throw new Error(`scenario ${position + 1} of "${operation.map}" names no scene: it has no precomputed terrain.`);
      }
      const table = readMaterialTable(this.source, scene);
      const shapes = operation.shapes.map((shape) => {
        const material = table.indexOf(shape.material);
        if (material < 0) {
          throw new Error(`the terrain of scene "${scene}" has no material "${shape.material}". It has: ${table.join(", ")}.`);
        }
        return { shape, material };
      });
      const fields = stageMap.scenarios[position]?.entries.get("VoxelField");
      for (const item of isBymlArray(fields) ? fields.items : []) {
        const id = isBymlHash(item) ? item.entries.get("Id") : undefined;
        if (!isBymlHash(item) || typeof id !== "string") {
          continue;
        }
        const folder = `Voxel/Const/${scene}/${id}/`;
        if (seen.has(folder)) {
          continue;
        }
        seen.add(folder);
        const center = vectorOf(item, "Translate");
        const size = vectorOf(item, "Scale");
        const rotation = vectorOf(item, "Rotate") ?? [0, 0, 0];
        if (center === undefined || size === undefined) {
          throw new Error(`the field ${id} of scenario ${position + 1} has no Translate or Scale.`);
        }
        if (rotation.some((angle) => angle !== 0)) {
          throw new Error(`the field ${id} of scenario ${position + 1} is turned; only fields that are not can be baked.`);
        }
        let field = this.bakedFields.get(folder);
        if (field === undefined) {
          field = new ConstField(this.source, folder);
          this.bakedFields.set(folder, field);
        }
        const corner: Vector3 = [center[0] - size[0] / 2, center[1] - size[1] / 2, center[2] - size[2] / 2];
        const changed = field.bake(shapes, corner);
        if (changed > 0) {
          lines.push(`${changed} cells of field ${id} (scene ${scene})`);
        }
      }
    }
    if (lines.length === 0) {
      throw new Error("no precomputed field of the selected scenarios holds the shapes: nothing was baked.");
    }
    this.report.push(`${operation.map}: shapes baked into the precomputed terrain: ${lines.join("; ")}.`);
  }

  private map(stageName: string): StageMap {
    let stageMap = this.openMaps.get(stageName);
    if (stageMap === undefined) {
      stageMap = openStageMap(this.source, stageName);
      this.openMaps.set(stageName, stageMap);
    }
    return stageMap;
  }

  private replaceScenarios(stageName: string, scenarios: BymlHash[]): void {
    if (stageName !== this.patchMap) {
      throw new Error(`this patch only changes the map "${this.patchMap}"; it cannot change "${stageName}".`);
    }
    this.openMaps.set(stageName, { ...this.map(stageName), scenarios });
    this.changedMaps.add(stageName);
  }

  /** The 0-based positions of the selected scenarios; a scenario number that the map does not have is an error. */
  private selectedPositions(stageName: string, selection: ScenarioSelection): Set<number> {
    const count = this.map(stageName).scenarios.length;
    if (selection === "all") {
      return new Set(Array.from({ length: count }, (_, position) => position));
    }
    const missing = selection.find((number) => number > count);
    if (missing !== undefined) {
      throw new Error(`map "${stageName}" has ${count} scenario(s); scenario ${missing} does not exist.`);
    }
    return new Set(selection.map((number) => number - 1));
  }

  /**
   * Calls `change` on each object with this identifier, in each selected scenario; returns the numbers of the
   * scenarios where it found the object.
   */
  private changeObjects(
    stageName: string,
    selection: ScenarioSelection,
    listName: string,
    objectId: string,
    change: (object: BymlHash) => BymlHash | null,
  ): number[] {
    const selected = this.selectedPositions(stageName, selection);
    const changedScenarios: number[] = [];
    const scenarios = this.map(stageName).scenarios.map((scenario, position) => {
      const list = listOf(scenario, listName);
      if (list === undefined || !selected.has(position)) {
        return scenario;
      }
      const items: BymlValue[] = [];
      for (const item of list.items) {
        if (objectIdOf(item) === objectId && isBymlHash(item)) {
          if (!changedScenarios.includes(position + 1)) {
            changedScenarios.push(position + 1);
          }
          const changed = change(item);
          if (changed !== null) {
            items.push(changed);
          }
        } else {
          items.push(item);
        }
      }
      return withList(scenario, listName, items);
    });
    if (changedScenarios.length === 0) {
      const where = selection === "all" ? "" : ` in ${describeScenarios(selection)}`;
      throw new Error(`map "${stageName}" has no object with Id "${objectId}" in its list "${listName}"${where}.`);
    }
    this.replaceScenarios(stageName, scenarios);
    return changedScenarios;
  }

  private setField(operation: SetFieldOperation): void {
    const fieldText = operation.field.join(".");
    const changed = this.changeObjects(operation.map, operation.scenarios, operation.list, operation.objectId, (object) => {
      const current = getAtPath(object, operation.field);
      if (!isDeepStrictEqual(current, operation.expected)) {
        throw new Error(
          `the field "${fieldText}" of object "${operation.objectId}" is ${show(current)}, but the patch expected ` +
            `${show(operation.expected)}. The game or another patch changed it: this patch is not applied.`,
        );
      }
      const updated = setAtPath(object, operation.field, operation.value);
      if (!isBymlHash(updated)) {
        throw new Error("internal error: changing a field did not give an object.");
      }
      return updated;
    });
    this.report.push(`${operation.map}: ${fieldText} of ${operation.objectId} changed (${describeScenarios(changed)}).`);
  }

  private removeObject(operation: RemoveObjectOperation): void {
    const removed = this.changeObjects(operation.map, operation.scenarios, operation.list, operation.objectId, () => null);
    this.report.push(`${operation.map}: ${operation.objectId} removed (${describeScenarios(removed)}).`);
  }

  /**
   * Adds an object to each selected scenario that has the list, after checking that its identifiers are new; returns
   * the numbers of these scenarios. `linkedIds` are identifiers of objects that the new one only links to (earlier
   * copies of this patch): they already exist, on purpose.
   */
  private appendObject(
    stageName: string,
    selection: ScenarioSelection,
    listName: string,
    object: BymlHash,
    linkedIds: ReadonlySet<string> = new Set(),
  ): number[] {
    const newIds = new Set<string>();
    collectIds(object, newIds);
    for (const id of linkedIds) {
      newIds.delete(id);
    }
    const selected = this.selectedPositions(stageName, selection);
    const addedScenarios: number[] = [];
    const scenarios = this.map(stageName).scenarios.map((scenario, position) => {
      const list = listOf(scenario, listName);
      if (list === undefined || !selected.has(position)) {
        return scenario;
      }
      const existing = new Set<string>();
      collectIds(scenario, existing);
      const clash = [...newIds].find((id) => existing.has(id));
      if (clash !== undefined) {
        throw new Error(`the identifier "${clash}" already exists in map "${stageName}".`);
      }
      addedScenarios.push(position + 1);
      return withList(scenario, listName, [...list.items, object]);
    });
    if (addedScenarios.length === 0) {
      throw new Error(`map "${stageName}" has no list "${listName}" in the selected scenarios.`);
    }
    this.replaceScenarios(stageName, scenarios);
    return addedScenarios;
  }

  private addObject(operation: AddObjectOperation): void {
    const added = this.appendObject(operation.map, operation.scenarios, operation.list, operation.object);
    this.report.push(
      `${operation.map}: object ${objectIdOf(operation.object) ?? "(no Id)"} added (${describeScenarios(added)}).`,
    );
  }

  private copyObject(operation: CopyObjectOperation): void {
    const original = this.findObject(operation.fromMap, operation.fromScenario, operation.fromList, operation.objectId);
    let copy = original;
    for (const field of operation.remove) {
      copy = asHash(removeAtPath(copy, field));
    }
    if (operation.palette !== undefined) {
      copy = asHash(setAtPath(copy, ["MaterialPresetKeyName"], this.usePalette(operation.toMap, operation.scenarios, operation.palette)));
    }
    const renewal: Renewal = { linkIdSeeds: operation.linkIdSeeds, usedLinkSeeds: new Set(), renewed: [], reused: new Set(), seedsByOriginal: new Map() };
    copy = this.renewIdentifiers(copy, operation.idSeed, operation, [], renewal);
    const unusedSeed = [...operation.linkIdSeeds.keys()].find((path) => !renewal.usedLinkSeeds.has(path));
    if (unusedSeed !== undefined) {
      throw new Error(`linkIdSeeds names "${unusedSeed}", but the copied object has no new linked object there.`);
    }
    if (operation.moveTo !== null) {
      copy = this.moveCopy(copy, operation.moveTo, renewal.reused);
      const at = operation.moveTo;
      for (const [linkPath, offset] of operation.linkedOffsets ?? []) {
        const parts = linkPath.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part));
        if (!isBymlHash(getAtPath(copy, parts))) {
          throw new Error(`linkedOffsets names "${linkPath}", but the copied object has no linked object there.`);
        }
        copy = asHash(setAtPath(copy, [...parts, "Translate"], vectorValue([at[0] + offset[0], at[1] + offset[1], at[2] + offset[2]])));
      }
      for (const [railPath, offsets] of operation.railPoints ?? []) {
        copy = withRailPoints(copy, railPath, offsets.map((offset): Vector3 => [at[0] + offset[0], at[1] + offset[1], at[2] + offset[2]]));
      }
    }
    for (const { field, value } of operation.set) {
      copy = asHash(setAtPath(copy, field, this.resolveNodes(value)));
    }
    const taken = this.takenNodes(operation, copy);
    if (operation.turnY !== undefined && operation.turnY !== 0 && operation.moveTo !== null) {
      // What it takes keeps the place and turn its own operation gave it.
      copy = this.turnCopy(copy, operation.moveTo, operation.turnY, new Set([...renewal.reused, ...taken.values()]));
    }
    const linkedIds = new Set<string>();
    forEachLinkedObject(copy, (node) => {
      if (this.createdNodes.has(objectIdOf(node) ?? "") && node !== copy) {
        collectIds(node, linkedIds);
      }
    });
    for (const node of renewal.reused) {
      collectIds(node, linkedIds);
    }
    const added = this.appendObject(operation.toMap, operation.scenarios, operation.toList, copy, linkedIds);
    this.takeOutOfList(operation, taken);
    const pieceName = copy.entries.get("UnitConfigName");
    const position = translateOf(copy);
    if (this.exitStopper !== null && operation.toList === "VoxelObjList" && typeof pieceName === "string" && position !== undefined && this.source.has(`Voxel/Geometry/${pieceName}.alsarc.zs`)) {
      this.copiedGround.push({ piece: pieceName, placement: { position, rotation: vectorOf(copy, "Rotate") ?? [0, 0, 0], scale: vectorOf(copy, "Scale") ?? [1, 1, 1] } });
    }

    const finalNodes = new Map<string, BymlHash>();
    forEachLinkedObject(copy, (node) => {
      const id = objectIdOf(node);
      if (id !== undefined) {
        finalNodes.set(id, node);
      }
    });
    for (const { newId } of renewal.renewed) {
      const node = finalNodes.get(newId);
      if (node !== undefined) {
        this.createdNodes.set(newId, node);
      }
    }
    const cameras: CopiedObjectCamera[] = [];
    for (const { originalId, newId, original: before } of renewal.renewed) {
      const after = finalNodes.get(newId);
      if (after === undefined) {
        continue;
      }
      if (operation.fromMap !== operation.toMap) {
        this.copiedNodes.set(`${operation.fromMap}\n${originalId}`, after);
      }
      const start = translateOf(before);
      const end = translateOf(after);
      const offset: Vector3 =
        start === undefined || end === undefined ? [0, 0, 0] : [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
      cameras.push({ originalId, newId, offset });
    }
    // "cameraSet": by the original Id of the object whose ticket changes (the copy, or one of its linked objects).
    const cameraChanges = new Map<string, readonly FieldChange[]>();
    for (const [path, changes] of operation.cameraSet ?? []) {
      const node = path === "" ? original : getAtPath(original, path.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part)));
      const id = isBymlHash(node) ? objectIdOf(node) : undefined;
      if (id === undefined) {
        throw new Error(`"cameraSet" names "${path}", but ${operation.objectId} has no linked object there.`);
      }
      cameraChanges.set(id, changes);
    }
    // "camera": what a copied camera zone shows, after its other changes.
    const zone = objectIdOf(original);
    if (operation.camera !== undefined && zone !== undefined) {
      cameraChanges.set(zone, [...(cameraChanges.get(zone) ?? []), ...fixedCameraChanges(operation.camera)]);
    }
    // "cameraFrom": the ticket another object's (another kind of camera), by the original Id it stands in for.
    const ticketsFrom = new Map<string, { readonly map: string; readonly objectId: string }>();
    for (const [path, from] of operation.cameraFrom ?? []) {
      const node = path === "" ? original : getAtPath(original, path.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part)));
      const id = isBymlHash(node) ? objectIdOf(node) : undefined;
      if (id === undefined) {
        throw new Error(`"cameraFrom" names "${path}", but ${operation.objectId} has no linked object there.`);
      }
      ticketsFrom.set(id, from);
    }
    const tickets = copyCameraTickets(this.dataFiles, operation.fromMap, operation.toMap, cameras, cameraChanges, ticketsFrom);
    if (operation.saveData === true) {
      // The original's case is named by its Id (a peg) or by its Guid (a saved switch): the copy's is named the same way.
      const key = (["Id", "Guid"] as const).find((field) => {
        const value = original.entries.get(field);
        return typeof value === "string" && hasSaveMember(this.dataFiles, this.source, value);
      });
      const model = key === undefined ? undefined : original.entries.get(key);
      const own = key === undefined ? undefined : copy.entries.get(key);
      if (typeof model !== "string" || typeof own !== "string") {
        throw new Error(`"saveData": the save data list has no case for ${operation.objectId} (by its Id or its Guid).`);
      }
      this.report.push(addSaveEntriesLike(this.dataFiles, this.source, model, own, `${this.idNamespace}/${operation.idSeed}`));
    }
    this.report.push(
      `${operation.toMap}: copy of ${operation.fromMap} ${operation.objectId} added as ${objectIdOf(copy) ?? "?"} ` +
        `(${describeScenarios(added)}${tickets > 0 ? `; ${tickets} camera ticket(s) copied` : ""}).`,
    );
    if (operation.checkpointName !== undefined) {
      this.nameCheckpoint(copy, operation.toMap, operation.checkpointName);
    }
  }

  /** The linked objects a copy takes (see CopyObjectOperation.takes), by identifier, as they stand in its links. */
  private takenNodes(operation: CopyObjectOperation, copy: BymlHash): Map<string, BymlHash> {
    const wanted = new Map((operation.takes ?? []).map((seed) => [computeUuid5(this.idNamespace, `${seed}/id`), seed]));
    const found = new Map<string, BymlHash>();
    if (wanted.size === 0) {
      return found;
    }
    forEachLinkedObject(copy, (node) => {
      const id = objectIdOf(node);
      if (id !== undefined && node !== copy && wanted.has(id) && this.createdNodes.has(id)) {
        found.set(id, node);
      }
    });
    const missing = [...wanted].find(([id]) => !found.has(id));
    if (missing !== undefined) {
      throw new Error(`"takes" names "${missing[1]}", which is not an object of this patch held in the copy's links.`);
    }
    return found;
  }

  /** Takes out of the map's list what a copy now holds in its links (see CopyObjectOperation.takes). */
  private takeOutOfList(operation: CopyObjectOperation, taken: ReadonlyMap<string, BymlHash>): void {
    if (taken.size === 0) {
      return;
    }
    const selected = this.selectedPositions(operation.toMap, operation.scenarios);
    this.replaceScenarios(
      operation.toMap,
      this.map(operation.toMap).scenarios.map((scenario, position) => {
        const list = listOf(scenario, operation.toList);
        return list === undefined || !selected.has(position)
          ? scenario
          : withList(scenario, operation.toList, list.items.filter((item) => !taken.has(objectIdOf(item) ?? "")));
      }),
    );
  }

  /** See CopyObjectOperation.checkpointName: the message of the copied checkpoint's name, in every language. */
  private nameCheckpoint(checkpoint: BymlHash, map: string, { name, names }: GameNameTexts): void {
    const kind = checkpoint.entries.get("UnitConfigName");
    const id = objectIdOf(checkpoint);
    if ((kind !== "CheckPoint" && kind !== "CheckPointTmp") || id === undefined) {
      throw new Error(`"checkpointName": the copy is not a checkpoint (it is ${String(kind)}).`);
    }
    const messageGroup = `Glossary/LevelMsg/Develop/${map}/Location`;
    // Its text settings are those of a checkpoint of the map, of its own kind first.
    const model = this.nameModel(messageGroup, `_${kind}`) ?? this.nameModel(messageGroup, "_CheckPoint") ?? this.nameModel(messageGroup, "_CheckPointTmp");
    if (model === null) {
      this.report.push(`${map}: the game names no checkpoint there: "${name}" stays without its name.`);
      return;
    }
    const archives = this.addMessageEverywhere(messageGroup, `${id}_${kind}`, { line: name, lines: names }, model);
    this.report.push(`${map}: checkpoint "${name}" (${id}) named in ${archives.length} languages.`);
  }

  private copySwitch(operation: CopySwitchOperation): void {
    const holder = this.findObject(operation.fromMap, null, operation.fromList, operation.objectId);
    const original = getAtPath(holder, operation.link);
    const kind = isBymlHash(original) ? original.entries.get("UnitConfigName") : undefined;
    if (!isBymlHash(original) || (kind !== "StageSwitch" && kind !== "StageSwitchSave")) {
      throw new Error(`"${operation.link.join(".")}" of "${operation.objectId}" is not a switch (StageSwitch or StageSwitchSave).`);
    }
    const links = original.entries.get("Links");
    if (isBymlHash(links) && links.entries.size > 0) {
      throw new Error("this switch has links of its own; only plain switches can be copied.");
    }
    const newId = computeUuid5(this.idNamespace, `${operation.idSeed}/id`);
    if (this.createdNodes.has(newId)) {
      throw new Error(`the patch already created an object with the seed "${operation.idSeed}".`);
    }
    const guid = computeUuid5(this.idNamespace, `${operation.idSeed}/guid`);
    let copy: BymlHash = {
      kind: "hash",
      entries: new Map<string, BymlValue>([
        ...original.entries,
        ["Id", newId],
        ["Guid", guid],
        ["PreviousIds", { kind: "array", items: [guid] }],
        ["PlacementFileName", operation.map],
      ]),
    };
    const switchUInt64 = freshGuidUInt64(copy.entries, this.idNamespace, operation.idSeed);
    if (switchUInt64 !== undefined) {
      copy = { kind: "hash", entries: new Map([...copy.entries, ["GuidUInt64", switchUInt64]]) };
    }
    for (const { field, value } of operation.set) {
      copy = asHash(setAtPath(copy, field, value));
    }
    if (operation.savedAsBananaCollected !== null) {
      const modelGuid = original.entries.get("Guid");
      if (kind !== "StageSwitchSave" || typeof modelGuid !== "string") {
        throw new Error("savedAs needs a saved switch (StageSwitchSave) with a Guid.");
      }
      this.switchesOnBananas.push({ modelGuid, switchGuid: guid, bananaSeed: operation.savedAsBananaCollected });
    }
    if (operation.saveData) {
      const modelGuid = original.entries.get("Guid");
      if (kind !== "StageSwitchSave" || typeof modelGuid !== "string") {
        throw new Error("saveData needs a saved switch (StageSwitchSave) with a Guid.");
      }
      this.report.push(
        addSaveEntriesLike(this.dataFiles, this.source, modelGuid, guid, `${this.idNamespace}/${operation.idSeed}`, operation.saveKept ? KEPT_RESET_TYPE : null),
      );
    }
    this.createdNodes.set(newId, copy);
    this.report.push(`${operation.map}: switch ${String(kind)} ${newId} prepared (copy of a switch of ${operation.fromMap}).`);
  }

  /**
   * Replaces each { "$node": "<seed>", ...changes } in a value by the object this patch created with that seed, with
   * the changes applied to this use only.
   */
  private resolveNodes(value: BymlValue): BymlValue {
    if (typeof value === "string" || value.kind === "scalar" || value.kind === "binary") {
      return value;
    }
    if (value.kind === "array") {
      return { kind: "array", items: value.items.map((item) => this.resolveNodes(item)) };
    }
    const seed = value.entries.get(NODE_REFERENCE_KEY);
    if (seed === undefined) {
      const entries = new Map<string, BymlValue>();
      for (const [key, item] of value.entries) {
        entries.set(key, this.resolveNodes(item));
      }
      return { kind: "hash", entries };
    }
    if (typeof seed !== "string") {
      throw new Error(`"${NODE_REFERENCE_KEY}" must name the idSeed of an object created earlier in the patch.`);
    }
    const node = this.createdNodes.get(computeUuid5(this.idNamespace, `${seed}/id`));
    if (node === undefined) {
      throw new Error(`no earlier operation of this patch created an object with the seed "${seed}".`);
    }
    const entries = new Map(node.entries);
    for (const [key, item] of value.entries) {
      if (key !== NODE_REFERENCE_KEY) {
        entries.set(key, this.resolveNodes(item));
      }
    }
    return { kind: "hash", entries };
  }

  /** Turns the copy and its linked objects (except earlier copies) by `degrees` around the vertical through `centre`. */
  private turnCopy(copy: BymlHash, centre: Vector3, degrees: number, reused: ReadonlySet<BymlHash>): BymlHash {
    const turn = (node: BymlHash): BymlHash => {
      if (reused.has(node)) {
        return node;
      }
      const entries = new Map(node.entries);
      const position = translateOf(node);
      if (position !== undefined) {
        entries.set("Translate", vectorValue(turnPoint(position, centre, degrees)));
      }
      const rotation = vectorOf(node, "Rotate");
      if (rotation !== undefined) {
        entries.set("Rotate", vectorValue(turnRotation(rotation, degrees)));
      }
      railChanged(node, entries, (at) => turnPoint(at, centre, degrees), turn);
      const links = node.entries.get("Links");
      if (isBymlHash(links)) {
        const turnedLinks = new Map<string, BymlValue>();
        for (const [name, targets] of links.entries) {
          turnedLinks.set(
            name,
            isBymlArray(targets) ? { kind: "array", items: targets.items.map((target) => (isBymlHash(target) ? turn(target) : target)) } : targets,
          );
        }
        entries.set("Links", { kind: "hash", entries: turnedLinks });
      }
      return { kind: "hash", entries };
    };
    return turn(copy);
  }

  /** Puts the copy at `moveTo`; its linked objects (except earlier copies) move by the same offset. */
  private moveCopy(copy: BymlHash, moveTo: Vector3, reused: ReadonlySet<BymlHash>): BymlHash {
    const anchor = translateOf(copy);
    if (anchor === undefined) {
      throw new Error("moveTo needs an object with a Translate of three 32-bit floats.");
    }
    const move = (node: BymlHash): BymlHash => {
      if (reused.has(node)) {
        return node;
      }
      const entries = new Map(node.entries);
      const position = translateOf(node);
      if (position !== undefined) {
        // Same arithmetic as the prototype: target + (position - anchor), in 64-bit, then stored as 32-bit floats.
        entries.set(
          "Translate",
          vectorValue([moveTo[0] + (position[0] - anchor[0]), moveTo[1] + (position[1] - anchor[1]), moveTo[2] + (position[2] - anchor[2])]),
        );
      }
      railChanged(node, entries, (at) => [moveTo[0] + (at[0] - anchor[0]), moveTo[1] + (at[1] - anchor[1]), moveTo[2] + (at[2] - anchor[2])], move);
      const links = node.entries.get("Links");
      if (isBymlHash(links)) {
        const movedLinks = new Map<string, BymlValue>();
        for (const [name, targets] of links.entries) {
          movedLinks.set(
            name,
            isBymlArray(targets)
              ? { kind: "array", items: targets.items.map((target) => (isBymlHash(target) ? move(target) : target)) }
              : targets,
          );
        }
        entries.set("Links", { kind: "hash", entries: movedLinks });
      }
      return { kind: "hash", entries };
    };
    return move(copy);
  }

  /**
   * The key of the palette `preset` in the scenes of the selected scenarios: the key they all already give it, or else
   * the preset's own name, added to each scene's list where it is missing (so that mods choosing the same palette
   * share one key). Refused when a scene would hold more than PALETTE_LIMIT keys (the game crashes at loading).
   */
  private usePalette(stageName: string, selection: ScenarioSelection, preset: string): string {
    const presetArchive = "Voxel/VoxelMaterialPreset.alsarc.zs";
    if (!readSarc(this.source.readFile(presetArchive)).files.has(`${preset}.al__VoxelMaterialPreset.bgyml`)) {
      throw new Error(`the game has no palette "${preset}" (no material preset of that name in ${presetArchive}).`);
    }
    const lists: { scene: string; file: string; member: string; root: BymlRoot; keys: Map<string, string | null> }[] = [];
    for (const position of [...this.selectedPositions(stageName, selection)].sort((a, b) => a - b)) {
      const scene = sceneOf(this.source, stageName, position + 1);
      const where = scene === null ? null : scenePaletteFile(this.source, scene);
      if (scene === null || where === null) {
        throw new Error(`scenario ${position + 1} of "${stageName}" has no palette list: a piece cannot choose its palette there.`);
      }
      if (lists.some((list) => list.scene === scene)) {
        continue;
      }
      const root = this.dataFiles.getDocument(where.file, where.member);
      const list = getAtPath(root, ["VoxelMaterialPresetList"]);
      if (!isBymlHash(list)) {
        throw new Error(`the scene "${scene}" has no "VoxelMaterialPresetList".`);
      }
      const keys = new Map([...list.entries].map(([key, reference]) => [key, presetOfReference(reference)]));
      lists.push({ scene, ...where, root, keys });
    }
    const keyIn = (keys: ReadonlyMap<string, string | null>): string | undefined => [...keys].find(([, named]) => named === preset)?.[0];
    const shared = keyIn(lists[0]?.keys ?? new Map());
    const key = shared !== undefined && lists.every((list) => keyIn(list.keys) === shared) ? shared : preset;
    for (const list of lists) {
      const named = list.keys.get(key);
      if (named === preset) {
        continue;
      }
      if (named !== undefined) {
        throw new Error(`the scene "${list.scene}" already has a palette key "${key}", for "${named ?? "?"}": "${preset}" cannot take it.`);
      }
      if (list.keys.size + 1 > PALETTE_LIMIT) {
        throw new Error(
          `the scene "${list.scene}" would hold ${list.keys.size + 1} palettes (${[...list.keys.keys(), key].join(", ")}); ` +
            `the game crashes at loading past ${PALETTE_LIMIT}. Choose palettes the mods already use, or fewer palettes.`,
        );
      }
      this.dataFiles.setDocument(list.file, list.member, asRoot(setAtPath(list.root, ["VoxelMaterialPresetList", key], presetReference(preset)), list.member));
      this.report.push(`${list.scene}: palette "${key}" (${preset}) added (${list.keys.size + 1} of ${PALETTE_LIMIT}).`);
    }
    return key;
  }

  private setDataValue(operation: SetDataValueOperation): void {
    const where = operation.member === null ? operation.file : `${operation.member} in ${operation.file}`;
    const fieldText = operation.field.join(".");
    const root = this.dataFiles.getDocument(operation.file, operation.member);
    const current = getAtPath(root, operation.field);
    if (operation.expected === null && current !== undefined) {
      throw new Error(`"${fieldText}" already exists in ${where} (${show(current)}): this patch is not applied.`);
    }
    if (operation.expected !== null && !isDeepStrictEqual(current, operation.expected)) {
      throw new Error(
        `"${fieldText}" in ${where} is ${show(current)}, but the patch expected ${show(operation.expected)}. ` +
          "The game or another patch changed it: this patch is not applied.",
      );
    }
    this.dataFiles.setDocument(operation.file, operation.member, asRoot(setAtPath(root, operation.field, operation.value), where));
    this.report.push(`${where}: ${fieldText} ${operation.expected === null ? "added" : "changed"}.`);
  }

  private appendDataEntry(operation: AppendDataEntryOperation): void {
    const where = operation.member === null ? operation.file : `${operation.member} in ${operation.file}`;
    const listText = operation.list.join(".");
    const root = this.dataFiles.getDocument(operation.file, operation.member);
    const list = getAtPath(root, operation.list);
    if (!isBymlArray(list)) {
      throw new Error(`${where} has no list "${listText}".`);
    }
    const matches = list.items.filter(
      (item) =>
        isBymlHash(item) &&
        [...operation.copyWhere].every(([field, value]) => isDeepStrictEqual(item.entries.get(field), value)),
    );
    const [model] = matches;
    if (matches.length !== 1 || model === undefined) {
      throw new Error(`the list "${listText}" of ${where} has ${matches.length} entries matching copyWhere; it needs exactly 1.`);
    }
    let entry: BymlValue = model;
    for (const { field, value } of operation.set) {
      entry = setAtPath(entry, field, value);
    }
    const updated = setAtPath(root, operation.list, { kind: "array", items: [...list.items, entry] });
    this.dataFiles.setDocument(operation.file, operation.member, asRoot(updated, where));
    this.report.push(`${where}: entry added to ${listText}.`);
  }

  private addBanana(operation: AddBananaOperation): void {
    const fromMap = operation.fromMap ?? operation.map;
    const model = this.findObject(fromMap, null, "ObjectList", operation.copyOf);
    const kind = model.entries.get("UnitConfigName");
    if (typeof kind !== "string" || !kind.startsWith("Bananamond")) {
      throw new Error(`"${operation.copyOf}" is not a banana of map "${fromMap}" (it is ${String(kind)}).`);
    }
    // 1. The banana in the map.
    this.copyObject({
      operation: "copyObject",
      fromMap,
      fromScenario: null,
      fromList: "ObjectList",
      objectId: operation.copyOf,
      toMap: operation.map,
      scenarios: operation.scenarios,
      toList: "ObjectList",
      idSeed: operation.idSeed,
      remove: [],
      linkIdSeeds: operation.linkIdSeeds,
      moveTo: operation.moveTo,
      set: [{ field: ["comment"], value: `MOD: banana "${operation.name}"` }, ...operation.set],
    });
    const newId = computeUuid5(this.idNamespace, `${operation.idSeed}/id`);
    const newGuid = computeUuid5(this.idNamespace, `${operation.idSeed}/guid`);
    if (operation.givenBy !== null) {
      this.putInGiversLink(operation.map, newId, operation.givenBy, operation.name);
    }
    const modelLabel = `${operation.copyOf}_Bananamond`;
    const newLabel = `${newId}_Bananamond`;

    // 2. Its line in the banana list, at the end of its floor's section (in the list of the level that has that floor).
    const { entry } = this.findBananaEntry(operation.copyOf);
    if (entry.entries.get("Label") !== modelLabel) {
      throw new Error(`the banana list line of "${operation.copyOf}" does not have the usual label "${modelLabel}".`);
    }
    const modelTextFile = entry.entries.get("Mstxt");
    if (typeof modelTextFile !== "string" || !/^[A-Za-z0-9_/]+\.mstxt$/.test(modelTextFile)) {
      throw new Error(`the banana list line of "${operation.copyOf}" names no message file.`);
    }
    // Its name goes with the names of the bananas of its map (as the game's own), its text settings those of one of them.
    const messageGroup = `Glossary/LevelMsg/Develop/${operation.map}/Bananamond`;
    const textModel = modelTextFile === `${messageGroup}.mstxt` ? modelLabel : this.nameModel(messageGroup, "_Bananamond");
    if (textModel === null) {
      throw new Error(`the game has no banana names for this map ("${messageGroup}"): a banana cannot be added there.`);
    }
    const { member, items: sectionItems, floorLine } = this.findFloorSection(operation.floor);
    const line: BymlHash = {
      kind: "hash",
      entries: new Map([
        ...entry.entries,
        ["ObjId", newId],
        ["Guid", newGuid],
        ["Label", newLabel],
        ["Stage", operation.map],
        ["Mstxt", `${messageGroup}.mstxt`],
      ]),
    };
    const isFloorLine = (item: BymlValue): boolean => isBymlHash(item) && item.entries.get("InfoType") === "Floor";
    const root = this.dataFiles.getDocument(BANANA_LIST_FILE, member);
    const nextFloor = sectionItems.findIndex((item, position) => position > floorLine && isFloorLine(item));
    const insertAt = nextFloor < 0 ? sectionItems.length : nextFloor;
    const items = [...sectionItems.slice(0, insertAt), line, ...sectionItems.slice(insertAt)];
    this.dataFiles.setDocument(BANANA_LIST_FILE, member, asRoot(setAtPath(root, ["Bananamond"], { kind: "array", items }), member));

    // 3. Its name in every language, with the attributes of the model's name.
    const archives = this.addMessageEverywhere(messageGroup, newLabel, { line: operation.name, lines: operation.names }, textModel);

    // 4. With saveData: its cases in the save data list, so the game can remember it.
    if (operation.saveData) {
      const modelGuid = entry.entries.get("Guid");
      if (typeof modelGuid !== "string") {
        throw new Error(`the banana list line of "${operation.copyOf}" has no Guid.`);
      }
      this.report.push(addSaveEntriesLike(this.dataFiles, this.source, modelGuid, newGuid, `${this.idNamespace}/${operation.idSeed}`));
    }
    this.report.push(
      `${operation.map}: banana "${operation.name}" (${newId}) in floor ${operation.floor} of ${member}, named in ` +
        `${archives.length} languages${operation.givenBy === null ? "" : `, given by the character "${operation.givenBy}"`}.`,
    );
  }

  /**
   * Moves a banana just added to the map's list into the "BananamondSub" link of the talking character that gives it,
   * in every scenario that has them. A character that already holds a banana (a copy of a game banana giver) has it
   * replaced: the new banana keeps how it was linked and its links (its switch), as tested in the
   * game. Otherwise, the banana keeps its own links and is linked as the game's banana givers hold theirs.
   */
  private putInGiversLink(map: string, bananaId: string, giverSeed: string, bananaName: string): void {
    const giverId = computeUuid5(this.idNamespace, `${giverSeed}/id`);
    if (!this.createdNodes.has(giverId)) {
      throw new Error(`banana "${bananaName}": no earlier operation of this patch added a character with the seed "${giverSeed}".`);
    }
    let giverNode: BymlHash | undefined;
    const scenarios = this.map(map).scenarios.map((scenario, position) => {
      const list = listOf(scenario, "ObjectList");
      const banana = list?.items.find((item) => objectIdOf(item) === bananaId);
      const giver = list?.items.find((item) => objectIdOf(item) === giverId);
      if (list === undefined || (banana === undefined && giver === undefined)) {
        return scenario;
      }
      if (!isBymlHash(banana) || !isBymlHash(giver)) {
        throw new Error(
          `banana "${bananaName}" and the character "${giverSeed}" that gives it must be in the same scenarios ` +
            `(scenario ${position + 1} of map "${map}" has only one of them).`,
        );
      }
      const holding = this.withGivenBanana(map, giver, banana, giverSeed);
      giverNode = holding;
      return withList(scenario, "ObjectList", list.items.filter((item) => item !== banana).map((item) => (item === giver ? holding : item)));
    });
    if (giverNode === undefined) {
      throw new Error(`banana "${bananaName}": the character "${giverSeed}" is not in map "${map}".`);
    }
    this.replaceScenarios(map, scenarios);
    // Objects of the patch that link to the character now link to it holding its banana.
    this.createdNodes.set(giverId, giverNode);
    this.givenBananaGivers.add(giverSeed);
  }

  /** The character, its "BananamondSub" link holding `banana` (see putInGiversLink). */
  private withGivenBanana(map: string, giver: BymlHash, banana: BymlHash, giverSeed: string): BymlHash {
    const links = giver.entries.get("Links");
    if (links !== undefined && !isBymlHash(links)) {
      throw new Error(`the links of the character "${giverSeed}" are not an object.`);
    }
    const held = links?.entries.get(GIVEN_BANANA_LINK);
    const heldItems = held !== undefined && isBymlArray(held) ? held.items : [];
    if (heldItems.length > 1 || (held !== undefined && !isBymlArray(held))) {
      throw new Error(`the character "${giverSeed}" holds more than one banana; the game's banana givers hold one.`);
    }
    const [previous] = heldItems;
    const entries = new Map(banana.entries);
    if (previous !== undefined && isBymlHash(previous)) {
      for (const key of [...LINK_SETTINGS, "Links"]) {
        const value = previous.entries.get(key);
        if (value !== undefined) {
          entries.set(key, value);
        }
      }
    } else {
      for (const [key, value] of this.bananaLinkSettings(map)) {
        entries.set(key, value);
      }
    }
    const newLinks = new Map(links?.entries ?? []);
    newLinks.set(GIVEN_BANANA_LINK, { kind: "array", items: [{ kind: "hash", entries }] });
    const giverEntries = new Map(giver.entries);
    giverEntries.set("Links", { kind: "hash", entries: newLinks });
    return { kind: "hash", entries: giverEntries };
  }

  /** How the game links a banana to its giver: read from a banana giver of `map`, or else of the reference map. */
  private bananaLinkSettings(map: string): ReadonlyMap<string, BymlValue> {
    for (const searched of [map, BANANA_LINK_REFERENCE_MAP]) {
      for (const scenario of this.map(searched).scenarios) {
        for (const list of scenario.entries.values()) {
          for (const item of isBymlArray(list) ? list.items : []) {
            const links = isBymlHash(item) ? item.entries.get("Links") : undefined;
            const held = links !== undefined && isBymlHash(links) ? links.entries.get(GIVEN_BANANA_LINK) : undefined;
            const [linked] = held !== undefined && isBymlArray(held) ? held.items : [];
            if (linked !== undefined && isBymlHash(linked) && LINK_SETTINGS.every((key) => typeof linked.entries.get(key) === "string")) {
              return new Map(LINK_SETTINGS.map((key) => [key, linked.entries.get(key) ?? ""]));
            }
          }
        }
      }
    }
    throw new Error(`no banana giver of the game shows how a banana is linked (searched "${map}" and "${BANANA_LINK_REFERENCE_MAP}").`);
  }

  private addTalkingNpc(operation: AddTalkingNpcOperation): void {
    const fromMap = operation.fromMap ?? operation.map;
    // A banana giver's lines go where its dialogue reads them (see bananaGiverMessageModel).
    const scene = operation.scene ?? null;
    // So do a scene's: both dialogues are made from the same conversation of the game.
    const lineModel = (named: string | null, talk: "balloon" | "message"): { group: string; label: string } =>
      operation.givesBanana || scene !== null ? this.bananaGiverMessageModel(operation.map, named) : this.messageModelOf(operation, fromMap, named, talk);
    const { group: messageGroup, label: modelLabel } = lineModel(operation.messageModel, operation.talk);
    const leavesOut = operation.withoutSubActors.length > 0;
    const changed = leavesOut || operation.silhouette !== null;
    const model = operation.givesBanana || scene !== null || changed ? this.findObject(fromMap, null, "ObjectList", operation.copyOf) : null;
    const placed = model !== null && operation.silhouette !== null ? placedSilhouette(model, operation.silhouette, operation.set) : null;
    const silhouette = placed === null ? null : this.withSceneColours(operation.map, operation.scenarios, placed);
    const changes: ActorChanges = { withoutSubActors: operation.withoutSubActors, silhouette };
    const giver =
      model === null ? null : operation.givesBanana ? this.bananaGiverFiles(model, changes) : scene !== null ? this.sceneFiles(model, scene.waitFrames, changes) : null;
    // A character without some of its sub-actors (the plain Void without its flying pod), or a voxel NPC with a
    // silhouette of the mod, uses an actor of the mod too.
    const ownActor = giver?.actorName ?? (model !== null && changed ? this.modActor(gameActorOf(model), null, changes) : null);
    // A banana giver uses the actor of the mod, and the parameter file that names the banana dialogue.
    const giverChanges: FieldChange[] = [
      ...(ownActor === null
        ? []
        : [
            { field: ["UnitConfigName"], value: ownActor },
            { field: ["ObjectName"], value: ownActor },
          ]),
      // The game makes an object of the class its "UnitConfig" names; its maps always write it in both places.
      ...(silhouette === null
        ? []
        : [
            { field: ["ParameterClassName"], value: SILHOUETTE_CLASS },
            { field: ["UnitConfig", "ParameterConfigName"], value: SILHOUETTE_CLASS },
          ]),
      ...(giver === null ? [] : [{ field: ["EventFileParamPath"], value: giver.parameterFile }]),
      // Its line is said under the ordinary camera of a talk; only the scene has a camera of its own.
      ...(scene === null || model?.entries.has(OWN_TALK_CAMERA) !== true ? [] : [{ field: [OWN_TALK_CAMERA], value: BYML_FALSE }]),
    ];
    this.copyObject({
      operation: "copyObject",
      fromMap,
      fromScenario: null,
      fromList: "ObjectList",
      objectId: operation.copyOf,
      toMap: operation.map,
      scenarios: operation.scenarios,
      toList: "ObjectList",
      idSeed: operation.idSeed,
      remove: operation.remove,
      linkIdSeeds: new Map(),
      moveTo: operation.moveTo,
      set: [{ field: ["comment"], value: "MOD: talking character" }, ...operation.set, ...giverChanges],
    });
    const newId = computeUuid5(this.idNamespace, `${operation.idSeed}/id`);
    if (giver !== null) {
      this.preloadBananaGiver(operation.map, newId, giver);
    }
    if (operation.givesBanana) {
      this.bananaGivers.add(operation.idSeed);
    }
    if (scene !== null) {
      addSceneCameraTicket(this.dataFiles, operation.map, newId, scene.camera);
    }
    if (ownActor !== null) {
      this.preloadInScenariosOf(operation.map, newId, this.actorPreloads.get(ownActor) ?? []);
    }
    const shape = model !== null && silhouette !== null ? this.silhouetteGeometry(gameActorOf(model), silhouette) : null;
    const suffix = operation.talk === "message" ? "TalkMessage" : "TalkBalloon";
    const archives = this.addMessageEverywhere(messageGroup, `${newId}_${suffix}`, operation, modelLabel);
    let count = 1;
    const after = operation.afterSwitch;
    if (after !== null) {
      const { group: afterGroup, label: afterModel } = lineModel(after.messageModel ?? (operation.givesBanana ? modelLabel : null), after.talk);
      if (afterGroup !== messageGroup) {
        throw new Error(
          `the two lines of character "${operation.idSeed}" would go to different message files ("${messageGroup}", ` +
            `"${afterGroup}"); choose models of the same file.`,
        );
      }
      const afterSuffix = after.talk === "message" ? "TalkMessage_SwitchOn" : "TalkBalloon_SwitchOn";
      this.addMessageEverywhere(messageGroup, `${newId}_${afterSuffix}`, after, afterModel);
      count++;
    }
    // The third line of a conversation, with the first line's settings (as the lines tested in the game: the
    // "already given" line of an NPC that gives a banana).
    if (operation.thirdLine !== null) {
      this.addMessageEverywhere(messageGroup, `${newId}_${THIRD_LINE_SUFFIX}`, operation.thirdLine, modelLabel);
      count++;
    }
    // The other balloons of a character of two or three balloons, with the first balloon's settings.
    for (const balloon of operation.moreBalloons) {
      this.addMessageEverywhere(messageGroup, `${newId}_TalkBalloon_${balloon.key}`, balloon, modelLabel);
      count++;
    }
    this.report.push(
      `${operation.map}: talking character ${newId} added${fromMap === operation.map ? "" : ` (from ${fromMap})`}, its ` +
        `${count === 1 ? "line" : `${count} lines`} in ${archives.length} languages` +
        `${giver === null ? "" : `; it ${scene === null ? "gives a banana" : "shows a scene"} (actor ${giver.actorName}, dialogue ${giver.dialogue})`}` +
        `${leavesOut ? `; ${giver === null ? `actor ${ownActor ?? ""}, ` : ""}without ${operation.withoutSubActors.join(", ")}` : ""}` +
        `${shape === null ? "" : `; actor ${ownActor ?? ""} with the two it carries, class ${SILHOUETTE_CLASS}, silhouette ${shape.name} (${shape.made})`}.`,
    );
  }

  /**
   * The message whose settings a banana giver's lines take: the one the patch names, else a conversation line of the
   * map's simple NPCs' file. It must be in that file (`SimpleNpcEvent`): the banana dialogue's lines are said by
   * "SimpleNpc", read there (seen in game); a conversation put in another file of the map said
   * "LabelNotFound" (seen in game). A copy of Cranky would otherwise take his own line, in his own file.
   */
  private bananaGiverMessageModel(map: string, named: string | null): { group: string; label: string } {
    const prefix = `StageMsg/${map}/`;
    const model = named === null ? this.findMessageModel(map, "_TalkMessage") : { group: this.findMessageGroup(prefix, named), label: named };
    if (model.group !== `${prefix}${SIMPLE_NPC_MESSAGES}`) {
      throw new Error(
        `a banana giver's lines go to the simple NPCs' message file "${prefix}${SIMPLE_NPC_MESSAGES}", where its dialogue reads ` +
          `them; the message model "${model.label}" is in "${model.group}".`,
      );
    }
    return model;
  }

  /**
   * The files of a banana giver copied from `model` (core/patcher/bananaDialogue.ts, bananaParameterFile.ts,
   * npcActorPack.ts), made from the player's game: the dialogue and its parameter file once for the patch, an actor once
   * per game character copied. Their names carry the patch's own mark (from its idNamespace): two mods installed
   * together never write the same file.
   */
  private bananaGiverFiles(model: BymlHash, changes: ActorChanges): BananaGiverFiles {
    const gameActor = gameActorOf(model);
    const gameClass = model.entries.get("ParameterClassName");
    if (OWN_DIALOGUE_ACTOR.test(gameActor) || (typeof gameClass === "string" && OWN_DIALOGUE_ACTOR.test(gameClass))) {
      throw new Error(`"${gameActor}" plays its own dialogue whatever it is given (Grumpy): it cannot give a banana this way.`);
    }
    const mark = this.nameMark("banana-giver");
    const files: BananaGiverFiles = {
      dialogue: `KongradeGiveBanana${mark}`,
      parameterFile: `KongradeBananaGiver${mark}`,
      actorName: this.modActorName(gameActor, BANANA_GIVER_MARK, changes),
    };
    const dialoguePath = dialogueGamePath(files.dialogue);
    const parameterPath = parameterFileGamePath(files.parameterFile);
    for (const path of [dialoguePath, parameterPath]) {
      if (this.source.has(path)) {
        throw new Error(`the file "${path}" already exists; the banana givers' files need names of their own.`);
      }
    }
    if (!this.newFiles.has(dialoguePath)) {
      this.newFiles.set(dialoguePath, makeBananaDialogueFile(this.source, files.dialogue));
      // Its room keeps the margin of the game's conversation it is made from.
      this.sizeTemplates.set(dialoguePath, dialogueGamePath(BANANA_DIALOGUE_BASE));
    }
    const parameterFile = makeBananaParameterFile(readBananaParameterModel(this.source), files.dialogue);
    // ⚠️ Also as a file of its own, as in the tests that worked in the game, though the game
    // reads its settings only from the actor's pack: its room is the pack member's (the same entry of the size table).
    this.newFiles.set(parameterPath, parameterFile);
    this.modActor(gameActor, { name: files.parameterFile, data: parameterFile, model: BANANA_PARAMETER_MODEL }, changes);
    return files;
  }

  /**
   * The files of a character that shows a scene (core/patcher/sceneDialogue.ts), as a banana giver's: a dialogue and its
   * parameter file for each length of scene, an actor for each game character copied and length.
   */
  private sceneFiles(model: BymlHash, waitFrames: number, changes: ActorChanges): BananaGiverFiles {
    const gameActor = gameActorOf(model);
    const gameClass = model.entries.get("ParameterClassName");
    if (OWN_DIALOGUE_ACTOR.test(gameActor) || (typeof gameClass === "string" && OWN_DIALOGUE_ACTOR.test(gameClass))) {
      throw new Error(`"${gameActor}" plays its own dialogue whatever it is given (Grumpy): it cannot show a scene this way.`);
    }
    const what = `scene/${waitFrames}`;
    const mark = this.nameMark(what);
    const dialogue = `KongradeScene${mark}`;
    const parameterFile = `KongradeSceneNpc${mark}`;
    const dialoguePath = dialogueGamePath(dialogue);
    const parameterPath = parameterFileGamePath(parameterFile);
    for (const path of [dialoguePath, parameterPath]) {
      if (this.source.has(path)) {
        throw new Error(`the file "${path}" already exists; a scene's files need names of their own.`);
      }
    }
    if (!this.newFiles.has(dialoguePath)) {
      this.newFiles.set(dialoguePath, makeSceneDialogueFile(this.source, dialogue, waitFrames));
      this.sizeTemplates.set(dialoguePath, dialogueGamePath(SCENE_DIALOGUE_BASE));
    }
    const data = makeSceneParameterFile(this.source, dialogue);
    this.newFiles.set(parameterPath, data);
    const actorName = this.modActor(gameActor, { name: parameterFile, data, model: SCENE_PARAMETER_MODEL }, changes, what);
    return { dialogue, parameterFile, actorName };
  }

  /** The first characters of a UUID made from the patch's idNamespace and `what`: the mark of the patch's own files. */
  private nameMark(what: string): string {
    return computeUuid5(this.idNamespace, what).replaceAll("-", "").slice(0, NAME_MARK_LENGTH);
  }

  /**
   * The name of an actor of the mod made from `gameActor`: "<game actor>Kg<mark>". One that lists a parameter file of the
   * mod (`listed`: a banana giver's, a scene's) carries that file's mark, as its dialogue does; an actor that leaves out sub-actors, or has a silhouette of the mod, the
   * mark of that change too: two characters of the same game actor changed differently get two actors, the same change one.
   */
  private modActorName(gameActor: string, listed: string | null, { withoutSubActors, silhouette }: ActorChanges): string {
    const leftOut = [...new Set(withoutSubActors)].sort();
    const own = [
      ...(leftOut.length === 0 ? [] : [`without/${leftOut.join("+")}`]),
      ...(silhouette === null ? [] : [`silhouette/${silhouette.follow === "joint" ? "joint/" : ""}${silhouette.materialId === undefined ? "" : `material/${silhouette.materialId}/`}${silhouette.animations === "game" ? "game-animations/" : ""}${silhouette.eyes === "body" ? "eyes-body/" : ""}${silhouette.eyesAt === undefined ? "" : `eyes-at/${silhouette.eyesAt.join(",")}/`}${silhouette.bodyLook === undefined ? "" : `body-${silhouette.bodyLook}/`}${silhouette.materials === undefined ? "" : `materials/${JSON.stringify(Object.entries(silhouette.materials).sort())}/`}${silhouette.rotation.join(",")}/${silhouette.models.join("+")}`]),
    ];
    return `${gameActor}Kg${this.nameMark([...(listed !== null || own.length === 0 ? [listed ?? BANANA_GIVER_MARK] : []), ...own].join("/"))}`;
  }

  /**
   * The geometry of a silhouette of the mod, made from the author's models with the material of the copied NPC's body,
   * once for all the characters that have the same: around the joint of the eyes, turned as the character is; or, held
   * by the joint of the body ("follow": "joint"), around that joint at rest, not turned (the joint turns).
   */
  /**
   * A silhouette's colours, added to the MaterialTable of the scene of each scenario that has the character (a scene only
   * draws the materials it lists: with none of them listed, the bodies took a default look). The
   * eyes' and legs' skin then takes the number of the first model's colour in that table ("materialId", unless given).
   */
  private withSceneColours(stageName: string, scenarios: ScenarioSelection, silhouette: PlacedSilhouette): PlacedSilhouette {
    const colours = silhouette.models.flatMap((file) => silhouette.materials?.[file] ?? []);
    if (colours.length === 0) {
      return silhouette;
    }
    const numbers = new Set<number>();
    for (const position of [...this.selectedPositions(stageName, scenarios)].sort((a, b) => a - b)) {
      const scene = sceneOf(this.source, stageName, position + 1);
      if (scene === null || !this.source.has(`Voxel/Const/${scene}/MaterialTable.bin`)) {
        throw new Error(`scenario ${position + 1} of "${stageName}" has no material table: a silhouette's colours cannot be drawn there.`);
      }
      const table = readMaterialTable(this.source, scene);
      const added = this.addedMaterials.get(scene) ?? [];
      for (const colour of [...new Set(colours)]) {
        if (!table.includes(colour) && !added.includes(colour)) {
          added.push(colour);
        }
      }
      this.addedMaterials.set(scene, added);
      const first = colours[0] ?? "";
      numbers.add(table.includes(first) ? table.indexOf(first) : table.length + added.indexOf(first));
    }
    if (silhouette.materialId !== undefined) {
      return silhouette;
    }
    if (numbers.size > 1) {
      throw new Error(`the colour "${colours[0] ?? ""}" has a different number in the scenes of the character's scenarios (${[...numbers].join(", ")}): place it in fewer scenarios, or give its "materialId".`);
    }
    return { ...silhouette, materialId: [...numbers][0] };
  }

  private silhouetteGeometry(gameActor: string, silhouette: PlacedSilhouette): SilhouetteGeometry {
    const npc = readSilhouetteNpc(this.source, gameActor);
    const { material, body } = npc;
    // The body is made around the anchor, which is where the eyes are.
    const eyes = silhouette.eyesAt ?? npc.eyes;
    const held = silhouette.follow === "joint";
    const frame = held ? `joint/${body.joint}/${[...body.matrix].join(",")}` : `${eyes.join(",")}/${silhouette.rotation.join(",")}`;
    const colours = silhouette.materials ?? {};
    for (const colour of Object.values(colours)) {
      if (!this.source.has(`Voxel/VoxelMaterial/${colour}.vmat.zs`)) {
        throw new Error(`the game has no voxel material "${colour}" for a silhouette.`);
      }
    }
    // The models' own colours are materials by name ("Material"); the others take the body's, which must be one too.
    const coloured = Object.keys(colours).length > 0;
    if (coloured && material.kind !== "Material" && silhouette.models.some((file) => colours[file] === undefined)) {
      throw new Error(`the body of "${gameActor}" has a material by type (${material.name}): give every model of the silhouette its colour.`);
    }
    const key = `silhouette/${material.kind}/${material.name}/${frame}/${silhouette.models.map((file) => `${file}=${colours[file] ?? ""}`).join("+")}`;
    // A point of the models in the joint's frame at rest: each axis of the joint's matrix, against the point from it.
    const inJoint = (point: Vector3): Vector3 => {
      const m = body.matrix;
      const from: Vector3 = [point[0] - (m[12] ?? 0), point[1] - (m[13] ?? 0), point[2] - (m[14] ?? 0)];
      const along = (column: number): number => {
        const axis: Vector3 = [m[column] ?? 0, m[column + 1] ?? 0, m[column + 2] ?? 0];
        return (axis[0] * from[0] + axis[1] * from[1] + axis[2] * from[2]) / (axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2);
      };
      return [along(0), along(4), along(8)];
    };
    const known = this.silhouettes.get(key);
    if (known !== undefined) {
      return known;
    }
    const name = `KongradeSilhouette${this.nameMark(key)}`;
    const meshes = silhouette.models.map((file) => {
      const bytes = this.assets.get(file);
      if (bytes === undefined) {
        throw new Error(`the package has no asset "${file}" for the character's silhouette.`);
      }
      const triangles = readStl(bytes).slice();
      for (let at = 0; at < triangles.length; at += 3) {
        const point: Vector3 = [triangles[at] ?? 0, triangles[at + 1] ?? 0, triangles[at + 2] ?? 0];
        const fromEyes: Vector3 = [point[0] - eyes[0], point[1] - eyes[1], point[2] - eyes[2]];
        triangles.set(held ? inJoint(point) : rotatePoint(fromEyes, silhouette.rotation), at);
      }
      return { triangles, material: colours[file] ?? material.name };
    });
    // No cell in the column around the legs, in "place" mode: the NPC stands on a small collision there, and a body that
    // came down to it pushed the NPC away (seen in game); a cactus, hollow about as wide and high, did
    // not. The shape may then come down around the legs and hide them.
    const axes = [rotatePoint([1, 0, 0], silhouette.rotation), rotatePoint([0, 1, 0], silhouette.rotation), rotatePoint([0, 0, 1], silhouette.rotation)];
    const legsColumn = (point: Vector3): number => {
      const [x, y, z] = axes.map((axis, index) => axis[0] * point[0] + axis[1] * point[1] + axis[2] * point[2] + (eyes[index] ?? 0));
      return Math.max(Math.hypot(x ?? 0, z ?? 0) - LEGS_COLUMN_RADIUS, (y ?? 0) - LEGS_COLUMN_HEIGHT);
    };
    const piece = buildMeshPiece(meshes, SILHOUETTE_CELL_SIZE, undefined, held ? undefined : legsColumn);
    const made = silhouetteGeometryFiles(name, buildShapedPieceArchives(name, piece, coloured ? "Material" : material.kind));
    for (const [gamePath, data] of made.files) {
      if (this.source.has(gamePath)) {
        throw new Error(`the file "${gamePath}" already exists; a silhouette needs a name of its own.`);
      }
      this.newFiles.set(gamePath, data);
    }
    for (const [gamePath, template] of made.sizeTemplates) {
      this.sizeTemplates.set(gamePath, template);
    }
    const geometry: SilhouetteGeometry = {
      name,
      preloadLine: made.preloadLine,
      aabbMin: piece.grid.aabbMin,
      aabbMax: piece.grid.aabbMax,
      made: `${silhouette.models.length} model(s), grid ${piece.grid.size.join("×")}, ${material.name}`,
    };
    this.silhouettes.set(key, geometry);
    return geometry;
  }

  /**
   * An actor of the mod made from `gameActor` (core/patcher/npcActorPack.ts), once per game actor and change: it lists
   * the parameter file of a banana giver or of a scene (`listed`: which one), leaves out some of the game actor's sub-actors, has a silhouette of the mod, or
   * several of these. Returns its name.
   */
  private modActor(gameActor: string, parameterFile: NpcParameterFile | null, changes: ActorChanges, listed: string = BANANA_GIVER_MARK): string {
    const actorName = this.modActorName(gameActor, parameterFile === null ? null : listed, changes);
    const packPath = actorPackGamePath(actorName);
    if (!this.newFiles.has(packPath)) {
      const shape = changes.silhouette === null ? null : this.silhouetteGeometry(gameActor, changes.silhouette);
      const actor = makeNpcActorFiles(this.source, {
        gameActor,
        actorName,
        parameterFile,
        withoutSubActors: [...new Set(changes.withoutSubActors)],
        silhouette:
          shape === null || changes.silhouette === null
            ? undefined
            : { geometry: shape.name, aabbMin: shape.aabbMin, aabbMax: shape.aabbMax, follow: changes.silhouette.follow ?? "place", materialId: changes.silhouette.materialId, eyes: changes.silhouette.eyes, animations: changes.silhouette.animations, eyesAt: changes.silhouette.eyesAt, colour: changes.silhouette.materials?.[changes.silhouette.models[0] ?? ""], bodyLook: changes.silhouette.bodyLook },
      });
      for (const [gamePath, data] of actor.files) {
        this.newFiles.set(gamePath, data);
      }
      for (const [gamePath, template] of actor.sizeTemplates) {
        this.sizeTemplates.set(gamePath, template);
      }
      for (const [member, template] of actor.packMemberTemplates) {
        this.packMemberTemplates.set(member, template);
      }
      this.actorPreloads.set(actorName, [...actor.preloadPaths, ...(shape === null ? [] : [shape.preloadLine])]);
    }
    return actorName;
  }

  /**
   * The preload lines of a banana giver, in each scenario that has it, as in the tests that worked in the game: its
   * dialogue (named as the game's preload lists name dialogues, ".dev.bfevfl") and its parameter file (its actor: see
   * `actorPreloads`).
   */
  private preloadBananaGiver(map: string, giverId: string, files: BananaGiverFiles): void {
    this.preloadInScenariosOf(map, giverId, [
      `Event/EventFlow/${files.dialogue}.dev.bfevfl`,
      parameterFileGamePath(files.parameterFile),
    ]);
  }

  /** Preload lines added in each scenario of `map` that has the object `id`. */
  private preloadInScenariosOf(map: string, id: string, lines: readonly string[]): void {
    this.map(map).scenarios.forEach((scenario, position) => {
      if (listOf(scenario, "ObjectList")?.items.some((item) => objectIdOf(item) === id) === true) {
        const key = `${map}_${position + 1}`;
        this.preloadAdditions.set(key, [...(this.preloadAdditions.get(key) ?? []), ...lines]);
      }
    });
  }

  /**
   * The message whose settings a character's new line takes, and its message file: the one the patch names; else the
   * character's own line of that kind (a character of the map); else a line of that kind in the map it goes to (a
   * character of another map, or one that now talks another way: a balloon NPC given a conversation).
   */
  private messageModelOf(
    operation: AddTalkingNpcOperation,
    fromMap: string,
    named: string | null,
    talk: "balloon" | "message",
  ): { group: string; label: string } {
    const prefix = `StageMsg/${operation.map}/`;
    if (named !== null) {
      return { group: this.findMessageGroup(prefix, named), label: named };
    }
    const ending = talk === "message" ? "_TalkMessage" : "_TalkBalloon";
    if (fromMap === operation.map) {
      const own = `${operation.copyOf}${ending}`;
      const group = this.findMessageGroupOrNull(prefix, own);
      if (group !== null) {
        return { group, label: own };
      }
    }
    return this.findMessageModel(operation.map, ending);
  }

  /**
   * A message of the map's message files whose label ends with `ending` (a balloon, a conversation), and its group.
   * The simple NPCs' file (`SimpleNpcEvent`) first: the event files of a balloon and of a conversation read their lines
   * there (seen in game: a conversation put in `NpcCrankyKong`, the first file with one, said
   * "LabelNotFound"; a monkey whose model was in `SimpleNpcEvent`, talked).
   */
  private findMessageModel(map: string, ending: string): { group: string; label: string } {
    const [archive] = this.messageArchives();
    if (archive === undefined) {
      throw new Error("the game has no message archive (Mals/...).");
    }
    const prefix = `StageMsg/${map}/`;
    const simple = `${prefix}${SIMPLE_NPC_MESSAGES}.msbt`;
    const members = [...this.dataFiles.members(archive)].sort((a, b) => Number(b === simple) - Number(a === simple));
    for (const member of members) {
      if (member.startsWith(prefix) && member.endsWith(".msbt")) {
        const label = [...msbtLabels(readMsbt(this.dataFiles.getRawMember(archive, member))).keys()].sort().find((one) => one.endsWith(ending));
        if (label !== undefined) {
          return { group: member.slice(0, -".msbt".length), label };
        }
      }
    }
    throw new Error(`no character of "${map}" says a line ending with "${ending}": a character of another map cannot talk there.`);
  }

  /** As `findMessageGroup`, null when no file has the label. */
  private findMessageGroupOrNull(prefix: string, label: string): string | null {
    const [archive] = this.messageArchives();
    if (archive === undefined) {
      return null;
    }
    for (const member of this.dataFiles.members(archive)) {
      if (member.startsWith(prefix) && member.endsWith(".msbt") && msbtLabels(readMsbt(this.dataFiles.getRawMember(archive, member))).has(label)) {
        return member.slice(0, -".msbt".length);
      }
    }
    return null;
  }

  /** The message group (path without extension, such as "StageMsg/RaceLevelStage/SimpleNpcEvent") that has `label`. */
  private findMessageGroup(prefix: string, label: string): string {
    const [archive] = this.messageArchives();
    if (archive === undefined) {
      throw new Error("the game has no message archive (Mals/...).");
    }
    for (const member of this.dataFiles.members(archive)) {
      if (member.startsWith(prefix) && member.endsWith(".msbt")) {
        if (msbtLabels(readMsbt(this.dataFiles.getRawMember(archive, member))).has(label)) {
          return member.slice(0, -".msbt".length);
        }
      }
    }
    throw new Error(`no message file in "${prefix}" has the line "${label}": this character cannot be copied with its line.`);
  }

  /**
   * Adds a message to the group in every language (the same text), with the attribute record of `modelLabel`, and
   * gives it the model's attributes in the group's attribute file. Returns the archives changed.
   */
  /**
   * Refuses a code that names something of the game (a number, a name, a button) unless the game's own texts hold the
   * very same: a text of a mod never asks the game for what it does not have. The game's texts are only read for a text
   * with such a code (rare: a line copied from the game).
   */
  private checkNamedCodes(texts: readonly string[]): void {
    const asked = new Set<string>();
    for (const part of texts.flatMap(textParts)) {
      if ("code" in part && part.code !== null && namesGameData(part.code)) {
        asked.add(writtenTextCode(part.code));
      }
    }
    for (const archive of asked.size === 0 ? [] : this.messageArchives()) {
      for (const member of this.dataFiles.members(archive)) {
        if (member.endsWith(".msbt")) {
          for (const code of msbtTextCodes(readMsbt(this.dataFiles.getRawMember(archive, member)))) {
            asked.delete(code);
          }
        }
      }
      if (asked.size === 0) {
        return;
      }
    }
    const [unknown] = asked;
    if (unknown !== undefined) {
      throw new Error(`the code "${unknown}" of a text is not in the game's texts: it cannot be given to the game.`);
    }
  }

  /** Adds a message to every language's archive: `text`, or a character's line (its own text in each language it gives). */
  private addMessageEverywhere(
    messageGroup: string,
    newLabel: string,
    text: string | Pick<NpcLine, "line" | "lines">,
    modelLabel: string,
  ): string[] {
    const archives = this.messageArchives();
    this.checkNamedCodes(typeof text === "string" ? [text] : [text.line, ...Object.values(text.lines ?? {})]);
    for (const archive of archives) {
      const member = `${messageGroup}.msbt`;
      const language = /^Mals\/([A-Za-z]{4})\./.exec(archive)?.[1] ?? "";
      const said = typeof text === "string" ? text : (text.lines?.[language] ?? text.line);
      const message = readMsbt(this.dataFiles.getRawMember(archive, member));
      this.dataFiles.setRawMember(archive, member, writeMsbt(addMsbtMessage(message, newLabel, said, modelLabel)));
    }
    const attributesFile = `Event/MalsAttributesExporterParam/${messageGroup}.ss__MalsAttributesExporterParam.bgyml`;
    const attributes = this.dataFiles.getDocument(attributesFile, null);
    const labels = getAtPath(attributes, ["LabelList"]);
    const modelAttributes = isBymlHash(labels) ? labels.entries.get(modelLabel) : undefined;
    if (!isBymlHash(labels) || modelAttributes === undefined || labels.entries.has(newLabel)) {
      throw new Error(`the text attributes "${attributesFile}" have no "${modelLabel}" to copy, or already have "${newLabel}".`);
    }
    this.dataFiles.setDocument(attributesFile, null, asRoot(setAtPath(attributes, ["LabelList", newLabel], modelAttributes), attributesFile));
    return archives;
  }

  /** The banana list (member and lines) that has a section for `floor`, and where that section starts. */
  private findFloorSection(floor: number): { member: string; items: readonly BymlValue[]; floorLine: number } {
    for (const member of this.dataFiles.members(BANANA_LIST_FILE)) {
      const list = getAtPath(this.dataFiles.getDocument(BANANA_LIST_FILE, member), ["Bananamond"]);
      if (!isBymlArray(list)) {
        continue;
      }
      const floorLine = list.items.findIndex(
        (item) => isBymlHash(item) && item.entries.get("InfoType") === "Floor" && readInt32(item.entries.get("FloorNum")) === floor,
      );
      if (floorLine >= 0) {
        return { member, items: list.items, floorLine };
      }
    }
    throw new Error(`no banana list has a section for floor ${floor}; declare the floor first.`);
  }

  /**
   * A name of a message group whose text settings a new name takes (it has its attributes too): the first whose label
   * ends with `suffix`; null when the game has none for that map.
   */
  private nameModel(messageGroup: string, suffix: string): string | null {
    const attributesFile = `Event/MalsAttributesExporterParam/${messageGroup}.ss__MalsAttributesExporterParam.bgyml`;
    const [archive] = this.messageArchives();
    const member = `${messageGroup}.msbt`;
    if (archive === undefined || !this.source.has(attributesFile) || !this.dataFiles.members(archive).includes(member)) {
      return null;
    }
    const labels = getAtPath(this.dataFiles.getDocument(attributesFile, null), ["LabelList"]);
    const named = msbtLabels(readMsbt(this.dataFiles.getRawMember(archive, member)));
    return isBymlHash(labels) ? ([...labels.entries.keys()].find((label) => label.endsWith(suffix) && named.has(label)) ?? null) : null;
  }

  /** The member of the banana list file that has a line for this banana, and that line. */
  private findBananaEntry(objectId: string): { member: string; entry: BymlHash } {
    for (const member of this.dataFiles.members(BANANA_LIST_FILE)) {
      const list = getAtPath(this.dataFiles.getDocument(BANANA_LIST_FILE, member), ["Bananamond"]);
      const entry = isBymlArray(list)
        ? list.items.find((item) => isBymlHash(item) && item.entries.get("ObjId") === objectId)
        : undefined;
      if (isBymlHash(entry)) {
        return { member, entry };
      }
    }
    throw new Error(
      `the copied object "${objectId}" is not a banana of the game's collection (no banana list has a line for it; scenery ` +
        `bananas such as BananamondDummy have none). Copy a collectable banana instead.`,
    );
  }

  /** The message archive of each language: the most recent "Mals/<language>.Product.<n>.sarc.zs" of the game. */
  private messageArchives(): string[] {
    const archives: string[] = [];
    for (const language of GAME_LANGUAGES) {
      const newest = MESSAGE_ARCHIVE_VERSIONS.map((version) => `Mals/${language}.Product.${version}.sarc.zs`).find(
        (path) => this.source.has(path),
      );
      if (newest !== undefined) {
        archives.push(newest);
      }
    }
    if (archives.length === 0) {
      throw new Error("the game has no message archive (Mals/...).");
    }
    return archives;
  }

  /** See UseEnvironmentProfileOperation: a new profile, the level's Default with the borrowed files of `kinds`. */
  private useEnvironmentProfile(operation: UseEnvironmentProfileOperation): void {
    const pathOf = (environment: string): string => `Env/${environment}.Nin_Ounce_NVN2.genvb.zs`;
    const target = pathOf(operation.environment);
    const from = pathOf(operation.fromEnvironment);
    for (const path of [target, from]) {
      if (!this.source.has(path)) {
        throw new Error(`the game has no environment file "${path}".`);
      }
    }
    const archive = readSarc(this.newFiles.get(target) ?? this.source.readFile(target));
    const borrowed = readSarc(this.source.readFile(from)).files;
    const listName = `${operation.environment.toLowerCase()}.bgenv`;
    const listBytes = archive.files.get(listName);
    if (listBytes === undefined) {
      throw new Error(`${target} has no profile list "${listName}".`);
    }
    const files = new Map(archive.files);
    const own = operation.name.toLowerCase();
    const list = readAamp(listBytes);
    // The borrowed profile's files, as its own list names them (its name's capitals ignored: "DesertLevel01Black").
    const borrowedList = borrowed.get(`${operation.fromEnvironment.toLowerCase()}.bgenv`);
    const borrowedFiles = borrowedList === undefined ? undefined : environmentProfileFiles(readAamp(borrowedList), operation.profile);
    const borrowedDefault = borrowedList === undefined ? undefined : environmentProfileFiles(readAamp(borrowedList), "Default");
    if (borrowedFiles === undefined) {
      throw new Error(`${from} has no profile "${operation.profile}".`);
    }
    // By default, the files the profile has of its own (not its level's Default ones) that this level's Default has too.
    // With settings changed: their files too (the profile may share its level's Default ones).
    // The level's own colour grading: its Default profile's file, in this archive.
    const levelGrading = operation.levelGrading === true ? this.levelGrading(files, list, target) : null;
    const changedKinds = Object.keys(operation.settings ?? {}).filter(
      (kind) => (borrowedFiles.has(kind) || (levelGrading !== null && kind === LEVEL_GRADING_KIND)) && environmentKinds(list).includes(kind),
    );
    const chosenKinds =
      operation.kinds ??
      [
        ...new Set([
          ...[...borrowedFiles].filter(([kind, file]) => borrowedDefault?.get(kind) !== file && environmentKinds(list).includes(kind)).map(([kind]) => kind),
          ...changedKinds,
        ]),
      ];
    // Without the glow: the bloom file is the black desert's, whatever the profile borrowed.
    const glowless = operation.noGlow === true ? this.glowlessBloom() : null;
    const withBloom = glowless === null || chosenKinds.includes(NO_GLOW_BLOOM.kind) ? chosenKinds : [...chosenKinds, NO_GLOW_BLOOM.kind];
    const kinds = levelGrading === null || withBloom.includes(LEVEL_GRADING_KIND) ? withBloom : [...withBloom, LEVEL_GRADING_KIND];
    const added = withEnvironmentProfile(list, operation.name, kinds, (kind) => {
      if (glowless !== null && kind === NO_GLOW_BLOOM.kind) {
        files.set(`${own}.${kind}`, glowless);
        return `${own}.${kind}`;
      }
      const file = borrowedFiles.get(kind);
      const data = levelGrading !== null && kind === LEVEL_GRADING_KIND ? levelGrading : file === undefined ? undefined : borrowed.get(file);
      if (data === undefined) {
        throw new Error(`"${operation.profile}" of ${from} has no ".${kind}" file.`);
      }
      // Settings changed: in the borrowed file's copy, the game's file untouched.
      const changed = operation.settings?.[kind];
      const values = changed === undefined ? undefined : new Map(Object.entries(changed).map(([hash, value]) => [Number.parseInt(hash, 16), value] as const));
      files.set(`${own}.${kind}`, values === undefined ? data : writeAamp(withAampValues(readAamp(data), values)));
      return `${own}.${kind}`;
    });
    for (const kind of Object.keys(operation.settings ?? {})) {
      if (!kinds.includes(kind)) {
        throw new Error(`the mood changes settings of its ".${kind}" file, but does not borrow that file (it borrows ${kinds.join(", ")}).`);
      }
    }
    files.set(listName, writeAamp(added));
    this.newFiles.set(target, writeSarc(files, archive.hashMultiplier));
    const changedCount = Object.values(operation.settings ?? {}).reduce((count, values) => count + Object.keys(values).length, 0);
    this.report.push(
      `${target}: profile ${operation.name} added, ${operation.profile} of ${operation.fromEnvironment} for ${kinds.join(", ")}${changedCount === 0 ? "" : `, ${changedCount} setting(s) changed`}${glowless === null ? "" : ", without the glow"}${levelGrading === null ? "" : ", the level's own colour grading"}.`,
    );
  }

  /** See UseEnvEffectOperation: the level's scenes load the effect, nothing of theirs taken away. */
  private useEnvEffect(operation: UseEnvEffectOperation): void {
    const effectFile = `Effect/${operation.effect}.Nin_Ounce_NVN2.esetb.byml.zs`;
    if (!this.source.has(effectFile)) {
      throw new Error(`the game has no ambient effect "${operation.effect}" (no "${effectFile}").`);
    }
    const member = `Component/Effect/${operation.effect}.al__Actor__EffectParam.bgyml`;
    const setting = `Work/Component/Effect/${operation.effect}.al__Actor__EffectParam.gyml`;
    const numbers = [...this.selectedPositions(operation.map, "all")].sort((a, b) => a - b).map((position) => position + 1);
    const packs = numbers
      .map((number) => `Pack/SceneParam/${operation.map}Scenario${String(number).padStart(2, "0")}.pack.zs`)
      .filter((pack) => this.source.has(pack));
    if (packs.length === 0) {
      throw new Error(`the game has no scene settings for "${operation.map}" (Pack/SceneParam/${operation.map}ScenarioNN.pack).`);
    }
    for (const pack of packs) {
      const archive = readSarc(this.newFiles.get(pack) ?? this.source.readFile(pack));
      const files = new Map(archive.files);
      const settingsName = [...files.keys()].find((name) => /^Stage\/Component\/EnvironmentalEffectSettings\/.+\.bgyml$/.test(name));
      const settingsData = settingsName === undefined ? undefined : files.get(settingsName);
      if (settingsName === undefined || settingsData === undefined) {
        throw new Error(`${pack} has no ambient effect settings (Stage/Component/EnvironmentalEffectSettings/…).`);
      }
      const document = readByml(settingsData);
      const root = document.root ?? undefined;
      const used = isBymlHash(root) ? root.entries.get("UsedSettings") : undefined;
      if (!isBymlHash(root) || (used !== undefined && !isBymlArray(used))) {
        throw new Error(`${pack}: its ambient effect settings are not as expected.`);
      }
      const items = used === undefined ? [] : used.items;
      if (!items.includes(setting)) {
        const entries = new Map(root.entries);
        entries.set("UsedSettings", { kind: "array", items: [...items, setting] });
        files.set(settingsName, writeByml({ kind: "hash", entries }, { endianness: document.endianness, version: document.version }));
      }
      if (!files.has(member)) {
        files.set(member, effectParamLike(files, operation.effect, pack));
      }
      this.newFiles.set(pack, writeSarc(files, archive.hashMultiplier));
    }
    for (const number of numbers) {
      const key = `${operation.map}_${number}`;
      this.preloadAdditions.set(key, [...(this.preloadAdditions.get(key) ?? []), member]);
    }
    this.report.push(`${operation.map}: ambient effect ${operation.effect} loaded (${packs.length} scene setting(s)).`);
  }

  /** See AddVoxelNpcShapeOperation: the usual holder of shapes with one more, and its geometry preloaded with it. */
  private addVoxelNpcShape(operation: AddVoxelNpcShapeOperation): void {
    if (this.forPreview) {
      // Data files only: nothing the preview shows.
      return;
    }
    const withNewFiles: GameFileSource = {
      has: (path) => this.newFiles.has(path) || this.source.has(path),
      readFile: (path) => this.newFiles.get(path) ?? this.source.readFile(path),
    };
    const made = makeVoxelNpcShapeFiles(withNewFiles, operation.shape);
    if (made.pack === null) {
      this.report.push(`${made.packPath}: ${operation.shape} is already there.`);
      return;
    }
    this.newFiles.set(made.packPath, made.pack);
    this.packMemberTemplates.set(made.member, made.roomTemplate);
    const lists = preloadListsWithoutShape(this.source, made.preloadLine);
    for (const list of lists) {
      this.preloadAdditions.set(list, [...(this.preloadAdditions.get(list) ?? []), made.preloadLine]);
    }
    this.report.push(`${made.packPath}: shape ${operation.shape} added (geometry added to ${lists.length} preload list(s)).`);
  }

  /** A level's own colour grading: the ".baglccr" file of its Default profile (`files`: its environment archive). */
  private levelGrading(files: ReadonlyMap<string, Uint8Array>, list: ReturnType<typeof readAamp>, path: string): Uint8Array {
    const file = environmentProfileFiles(list, "Default")?.get(LEVEL_GRADING_KIND);
    const data = file === undefined ? undefined : files.get(file);
    if (data === undefined) {
      throw new Error(`"Default" of ${path} has no ".${LEVEL_GRADING_KIND}" file (its colour grading).`);
    }
    return data;
  }

  /** The bloom file without glow (`NO_GLOW_BLOOM`), read from the game. */
  private glowlessBloom(): Uint8Array {
    const path = `Env/${NO_GLOW_BLOOM.environment}.Nin_Ounce_NVN2.genvb.zs`;
    if (!this.source.has(path)) {
      throw new Error(`the game has no environment file "${path}" (its bloom takes the glow away).`);
    }
    const archive = readSarc(this.source.readFile(path)).files;
    const listBytes = archive.get(`${NO_GLOW_BLOOM.environment.toLowerCase()}.bgenv`);
    const file = listBytes === undefined ? undefined : environmentProfileFiles(readAamp(listBytes), NO_GLOW_BLOOM.profile)?.get(NO_GLOW_BLOOM.kind);
    const data = file === undefined ? undefined : archive.get(file);
    if (data === undefined) {
      throw new Error(`"${NO_GLOW_BLOOM.profile}" of ${path} has no ".${NO_GLOW_BLOOM.kind}" file.`);
    }
    return data;
  }

  private addPreloadEntries(operation: AddPreloadEntriesOperation): void {
    for (const entry of operation.entries) {
      const exists = [entry, `${entry}.zs`].some((path) => this.source.has(path) || this.newFiles.has(path));
      if (!exists) {
        throw new Error(`the preload entry "${entry}" is not a file of the game or of this patch.`);
      }
    }
    const numbers = [...this.selectedPositions(operation.map, operation.scenarios)].map((position) => position + 1);
    for (const number of numbers) {
      const key = `${operation.map}_${number}`;
      this.preloadAdditions.set(key, [...(this.preloadAdditions.get(key) ?? []), ...operation.entries]);
    }
    this.report.push(`${operation.map}: ${operation.entries.length} preload line(s) added (${describeScenarios(numbers)}).`);
  }

  /** Finds an object in scenario `fromScenario` (a number from 1), or in the first scenario that has it when null. */
  private findObject(stageName: string, fromScenario: number | null, listName: string, objectId: string): BymlHash {
    const searched =
      fromScenario === null ? this.selectedPositions(stageName, "all") : this.selectedPositions(stageName, [fromScenario]);
    for (const [position, scenario] of this.map(stageName).scenarios.entries()) {
      if (!searched.has(position)) {
        continue;
      }
      const found = listOf(scenario, listName)?.items.find((item) => objectIdOf(item) === objectId);
      if (isBymlHash(found)) {
        return found;
      }
    }
    throw new Error(`map "${stageName}" has no object with Id "${objectId}" in its list "${listName}".`);
  }

  /**
   * Gives a copied object, and every object in its links, new identifiers computed from `seed`, and points their
   * "PlacementFileName" to the map that receives them. A link at Links.<name>[<position>] gets its seed from
   * `linkIdSeeds`, or else "<seed>/<name><position>", the same rule as the old prototype, so a patch can rebuild its
   * exact identifiers. In a copy from another map, a linked object that an earlier copy already copied is replaced by
   * that copy.
   */
  private renewIdentifiers(
    object: BymlHash,
    seed: string,
    operation: CopyObjectOperation,
    path: FieldPath,
    renewal: Renewal,
  ): BymlHash {
    const originalId = objectIdOf(object);
    // A linked object copied earlier from the same map is linked again, unless the operation names it in its
    // linkIdSeeds: then it is a copy of its own (two barrels copied from one cannon each have their target and landing).
    if (path.length > 0 && originalId !== undefined && operation.fromMap !== operation.toMap && !renewal.linkIdSeeds.has(path.join("."))) {
      const earlier = this.copiedNodes.get(`${operation.fromMap}\n${originalId}`);
      if (earlier !== undefined) {
        renewal.reused.add(earlier);
        return earlier;
      }
    }
    const toMap = operation.toMap;
    const entries = new Map(object.entries);
    if (originalId !== undefined) {
      const newId = computeUuid5(this.idNamespace, `${seed}/id`);
      entries.set("Id", newId);
      if (!renewal.seedsByOriginal.has(originalId)) {
        renewal.seedsByOriginal.set(originalId, seed);
      }
      // Met again (linked at another place): already counted once.
      if (!renewal.renewed.some((renewed) => renewed.newId === newId)) {
        renewal.renewed.push({ originalId, newId, original: object });
      }
    }
    if (typeof entries.get("Guid") === "string") {
      const guid = computeUuid5(this.idNamespace, `${seed}/guid`);
      entries.set("Guid", guid);
      if (entries.has("PreviousIds")) {
        entries.set("PreviousIds", { kind: "array", items: [guid] });
      }
    }
    const guidUInt64 = freshGuidUInt64(entries, this.idNamespace, seed);
    if (guidUInt64 !== undefined) {
      entries.set("GuidUInt64", guidUInt64);
    }
    if (typeof entries.get("PlacementFileName") === "string") {
      entries.set("PlacementFileName", toMap);
    }
    const links = entries.get("Links");
    if (isBymlHash(links)) {
      const renewedLinks = new Map<string, BymlValue>();
      for (const [linkName, targets] of links.entries) {
        renewedLinks.set(
          linkName,
          isBymlArray(targets)
            ? {
                kind: "array",
                items: targets.items.map((target, position) => {
                  if (!isBymlHash(target)) {
                    return target;
                  }
                  const linkPath = [...path, "Links", linkName, position];
                  const linkText = linkPath.join(".");
                  const explicitSeed = renewal.linkIdSeeds.get(linkText);
                  if (explicitSeed !== undefined) {
                    renewal.usedLinkSeeds.add(linkText);
                  }
                  const targetId = objectIdOf(target);
                  const seedMetBefore = targetId === undefined ? undefined : renewal.seedsByOriginal.get(targetId);
                  return this.renewIdentifiers(
                    target,
                    explicitSeed ?? seedMetBefore ?? `${seed}/${linkName}${position}`,
                    operation,
                    linkPath,
                    renewal,
                  );
                }),
              }
            : targets,
        );
      }
      entries.set("Links", { kind: "hash", entries: renewedLinks });
    }
    renewRail(entries, seed, this.idNamespace, toMap);
    return { kind: "hash", entries };
  }
}

/**
 * A rail held by a copied object (its "Nodes" and "Edges", such as a water flow's "WaterFlowGraphRail"): each node and
 * edge gets new identifiers from `seed` ("<seed>/node<i>", "<seed>/edge<i>"), and each edge's "From" and "To" name its
 * nodes' new Guids, so that the copy's rail is its own and not the original's.
 */
function renewRail(entries: Map<string, BymlValue>, seed: string, idNamespace: string, toMap: string): void {
  const nodes = entries.get("Nodes");
  const edges = entries.get("Edges");
  if (!isBymlArray(nodes) || !isBymlArray(edges)) {
    return;
  }
  const newNames = new Map<string, string>();
  const renewed = (item: BymlValue, name: string): BymlValue => {
    if (!isBymlHash(item)) {
      return item;
    }
    const fields = new Map(item.entries);
    const id = fields.get("Id");
    if (typeof id === "string") {
      const newId = computeUuid5(idNamespace, `${seed}/${name}/id`);
      newNames.set(id, newId);
      fields.set("Id", newId);
    }
    const guid = fields.get("Guid");
    if (typeof guid === "string") {
      const newGuid = computeUuid5(idNamespace, `${seed}/${name}/guid`);
      newNames.set(guid, newGuid);
      fields.set("Guid", newGuid);
      if (fields.has("PreviousIds")) {
        fields.set("PreviousIds", { kind: "array", items: [newGuid] });
      }
    }
    if (typeof fields.get("PlacementFileName") === "string") {
      fields.set("PlacementFileName", toMap);
    }
    return { kind: "hash", entries: fields };
  };
  entries.set("Nodes", { kind: "array", items: nodes.items.map((node, index) => renewed(node, `node${index}`)) });
  entries.set(
    "Edges",
    {
      kind: "array",
      items: edges.items.map((edge, index) => {
        const made = renewed(edge, `edge${index}`);
        if (!isBymlHash(made)) {
          return made;
        }
        const fields = new Map(made.entries);
        for (const end of ["From", "To"]) {
          const name = fields.get(end);
          if (typeof name === "string" && newNames.has(name)) {
            fields.set(end, newNames.get(name) ?? name);
          }
        }
        return { kind: "hash", entries: fields };
      }),
    },
  );
}

/** When `node` holds a rail: its nodes changed by `turnNode` and its edges' control points by `point`, into `entries`. */
function railChanged(node: BymlHash, entries: Map<string, BymlValue>, point: (at: Vector3) => Vector3, turnNode: (node: BymlHash) => BymlHash): void {
  const nodes = node.entries.get("Nodes");
  const edges = node.entries.get("Edges");
  if (!isBymlArray(nodes) || !isBymlArray(edges)) {
    return;
  }
  entries.set("Nodes", { kind: "array", items: nodes.items.map((item) => (isBymlHash(item) ? turnNode(item) : item)) });
  entries.set("Edges", {
    kind: "array",
    items: edges.items.map((edge) => {
      const controls = isBymlHash(edge) ? edge.entries.get("ControlPoints") : undefined;
      if (!isBymlHash(edge) || !isBymlArray(controls)) {
        return edge;
      }
      const fields = new Map(edge.entries);
      fields.set("ControlPoints", {
        kind: "array",
        items: controls.items.map((control) => {
          const at = isBymlHash(control) ? pointOf(control) : undefined;
          return at === undefined ? control : vectorValue(point(at));
        }),
      });
      return { kind: "hash", entries: fields };
    }),
  });
}

/**
 * The copy with the rail at `railPath` (a link path) on `points`: its nodes, in their order, and each edge's two control
 * points on its two ends. Refused when the rail has another number of nodes, or an edge is not straight (two control
 * points).
 */
function withRailPoints(copy: BymlHash, railPath: string, points: readonly Vector3[]): BymlHash {
  const parts = railPath.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part));
  const rail = getAtPath(copy, parts);
  const nodes = isBymlHash(rail) ? rail.entries.get("Nodes") : undefined;
  const edges = isBymlHash(rail) ? rail.entries.get("Edges") : undefined;
  if (!isBymlHash(rail) || !isBymlArray(nodes) || !isBymlArray(edges)) {
    throw new Error(`railPoints names "${railPath}", but the copied object has no rail there (no "Nodes" and "Edges").`);
  }
  if (nodes.items.length !== points.length) {
    throw new Error(`railPoints gives ${points.length} points to the rail "${railPath}", which has ${nodes.items.length} nodes.`);
  }
  const pointByName = new Map<string, Vector3>();
  const placedNodes = nodes.items.map((node, index) => {
    if (!isBymlHash(node)) {
      return node;
    }
    const point = points[index] ?? [0, 0, 0];
    for (const key of ["Guid", "Id"]) {
      const name = node.entries.get(key);
      if (typeof name === "string") {
        pointByName.set(name, point);
      }
    }
    return { kind: "hash", entries: new Map([...node.entries, ["Translate", vectorValue(point)]]) } satisfies BymlHash;
  });
  const placedEdges = edges.items.map((edge, index) => {
    const controls = isBymlHash(edge) ? edge.entries.get("ControlPoints") : undefined;
    if (!isBymlHash(edge) || !isBymlArray(controls) || controls.items.length !== 2) {
      throw new Error(`railPoints: the edge ${index} of the rail "${railPath}" is not a straight one (two control points).`);
    }
    const ends = ["From", "To"].map((end) => {
      const name = edge.entries.get(end);
      return typeof name === "string" ? pointByName.get(name) : undefined;
    });
    if (ends[0] === undefined || ends[1] === undefined) {
      throw new Error(`railPoints: the edge ${index} of the rail "${railPath}" does not join two of its nodes.`);
    }
    return { kind: "hash", entries: new Map([...edge.entries, ["ControlPoints", { kind: "array", items: [vectorValue(ends[0]), vectorValue(ends[1])] }]]) } satisfies BymlHash;
  });
  const placedRail: BymlHash = {
    kind: "hash",
    entries: new Map([...rail.entries, ["Nodes", { kind: "array", items: placedNodes }], ["Edges", { kind: "array", items: placedEdges }]]),
  };
  return asHash(setAtPath(copy, parts, placedRail));
}

/** The point { X, Y, Z } of three 32-bit floats `value` is, if it is one. */
function pointOf(value: BymlHash): Vector3 | undefined {
  const axes = ["X", "Y", "Z"].map((axis) => {
    const component = value.entries.get(axis);
    return isBymlScalarValue(component) && component.typeCode === BymlTypeCode.float32
      ? new DataView(component.bytes.buffer, component.bytes.byteOffset, 4).getFloat32(0, true)
      : undefined;
  });
  return axes.every((axis) => axis !== undefined) ? (axes as unknown as Vector3) : undefined;
}

/**
 * Applies a patch. `installed` gives the user's recomp and game versions, to compare with the patch's; pass null when
 * there is no installation to compare with (for example in tests on invented maps).
 */
export function applyBnzonPatch(
  patch: BnzonPatch,
  source: GameFileSource,
  installed: InstalledVersions | null = null,
  assets: ReadonlyMap<string, Uint8Array> = new Map(),
  options: ApplyOptions = { forPreview: false },
): PatchResult {
  return new PatchSession(source, patch.idNamespace, assets, options.forPreview).applyPatch(patch, installed);
}

/**
 * An ambient effect's EffectParam member ("Component/Effect/<effect>.al__Actor__EffectParam.bgyml", only its "Name" in
 * the game), written as the scene settings' own effect member is (same BYML version and byte order).
 */
function effectParamLike(files: ReadonlyMap<string, Uint8Array>, effect: string, pack: string): Uint8Array {
  const model = [...files].find(([name]) => /^Component\/Effect\/.+\.al__Actor__EffectParam\.bgyml$/.test(name));
  const document = model === undefined ? undefined : readByml(model[1]);
  const root = document?.root ?? undefined;
  if (document === undefined || !isBymlHash(root) || typeof root.entries.get("Name") !== "string") {
    throw new Error(`${pack} has no ambient effect of its own to model "${effect}" on.`);
  }
  const entries = new Map(root.entries);
  entries.set("Name", effect);
  return writeByml({ kind: "hash", entries }, { endianness: document.endianness, version: document.version });
}

/** The colour grading file a mood with `levelGrading` takes from its level (brightness, contrast, saturation). */
const LEVEL_GRADING_KIND = "baglccr";
