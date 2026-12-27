/**
 * Answers what the page asks of the game: its maps, its models, its materials, its characters and its texts.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { type PatchFile, readPatchFile } from "../../core/bnzon/readPatchFile.ts";
import { isJsonObject, type JsonValue } from "../../core/formats/json.ts";
import { nsoDataSegment } from "../../core/formats/nsoProgram.ts";
import { requireJsonList, requireJsonObject } from "../../core/formats/readJson.ts";
import { findWaitLists } from "../../core/game/npcWaitLists.ts";
import { TEXTURE_LEVEL } from "../textureCache.ts";
import { readDecorArea, readPreviewJobs } from "../viewer/bake/readPreviewJobs.ts";
import { PIECE_CELL_SIZES } from "../viewer/blocks/pieceCells.ts";
import type { ResourceOwner } from "../viewer/gameMap/captureResourceTypes.ts";
import type { HeightRange } from "../viewer/gameMap/sublayers.ts";
import type { ShapeRequest } from "../viewer/gameModels/modelTypes.ts";
import type { WaitLists } from "../viewer/gameModels/npcAnimations.ts";
import { TEXTURE_NAME_PATTERN } from "../viewer/materials/gameTextures.ts";
import { GAME_NAME_KINDS } from "../viewer/texts/gameNameKinds.ts";
import { isChosenFile } from "./modFiles.ts";
import { requireGame, viewerStatus } from "./openGame.ts";
import { onRequest } from "./requests.ts";
import { readElementId, readName, readScenario, readWholeNumber } from "./requestValues.ts";

/** In characters. No patch made by the editor is this long. */
const LONGEST_PATCH = 20_000_000;
const LONGEST_TEXT = 256;
const MOST_CAPTURED = 10_000;
const MOST_SHAPES = 500;
/** The scenario of an asset. It is 0 for an asset that comes from no scenario. */
const ASSET_SCENARIOS = [0, 99] as const;
/** The levels of detail of a model: 0 is the most detailed. */
const MODEL_LEVELS = [0, 8] as const;
/** The values that "WaitAnim" can have for a character. */
const WAIT_NUMBERS = [-1, 1000] as const;

export function answerGameRequests(): void {
  answerMapRequests();
  answerShapeRequests();
  answerMaterialRequests();
  answerCharacterRequests();
}

// ---------- The maps ----------

function answerMapRequests(): void {
  onRequest("status", () => viewerStatus());
  onRequest("worlds", () => requireGame().session.library.worlds());
  onRequest("sublayers", (_request, stage, scenario) => requireGame().session.library.sublayersOf(readMap(stage), readScenario(scenario)));
  onRequest("openScene", (_request, request) => {
    const { stage, scenario, patchPath, patchText } = requireJsonObject(request, "The request", "an object");
    return requireGame().session.openMap(readMap(stage), readScenario(scenario), readShownMod(patchPath, patchText)).scene;
  });
  onRequest("sinkholes", () => requireGame().session.map.sinkholes);
  onRequest("voxelFields", (_request, heights) => requireGame().session.voxelFields(readHeights(heights)));
  onRequest("modifierTerrain", () => requireGame().session.map.modifierTerrain());
  onRequest("captureResources", (_request, owners) => requireGame().session.map.captureResources(readOwners(owners)));
  onRequest("scenePalettes", (_request, stage, scenario) => requireGame().session.materials.paletteKeysOf(readName(stage, "a map"), readScenario(scenario)));
  onRequest("decorUnder", (_request, stage, scenario, area) => requireGame().session.materials.decorUnder(
    readName(stage, "a map"),
    readScenario(scenario),
    readDecorArea(area),
  ));
}

/** One of the maps of the game. */
function readMap(value: JsonValue | undefined): string {
  const stage = viewerStatus().stages.find((name) => name === value);
  if (stage === undefined) {
    throw new Error("This map is not one of the game's maps.");
  }
  return stage;
}

/** The mod to show in the map: its text when it comes from Create, or its file when the user chose one. */
function readShownMod(path: JsonValue | undefined, text: JsonValue | undefined): PatchFile | null {
  if (typeof text === "string") {
    if (text.length > LONGEST_PATCH) {
      throw new Error("This mod is too long.");
    }
    return { patch: parseBnzon(text), assets: new Map() };
  }
  if (path === null || path === undefined) {
    return null;
  }
  if (typeof path !== "string" || !isChosenFile(path)) {
    throw new Error("This patch file was not chosen in the dialog.");
  }
  return readPatchFile(path);
}

/** The heights of a sublayer. Null for the whole map. */
function readHeights(value: JsonValue | undefined): HeightRange | null {
  const { bottom, top } = isJsonObject(value) ? value : {};
  return typeof bottom === "number" && typeof top === "number" && Number.isFinite(bottom) && Number.isFinite(top) ? { bottom, top } : null;
}

function readOwners(value: JsonValue | undefined): ResourceOwner[] {
  const owners = requireJsonList(value, "The elements to capture", "a list");
  if (owners.length > MOST_CAPTURED) {
    throw new Error(`Too many elements to capture (${MOST_CAPTURED} at most).`);
  }
  return owners.map((owner) => {
    const { id, unitName, modelName, pieceGeometry } = requireJsonObject(owner, "An element to capture", "an object");
    return {
      id: readShortText(id),
      unitName: readShortText(unitName),
      modelName: modelName === null ? null : readShortText(modelName),
      pieceGeometry: pieceGeometry === null ? null : readShortText(pieceGeometry),
    };
  });
}

function readShortText(value: JsonValue | undefined): string {
  if (typeof value !== "string" || value.length > LONGEST_TEXT) {
    throw new Error("An element to capture has a wrong text.");
  }
  return value;
}

