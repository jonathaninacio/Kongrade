/**
 * Reads the previews that the window asks for, and checks everything in them.
 *
 * The window is where files made by others are shown. So the program that makes the previews trusts nothing it
 * receives.
 */

import { isJsonObject, type JsonObject, type JsonValue } from "../../../core/formats/json.ts";
import {
  type NumberLimits,
  requireJsonList,
  requireJsonObject,
  requireNameLike,
  requireNumberIn,
  requireOneOf,
  requireThreeNumbers,
} from "../../../core/formats/readJson.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import { ANY_MATERIAL, type DecorArea, RAINFALL_AREA_MODELS, type RainfallPaint } from "../../../core/voxel/rain/rainfallAreas.ts";
import { readSolidShape } from "../../../core/voxel/solids/readSolidShape.ts";
import { SOLID_EFFECTS, SOLID_FORMS } from "../../../core/voxel/solids/solidTypes.ts";
import { DIG_DEPTH_MAX, MATERIAL_SLOT, PIECE_CELL_SIZES } from "../blocks/pieceCells.ts";
import { MODEL_ELEMENTS_MAX } from "../document/importedModel.ts";
import type { PreviewJob, PreviewSolid } from "./previewJobs.ts";

const MOST_JOBS = 512;
const MOST_RAINS = 256;
const MOST_SOLIDS = 256;
const MOST_MATERIALS = 16;
/** For one element of a model, in characters. */
const LONGEST_TRIANGLES = 200_000_000;

/** In metres. */
const PLACES: NumberLimits = [-1e6, 1e6];
/** In degrees. */
const TURNS: NumberLimits = [-720, 720];
const STRETCHES: NumberLimits = [-1000, 1000];
const SOLID_SIZES: NumberLimits = [0.01, 10_000];
/** The lengths of a rain, in metres. */
const RAIN_LENGTHS: NumberLimits = [0, 100];
/** Drops that are closer than this would be millions, too many for a preview. */
const DROP_SPACES: NumberLimits = [0.1, 100];
const SLOPES: NumberLimits = [0, 180];

const MATERIAL_NAME = /^[A-Za-z0-9]{1,32}_Type_\d{2}$/;
const ELEMENT_ID = /^[\w-]{1,64}$/;
const PIECE_NAME = /^[0-9A-Za-z_]{1,96}$/;
const SEED = /^[\w./-]{1,200}$/;

export function readPreviewJobs(value: JsonValue | undefined): PreviewJob[] {
  return requireShortList(value, "The preview's jobs", [0, MOST_JOBS]).map((job, index) => readJob(job, `job ${index}`));
}

/** The area where the window wants to know the plants and the stones of the game. */
export function readDecorArea(value: JsonValue | undefined, where = "area"): DecorArea {
  const area = requireJsonObject(value, where, "an object");
  return { model: requireOneOf(RAINFALL_AREA_MODELS, area["model"], `${where}.model`), ...readAreaPlace(area, where) };
}

function readJob(value: JsonValue, where: string): PreviewJob {
  const job = requireJsonObject(value, where, "an object");
  const rainfalls = requireShortList(job["rainfalls"], `${where}.rainfalls`, [0, MOST_RAINS]);
  const read = {
    placementId: requireNameLike(job["placementId"], `${where}.placementId`, ELEMENT_ID),
    piece: requireNameLike(job["piece"], `${where}.piece`, PIECE_NAME),
    placement: readPlacement(job["placement"], `${where}.placement`),
    cellSize: readCellSize(job["cellSize"], `${where}.cellSize`),
    materials: readMaterials(job["materials"], `${where}.materials`),
    rainfalls: rainfalls.map((rain, index) => readRain(rain, `${where}.rainfalls[${index}]`)),
  };
  if (job["solids"] === undefined) {
    return read;
  }
  if (read.cellSize === null) {
    throw new Error(`${where}.cellSize must be given for a piece made of solids.`);
  }
  const solids = requireShortList(job["solids"], `${where}.solids`, [1, MOST_SOLIDS]);
  return { ...read, solids: solids.map((solid, index) => readSolid(solid, `${where}.solids[${index}]`)) };
}

function requireShortList(value: JsonValue | undefined, where: string, [fewest, most]: NumberLimits): readonly JsonValue[] {
  const shape = `a list of ${fewest} to ${most}`;
  const list = requireJsonList(value, where, shape);
  if (list.length < fewest || list.length > most) {
    throw new Error(`${where} must be ${shape}.`);
  }
  return list;
}

function readPlacement(value: JsonValue | undefined, where: string): Placement {
  const placement = requireJsonObject(value, where, "an object");
  return { position: requireThreeNumbers(placement["position"], `${where}.position`, PLACES), ...readTurnAndStretch(placement, where) };
}