// ---------- The models and the pieces ----------

function answerShapeRequests(): void {
  onRequest("pieceMesh", (_request, piece) => requireGame().session.pieceMesh(readName(piece, "a piece")));
  onRequest("carvedPieceMesh", (_request, id) => requireGame().session.carvedPieceMesh(readElementId(id)));
  onRequest("pieceFileSize", (_request, piece, cellSize) => requireGame().session.library.pieceFileSize(readName(piece, "a piece"), readCellSize(cellSize)));
  onRequest("objectModel", (_request, name, level) => requireGame().session.objectModel(readName(name, "a model"), readWholeNumber(
    level,
    MODEL_LEVELS,
    "a level of detail",
  )));
  onRequest("donkeyKong", () => requireGame().session.donkeyKong());
  onRequest("voxelNpcModel", (_request, actor, stage) => requireGame().session.voxelNpcModel(readName(actor, "a character"), readName(stage, "a map")));
  onRequest("assetShapes", (_request, stage, scenario, elements) => {
    const from = readWholeNumber(scenario, ASSET_SCENARIOS, "a scenario");
    return requireGame().session.assetShapes(readName(stage, "a map"), from, readShapeRequests(elements));
  });
  onRequest("terrainPreview", ({ sender }, jobs) => requireGame().session.terrainPreview(readPreviewJobs(jobs), (share) =>
    sender.send("viewer:bakeProgress", share)));
}

function readCellSize(value: JsonValue | undefined): number {
  const size = PIECE_CELL_SIZES.find((candidate) => candidate === value);
  if (size === undefined) {
    throw new Error("This is not a cell size of the game.");
  }
  return size;
}

function readShapeRequests(value: JsonValue | undefined): ShapeRequest[] {
  const elements = requireJsonList(value, "The elements", "a list");
  if (elements.length > MOST_SHAPES) {
    throw new Error(`Too many elements (${MOST_SHAPES} at most).`);
  }
  return elements.map((element) => {
    const { list, className, unitName, fields } = requireJsonObject(element, "An element", "an object");
    if (typeof list !== "string" || typeof className !== "string" || typeof unitName !== "string") {
      throw new Error("An element must have its list, its class and its name.");
    }
    return { list, className, unitName, fields: requireJsonObject(fields, "The fields of an element", "an object") };
  });
}

// ---------- The materials and the moods ----------

function answerMaterialRequests(): void {
  onRequest("voxelMaterialLook", (_request, material) => requireGame().session.materials.lookOf(readName(material, "a material")));
  onRequest("voxelMaterialSheet", (_request, material) => requireGame().session.materials.sheetOf(readName(material, "a material")));
  onRequest("materialDecor", (_request, material) => requireGame().session.materials.decorOf(readName(material, "a material")));
  onRequest("voxelPalettes", () => requireGame().session.materials.palettes());
  onRequest("edibleMaterials", () => requireGame().session.materials.edible());
  onRequest("environmentMoods", () => requireGame().session.library.environmentMoods());
  onRequest("moodValues", (_request, environment, profile) => requireGame().session.library.moodValues(
    readName(environment, "a level"),
    readName(profile, "a mood"),
  ));
  onRequest("voxelPackedTexture", (_request, name) => {
    const texture = readTexture(name);
    return orNull(() => requireGame().session.materials.packedTexture(texture, TEXTURE_LEVEL));
  });
  onRequest("colorTexture", (_request, name) => {
    const texture = readTexture(name);
    const { textures, session } = requireGame();
    return orNull(() => textures.get(texture, () => session.materials.colorTexture(texture, TEXTURE_LEVEL)));
  });
}

function readTexture(value: JsonValue | undefined): string {
  if (typeof value !== "string" || !TEXTURE_NAME_PATTERN.test(value)) {
    throw new Error("This is not a texture name.");
  }
  return value;
}

/** The page draws a plain colour in the place of a texture that cannot be read. */
function orNull<Texture>(read: () => Texture): Texture | null {
  try {
    return read();
  } catch {
    return null;
  }
}

// ---------- The characters and the names ----------

function answerCharacterRequests(): void {
  onRequest("gameNpc", (_request, unit) => requireGame().session.library.gameNpc(readName(unit, "a character")));
  onRequest("npcTexts", (_request, stage, npc) => requireGame().session.library.npcTexts(readName(stage, "a map"), readElementId(npc)));
  onRequest("gameNameTexts", (_request, stage, id, field) => {
    const kind = GAME_NAME_KINDS.find((candidate) => candidate.field === field);
    if (kind === undefined) {
      throw new Error("This is not a kind of names.");
    }
    return requireGame().session.library.gameNameTexts(readName(stage, "a map"), readElementId(id), kind);
  });
  onRequest("npcPose", (_request, actor, waitAnim, animation) => {
    const request = {
      actor: readName(actor, "a character"),
      waitAnim: waitAnim === null ? null : readWholeNumber(waitAnim, WAIT_NUMBERS, "a wait of a character"),
      animation: animation === null ? null : readName(animation, "an animation"),
    };
    return requireGame().session.library.npcPose(request, gameWaitLists);
  });
}

/** The waits of the game's characters, read once from the program of the game that is open. */
let knownWaitLists: { readonly installFolder: string; readonly lists: WaitLists | null } | null = null;

/** Null when they cannot be read. A character then stands still. */
function gameWaitLists(): WaitLists | null {
  const { installFolder } = requireGame();
  if (knownWaitLists?.installFolder !== installFolder) {
    knownWaitLists = { installFolder, lists: orNull(() => findWaitLists(nsoDataSegment(readFileSync(join(installFolder, "exefs", "main"))))) };
  }
  return knownWaitLists.lists;
}