function readAreaPlace(area: JsonObject, where: string): Pick<DecorArea, "center" | "rotation" | "scale"> {
  return { center: requireThreeNumbers(area["center"], `${where}.center`, PLACES), ...readTurnAndStretch(area, where) };
}

function readTurnAndStretch({ rotation, scale }: JsonObject, where: string): Pick<Placement, "rotation" | "scale"> {
  return { rotation: requireThreeNumbers(rotation, `${where}.rotation`, TURNS), scale: requireThreeNumbers(scale, `${where}.scale`, STRETCHES) };
}

/** One of the sizes that a voxel can have. Null for a piece that keeps its own. */
function readCellSize(value: JsonValue | undefined, where: string): number | null {
  const size = value === null ? null : PIECE_CELL_SIZES.find((candidate) => candidate === value);
  if (size === undefined) {
    throw new Error(`${where} must be null or one of ${PIECE_CELL_SIZES.join(", ")}.`);
  }
  return size;
}

/** The new material of each material that changes. */
function readMaterials(value: JsonValue | undefined, where: string): Record<string, string> {
  const shape = `an object of at most ${MOST_MATERIALS} material slots`;
  const entries = Object.entries(value === undefined ? {} : requireJsonObject(value, where, shape));
  if (entries.length > MOST_MATERIALS) {
    throw new Error(`${where} must be ${shape}.`);
  }
  return Object.fromEntries(
    entries.map(([slot, material]) => {
      if (!MATERIAL_SLOT.test(slot) || typeof material !== "string" || !MATERIAL_SLOT.test(material)) {
        throw new Error(`${where}.${slot} must be a material slot.`);
      }
      return [slot, material];
    }),
  );
}

function readRain(value: JsonValue, where: string): RainfallPaint {
  const json = requireJsonObject(value, where, "an object");
  const { target, digDepth = 0, slopeLimit } = json;
  const lengthOf = (key: keyof RainfallPaint & string, limits = RAIN_LENGTHS): number => requireNumberIn(json[key], `${where}.${key}`, limits);
  const depth = requireNumberIn(digDepth, `${where}.digDepth`, [0, DIG_DEPTH_MAX]);
  return {
    model: requireOneOf(RAINFALL_AREA_MODELS, json["model"], `${where}.model`),
    ...readAreaPlace(json, where),
    material: requireNameLike(json["material"], `${where}.material`, MATERIAL_NAME),
    target: target === ANY_MATERIAL ? ANY_MATERIAL : requireNameLike(target, `${where}.target`, MATERIAL_NAME),
    shapeWidth: lengthOf("shapeWidth"),
    shapeHeight: lengthOf("shapeHeight"),
    shapeWidthRandomRange: lengthOf("shapeWidthRandomRange"),
    shapeHeightRandomRange: lengthOf("shapeHeightRandomRange"),
    interval: lengthOf("interval", DROP_SPACES),
    intervalRandomRange: lengthOf("intervalRandomRange"),
    seed: requireNameLike(json["seed"], `${where}.seed`, SEED),
    ...(depth > 0 ? { digDepth: depth } : {}),
    ...(json["onTop"] === true ? { onTop: true } : {}),
    ...(slopeLimit === undefined ? {} : { slopeLimit: requireNumberIn(slopeLimit, `${where}.slopeLimit`, SLOPES) }),
  };
}

function readSolid(value: JsonValue, where: string): PreviewSolid {
  const json = requireJsonObject(value, where, "an object");
  const form = requireOneOf(SOLID_FORMS, json["form"], `${where}.form`);
  return {
    form,
    effect: requireOneOf(SOLID_EFFECTS, json["effect"], `${where}.effect`),
    center: requireThreeNumbers(json["center"], `${where}.center`, PLACES),
    size: requireThreeNumbers(json["size"], `${where}.size`, SOLID_SIZES),
    rotation: requireThreeNumbers(json["rotation"], `${where}.rotation`, TURNS),
    material: requireNameLike(json["material"], `${where}.material`, MATERIAL_NAME),
    ...(form === "model" ? { model: readModelElements(json["model"], `${where}.model`) } : {}),
    ...readSolidShape(json, where),
  };
}

function readModelElements(value: JsonValue | undefined, where: string): NonNullable<PreviewSolid["model"]> {
  return requireShortList(value, where, [1, MODEL_ELEMENTS_MAX]).map((element, index) => {
    const at = `${where}[${index}]`;
    const { triangles, material } = isJsonObject(element) ? element : {};
    if (typeof triangles !== "string" || triangles.length > LONGEST_TRIANGLES) {
      throw new Error(`${at} must be an element { "triangles", "material" }.`);
    }
    return { triangles, material: requireNameLike(material, `${at}.material`, MATERIAL_NAME) };
  });
}
