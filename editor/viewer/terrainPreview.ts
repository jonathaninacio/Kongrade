/**
 * Create's terrain preview: what the game will show of the open mod's voxel pieces once the patcher has painted its
 * rains on them (core/voxel/rainfallPaint.ts, the patcher's "derived" pieces). Only to see the result: computed in memory
 * when asked ("Bake" in the menu, in the scene mode), never written into the mod or the session.
 *
 * Each copy of a voxel piece is one job: its game piece, its place, its cell size (`ModPlacement.cellSize`, or
 * `DEFAULT_PIECE_CELL_SIZE`), its materials (`ModPlacement.materials`: each slot changed before the rains), and every rain copied in the mod (a rain that misses the piece paints nothing on it). A rain's settings
 * are read from its element (editor/viewer/rainfall.ts); its area is the copy's; a group's other rains keep their place,
 * turn and stretch relative to its first element (as Create draws them). How deep a rain digs is not in the game's
 * fields: it is the copy's (`ModPlacement.digDepths`). The rains are painted so that a rain that paints the material
 * another rain lands on comes first (rock → grass → soil), in the session's order otherwise. The seed of a rain is
 * "<copy id>/<element Id>": the patcher must use the same to paint the same way. A custom rain (modDocument.ts
 * `CustomRain`) is a rain of its own: its area is the copy's, its settings its own, its seed "<copy id>/custom/<seed>";
 * the rains are painted by their priority first (lower first; a copied rain of the game has 0).
 *
 * Each Write block is one job too (its `solids`: the block and the Erase and Dig blocks that overlap it, in its own
 * frame, `writeBlockPieces`), made of its solids as the patcher makes it, then painted by the same rains; the blocks of a
 * baked group (bakedGroups.ts) are one job together.
 *
 * Plain data, without dependencies on the window: the main process checks the jobs (`readPreviewJobs`) and paints them.
 */

import type { CapturedElement } from "./assetCatalogue.ts";
import { bakedLeads, bakedMembers } from "./bakedGroups.ts";
import { readRainfall } from "./rainfall.ts";
import { cellSizeOf, customRainOf, decodeTriangles, DIG_DEPTH_MAX, isCustomRain, isVoxelSolid, MATERIAL_SLOT, modelWithPartMaterials, PIECE_CELL_SIZES, VOXEL_SOLID_UNIT, voxelSolidOf, type ImportedModel, type ModPlacement, type Vec3 } from "./modDocument.ts";
import type { MeshElement } from "../../core/voxel/meshPiece.ts";
import { readSolidRelief, ROUNDED_FORMS, SOLID_EFFECTS, SOLID_FORMS, SOLID_ROUNDING_LIMITS, SOLID_SIDES_LIMITS, solidBounds, type Solid, type SolidEffect, type SolidForm } from "../../core/voxel/solids.ts";
import { affineOf, applyAffine, invertAffine, type Placement } from "../../core/voxel/carve.ts";
import { ANY_MATERIAL, rainGrowthCells, RAINFALL_AREA_MODELS, type DecorArea, type RainfallAreaModel, type RainfallPaint } from "../../core/voxel/rainfallAreas.ts";

/** One piece to paint and mesh: the copy it comes from, its game piece, its place, its cells, the rains. */
export interface PreviewJob {
  readonly placementId: string;
  readonly piece: string;
  readonly placement: Placement;
  /** The size of the cells to make the piece again on, or null for the piece's own. */
  readonly cellSize: number | null;
  /** The slot each of its slots becomes (a slot absent keeps its material). */
  readonly materials: Readonly<Record<string, string>>;
  readonly rainfalls: readonly RainfallPaint[];
  /** A Write block's job: its solids, in its own frame (its `piece` is then only a name, its `cellSize` a number). */
  readonly solids?: readonly PreviewSolid[];
}

/** A solid as a job carries it: a model's elements as the session keeps them (base64 triangles), to stay light. */
export type PreviewSolid = Omit<Solid, "mesh"> & { readonly model?: readonly { readonly triangles: string; readonly material: string }[] };

/** A block as a solid, with the imported model it takes the form of (a "model" block). */
export type BlockSolid = Omit<Solid, "mesh"> & { readonly model?: ImportedModel };

/** How far under a Write block's box its piece's origin is (metres): more than the patch's rounding (0.1 mm). */
const PIECE_ORIGIN_MARGIN = 0.01;

/** A model with a block's own materials (modDocument.ts `modelWithPartMaterials`), the same object for the same materials. */
const partMaterialModels = new WeakMap<ImportedModel, Map<string, ImportedModel>>();
function partMaterialModel(model: ImportedModel, partMaterials: readonly (string | null)[] | undefined): ImportedModel {
  const made = modelWithPartMaterials(model, partMaterials);
  if (made === model) {
    return model;
  }
  const key = made.elements.map((element) => element.material).join(",");
  let kept = partMaterialModels.get(model);
  if (kept === undefined) {
    kept = new Map();
    partMaterialModels.set(model, kept);
  }
  const known = kept.get(key);
  if (known !== undefined) {
    return known;
  }
  kept.set(key, made);
  return made;
}

/** A model's elements as triangles (decoded once per model). */
const decodedModels = new WeakMap<ImportedModel, MeshElement[]>();
export function modelMesh(model: ImportedModel): MeshElement[] {
  let mesh = decodedModels.get(model);
  if (mesh === undefined) {
    mesh = model.elements.map((element) => ({ triangles: decodeTriangles(element.triangles), material: element.material }));
    decodedModels.set(model, mesh);
  }
  return mesh;
}

/** A block solid as the solids' code takes it (a model's triangles decoded). */
export function solidOfBlockSolid({ model, ...solid }: BlockSolid): Solid {
  return model === undefined ? solid : { ...solid, mesh: modelMesh(model) };
}

/**
 * A Write / Erase / Dig block as a solid, in the frame of a piece centred on `from` (unturned, unstretched), or null for
 * a model block whose model is gone. A model block's size is its stretch (1: the model's own size).
 */
export function solidOfBlock(block: ModPlacement, from: Vec3, models: readonly ImportedModel[] = []): BlockSolid | null {
  const { form, effect, material, model: modelId, partMaterials, sides, rounding, relief, reliefOff } = voxelSolidOf(block);
  const found = form === "model" ? models.find((candidate) => candidate.id === modelId) : undefined;
  // A Write model block's own materials (kept per model and materials, so its triangles are decoded once).
  const model = found === undefined || effect !== "write" ? found : partMaterialModel(found, partMaterials);
  if (form === "model" && model === undefined) {
    return null;
  }
  const unit = form === "model" ? 1 : VOXEL_SOLID_UNIT;
  return {
    form,
    effect,
    material,
    center: [block.position[0] - from[0], block.position[1] - from[1], block.position[2] - from[2]],
    size: [block.scale[0] * unit, block.scale[1] * unit, block.scale[2] * unit],
    rotation: [...block.rotation],
    ...(model === undefined ? {} : { model }),
    // Its shape's own settings (sides: a cylinder's; rounding: a cube's, cylinder's or ring's; relief: not a model's, unless off).
    ...(form === "cylinder" && sides !== undefined ? { sides } : {}),
    ...(ROUNDED_FORMS.includes(form) && rounding !== undefined && rounding > 0 ? { rounding } : {}),
    ...(form !== "model" && relief !== undefined && relief.strength > 0 && reliefOff !== true ? { relief } : {}),
  };
}

/** The rains painted on an element: all the mod's, or none ("Not affected by rain"). */
export function rainsOn(placement: Pick<ModPlacement, "notAffectedByRain">, rains: readonly RainfallPaint[]): readonly RainfallPaint[] {
  return placement.notAffectedByRain === true ? [] : rains;
}

/** A piece made of Write blocks: one block, or all those of a baked group (`block`: the first, which stands for it). */
export interface WriteBlockPiece {
  readonly block: ModPlacement;
  /** The piece's name: the block's, or the baked group's. */
  readonly label: string;
  /** How many Write blocks it is made of. */
  readonly writes: number;
  readonly origin: Vec3;
  /** Its Write solids, then the Erase and Dig ones that overlap one of them. */
  readonly solids: BlockSolid[];
}

/**
 * The mod's Write blocks as pieces: each one, or each baked group (bakedGroups.ts), centred on its place, with the Erase
 * and Dig blocks that overlap it (the export's pieces and Bake's jobs: the same solids).
 */
export function writeBlockPieces(
  placements: readonly ModPlacement[],
  models: readonly ImportedModel[] = [],
  rains: readonly RainfallPaint[] = [],
): WriteBlockPiece[] {
  const blocks = placements.filter(isVoxelSolid);
  const cuts = blocks.filter((block) => voxelSolidOf(block).effect !== "write");
  const overlap = (a: ReturnType<typeof solidBounds>, b: ReturnType<typeof solidBounds>): boolean =>
    [0, 1, 2].every((axis) => (a.minimum[axis] ?? 0) <= (b.maximum[axis] ?? 0) && (b.minimum[axis] ?? 0) <= (a.maximum[axis] ?? 0));
  const pieces: WriteBlockPiece[] = [];
  const leads = bakedLeads(placements);
  for (const block of blocks.filter((candidate) => voxelSolidOf(candidate).effect === "write")) {
    const lead = leads.get(block.id);
    if (lead !== undefined && lead !== block.id) {
      continue; // In its group's piece.
    }
    const members = lead === undefined ? [block] : bakedMembers(placements, block.group ?? "");
    const solidsFrom = (from: Vec3): BlockSolid[] => members.flatMap((member) => solidOfBlock(member, from, models) ?? []);
    const centred = solidsFrom(block.position);
    if (centred.length === 0) {
      continue;
    }
    // The piece's origin under its box's lowest corner, so that the piece is built in the positive part of its own
    // frame: the game's large visibility box (0 to 500 m) can then hold a big piece (voxelPieceFiles.ts). Under it by
    // the room the rains' coats take on every side (the patcher grows the piece by that much), and 1 cm more.
    const lows = centred.map((solid) => solidBounds(solidOfBlockSolid(solid)).minimum);
    const low = ([0, 1, 2] as const).map((axis) => Math.min(...lows.map((minimum) => minimum[axis])));
    const cell = cellSizeOf(block);
    const margin = rainGrowthCells(rainsOn(block, rains), cell) * cell + PIECE_ORIGIN_MARGIN;
    const origin: Vec3 = [0, 1, 2].map((axis) => (block.position[axis] ?? 0) + (low[axis] ?? 0) - margin) as unknown as Vec3;
    const writes = solidsFrom(origin);
    const boxes = writes.map((write) => solidBounds(solidOfBlockSolid(write)));
    const cutting = cuts
      .map((cut) => solidOfBlock(cut, origin, models))
      .filter((cut): cut is BlockSolid => {
        const cutBox = cut === null ? null : solidBounds(solidOfBlockSolid(cut));
        return cutBox !== null && boxes.some((box) => overlap(box, cutBox));
      });
    pieces.push({ block, label: lead === undefined ? block.label : (block.group ?? block.label), writes: writes.length, origin, solids: [...writes, ...cutting] });
  }
  return pieces;
}

/** What the preview needs of a copy's asset: its elements (the first one placed by the copy) and its game piece. */
export interface PreviewAsset {
  readonly element: CapturedElement;
  readonly parts: readonly CapturedElement[];
  /** The voxel piece its element shows (its geometry), or null when it is not a piece. */
  readonly piece: string | null;
}

/** The rain of one element of a copy, in the map's frame, or null when the element is not a rain the painter knows. */
export function rainOf(element: CapturedElement, main: CapturedElement, placement: ModPlacement): RainfallPaint | null {
  const settings = readRainfall(element);
  const model = element.fields["ModelName"];
  if (
    settings === null ||
    settings.effect !== "paint" ||
    settings.material === null ||
    settings.target === null ||
    typeof model !== "string" ||
    !(RAINFALL_AREA_MODELS as readonly string[]).includes(model)
  ) {
    return null;
  }
  const isMain = element === main;
  // A group's other element: where it is from the first one, carried by the copy (its stretch relative to the first's).
  const toCopy = affineOf({ position: placement.position, rotation: placement.rotation, scale: placement.scale });
  const fromMain = invertAffine(affineOf({ position: main.position, rotation: main.rotation, scale: main.scale }));
  const center: Vec3 = isMain ? placement.position : applyAffine(toCopy, applyAffine(fromMain, element.position));
  const rotation: Vec3 = isMain
    ? placement.rotation
    : [0, 1, 2].map((axis) => placement.rotation[axis]! + element.rotation[axis]! - main.rotation[axis]!) as unknown as Vec3;
  const scale: Vec3 = isMain
    ? placement.scale
    : [0, 1, 2].map((axis) => (placement.scale[axis]! * element.scale[axis]!) / (main.scale[axis]! || 1)) as unknown as Vec3;
  const digDepth = placement.digDepths?.[element.id] ?? 0;
  return {
    model: model as RainfallAreaModel,
    center,
    rotation,
    scale,
    material: settings.material,
    target: settings.target,
    shapeWidth: settings.width,
    shapeHeight: settings.height,
    shapeWidthRandomRange: settings.widthJitter,
    shapeHeightRandomRange: settings.heightJitter,
    interval: settings.interval,
    intervalRandomRange: settings.intervalJitter,
    seed: `${placement.id}/${element.id}`,
    ...(digDepth > 0 ? { digDepth } : {}),
  };
}

/** The slope a rain lands on when none is given (core/voxel/rainfallPaint.ts `MAXIMUM_SLOPE`). */
const PAINTER_SLOPE = 90;

/** A custom rain's rain, in the map's frame (its area is the copy's: its place, turn and stretch). */
export function customRainPaint(placement: ModPlacement): RainfallPaint {
  const rain = customRainOf(placement);
  return {
    model: rain.model,
    center: placement.position,
    rotation: placement.rotation,
    scale: placement.scale.map((value) => Math.max(0.01, Math.abs(value))) as unknown as Vec3,
    material: rain.material,
    target: rain.target ?? ANY_MATERIAL,
    shapeWidth: rain.width,
    shapeHeight: rain.height,
    shapeWidthRandomRange: rain.widthJitter,
    shapeHeightRandomRange: rain.heightJitter,
    interval: rain.interval,
    intervalRandomRange: rain.intervalJitter,
    seed: `${placement.id}/custom/${rain.seed}`,
    ...(rain.behaviour === "dig" ? { digDepth: rain.digDepth } : {}),
    ...(rain.behaviour === "onTop" ? { onTop: true } : {}),
    ...(rain.slopeLimit === PAINTER_SLOPE ? {} : { slopeLimit: rain.slopeLimit }),
  };
}

/** The rains of a mod's copies (the game's copied rains and the custom rains, in the session's order), with their priority. */
export function modRains(placements: readonly ModPlacement[], assetOf: (placement: ModPlacement) => PreviewAsset | undefined): { rain: RainfallPaint; priority: number }[] {
  const rains: { rain: RainfallPaint; priority: number }[] = [];
  for (const placement of placements) {
    if (isCustomRain(placement)) {
      rains.push({ rain: customRainPaint(placement), priority: customRainOf(placement).priority });
      continue;
    }
    const asset = assetOf(placement);
    if (asset === undefined || asset.piece !== null) {
      continue;
    }
    for (const element of [asset.element, ...asset.parts]) {
      const rain = rainOf(element, asset.element, placement);
      if (rain !== null) {
        rains.push({ rain, priority: 0 });
      }
    }
  }
  return rains;
}

/** The rains of `modRains` in painting order. */
export function orderedModRains(rains: readonly { rain: RainfallPaint; priority: number }[]): RainfallPaint[] {
  return orderRains(
    rains.map(({ rain }) => rain),
    new Map(rains.map(({ rain, priority }) => [rain, priority])),
  );
}

/**
 * The rains in painting order: by priority (lower first), then a rain whose target another rain paints comes after it
 * (its depth: 1 + the deepest of those), the session's order otherwise. A loop (two rains painting each other's target)
 * keeps the session's order.
 */
export function orderRains(rains: readonly RainfallPaint[], priorities: ReadonlyMap<RainfallPaint, number> = new Map()): RainfallPaint[] {
  const depth = new Map<RainfallPaint, number>();
  const depthOf = (rain: RainfallPaint, seen: ReadonlySet<RainfallPaint>): number => {
    const known = depth.get(rain);
    if (known !== undefined) {
      return known;
    }
    let deepest = -1;
    for (const other of rains) {
      if (other !== rain && other.material === rain.target && !seen.has(other)) {
        deepest = Math.max(deepest, depthOf(other, new Set([...seen, rain])));
      }
    }
    depth.set(rain, deepest + 1);
    return deepest + 1;
  };
  return rains
    .map((rain, index) => ({ rain, index, priority: priorities.get(rain) ?? 0, depth: depthOf(rain, new Set([rain])) }))
    .sort((a, b) => a.priority - b.priority || a.depth - b.depth || a.index - b.index)
    .map(({ rain }) => rain);
}

/** The jobs of a mod's copies: one per copy of a voxel piece, each with the mod's rains (`rainsOn`) in painting order. */
export function previewJobs(
  placements: readonly ModPlacement[],
  assetOf: (placement: ModPlacement) => PreviewAsset | undefined,
  models: readonly ImportedModel[] = [],
): PreviewJob[] {
  const pieces: { placement: ModPlacement; piece: string }[] = [];
  for (const placement of placements) {
    const asset = isCustomRain(placement) ? undefined : assetOf(placement);
    if (asset !== undefined && asset.piece !== null) {
      pieces.push({ placement, piece: asset.piece });
    }
  }
  const ordered = orderedModRains(modRains(placements, assetOf));
  return [
    ...pieces.map(({ placement, piece }) => ({
      placementId: placement.id,
      piece,
      placement: { position: placement.position, rotation: placement.rotation, scale: placement.scale },
      cellSize: cellSizeOf(placement),
      materials: placement.materials ?? {},
      rainfalls: rainsOn(placement, ordered),
    })),
    // The Write blocks: placed as the patcher places them (their solids turned and stretched, the piece not).
    ...writeBlockPieces(placements, models, ordered).map(({ block, origin, solids }) => ({
      placementId: block.id,
      piece: "WriteBlock",
      placement: { position: origin, rotation: [0, 0, 0] as Vec3, scale: [1, 1, 1] as Vec3 },
      cellSize: cellSizeOf(block),
      materials: {},
      rainfalls: rainsOn(block, ordered),
      solids: solids.map(({ model, ...solid }): PreviewSolid =>
        model === undefined ? solid : { ...solid, model: model.elements.map(({ triangles, material }) => ({ triangles, material })) },
      ),
    })),
  ];
}

// ---------- checking jobs sent by the window (main process) ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finite(value: unknown, where: string, low = -1e6, high = 1e6): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < low || value > high) {
    throw new Error(`${where} must be a number from ${low} to ${high}.`);
  }
  return value;
}

function vec3(value: unknown, where: string, low?: number, high?: number): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new Error(`${where} must be three numbers.`);
  }
  return [finite(value[0], where, low, high), finite(value[1], where, low, high), finite(value[2], where, low, high)];
}

/** A piece's material changes sent by the window: slot → slot, at most 16. */
function readMaterialMap(value: unknown, where: string): Record<string, string> {
  if (value === undefined) {
    return {};
  }
  if (!isRecord(value) || Object.keys(value).length > 16) {
    throw new Error(`${where} must be an object of at most 16 material slots.`);
  }
  const materials: Record<string, string> = {};
  for (const [slot, material] of Object.entries(value)) {
    if (!MATERIAL_SLOT.test(slot) || typeof material !== "string" || !MATERIAL_SLOT.test(material)) {
      throw new Error(`${where}.${slot} must be a material slot.`);
    }
    materials[slot] = material;
  }
  return materials;
}

/** An area sent by the window to count the decor in it (core/voxel/placedDecor.ts), checked. */
export function readDecorArea(value: unknown, where = "area"): DecorArea {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const area = value as Record<string, unknown>;
  const model = area["model"];
  if (typeof model !== "string" || !(RAINFALL_AREA_MODELS as readonly string[]).includes(model)) {
    throw new Error(`${where}.model is not an area the painter knows.`);
  }
  return {
    model: model as RainfallAreaModel,
    center: vec3(area["center"], `${where}.center`),
    rotation: vec3(area["rotation"], `${where}.rotation`, -720, 720),
    scale: vec3(area["scale"], `${where}.scale`, -1000, 1000),
  };
}

function name(value: unknown, where: string, pattern: RegExp): string {
  if (typeof value !== "string" || !pattern.test(value)) {
    throw new Error(`${where} is not a valid name.`);
  }
  return value;
}

const MATERIAL_PATTERN = /^[A-Za-z0-9]{1,32}_Type_\d{2}$/;
/** At most this many jobs and rains: enough for a mod, small enough to stay a preview. */
const MOST_JOBS = 512;
const MOST_RAINS = 256;
const MOST_SOLIDS = 256;

/** At most this many elements per model and this much of their triangles (base64): the Import environment's limits. */
const MOST_MODEL_ELEMENTS = 64;
const MOST_TRIANGLE_TEXT = 200_000_000;

function readSolid(value: unknown, where: string): PreviewSolid {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const form = value["form"];
  const effect = value["effect"];
  if (typeof form !== "string" || !(SOLID_FORMS as readonly string[]).includes(form)) {
    throw new Error(`${where}.form must be one of ${SOLID_FORMS.join(", ")}.`);
  }
  if (typeof effect !== "string" || !(SOLID_EFFECTS as readonly string[]).includes(effect)) {
    throw new Error(`${where}.effect must be one of ${SOLID_EFFECTS.join(", ")}.`);
  }
  return {
    form: form as SolidForm,
    effect: effect as SolidEffect,
    center: vec3(value["center"], `${where}.center`),
    size: vec3(value["size"], `${where}.size`, 0.01, 10000),
    rotation: vec3(value["rotation"], `${where}.rotation`, -720, 720),
    material: name(value["material"], `${where}.material`, MATERIAL_PATTERN),
    ...(form === "model" ? { model: readModelElements(value["model"], `${where}.model`) } : {}),
    // Its shape's settings (without them, Bake built a smooth block).
    ...readShapeSettings(value, where),
  };
}

/** A job solid's sides, rounding and relief (each absent when the block has none). */
function readShapeSettings(value: Record<string, unknown>, where: string): Pick<Solid, "sides" | "rounding" | "relief"> {
  const { sides, rounding, relief } = value;
  const inRange = (read: unknown, [low, high]: readonly [number, number], whole: boolean): read is number =>
    typeof read === "number" && Number.isFinite(read) && read >= low && read <= high && (!whole || Number.isInteger(read));
  if (sides !== undefined && !inRange(sides, SOLID_SIDES_LIMITS, true)) {
    throw new Error(`${where}.sides must be a whole number from ${SOLID_SIDES_LIMITS[0]} to ${SOLID_SIDES_LIMITS[1]}.`);
  }
  if (rounding !== undefined && !inRange(rounding, SOLID_ROUNDING_LIMITS, false)) {
    throw new Error(`${where}.rounding must be a number from ${SOLID_ROUNDING_LIMITS[0]} to ${SOLID_ROUNDING_LIMITS[1]}.`);
  }
  return {
    ...(sides === undefined ? {} : { sides }),
    ...(rounding === undefined ? {} : { rounding }),
    ...(relief === undefined ? {} : { relief: readSolidRelief(relief, `${where}.relief`) }),
  };
}

function readModelElements(value: unknown, where: string): { triangles: string; material: string }[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MOST_MODEL_ELEMENTS) {
    throw new Error(`${where} must be a list of 1 to ${MOST_MODEL_ELEMENTS} elements.`);
  }
  return value.map((element: unknown, index) => {
    const at = `${where}[${index}]`;
    if (!isRecord(element) || typeof element["triangles"] !== "string" || element["triangles"].length > MOST_TRIANGLE_TEXT) {
      throw new Error(`${at} must be an element { "triangles", "material" }.`);
    }
    return { triangles: element["triangles"], material: name(element["material"], `${at}.material`, MATERIAL_PATTERN) };
  });
}

/** A job's solid as the solids' code takes it (a model's triangles decoded). */
export function solidOfPreview({ model, ...solid }: PreviewSolid): Solid {
  return model === undefined ? solid : { ...solid, mesh: model.map(({ triangles, material }) => ({ triangles: decodeTriangles(triangles), material })) };
}

function readRain(value: unknown, where: string): RainfallPaint {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const model = value["model"];
  if (typeof model !== "string" || !(RAINFALL_AREA_MODELS as readonly string[]).includes(model)) {
    throw new Error(`${where}.model is not an area the painter knows.`);
  }
  const digDepth = value["digDepth"] === undefined ? 0 : finite(value["digDepth"], `${where}.digDepth`, 0, DIG_DEPTH_MAX);
  return {
    model: model as RainfallAreaModel,
    center: vec3(value["center"], `${where}.center`),
    rotation: vec3(value["rotation"], `${where}.rotation`, -720, 720),
    scale: vec3(value["scale"], `${where}.scale`, -1000, 1000),
    material: name(value["material"], `${where}.material`, MATERIAL_PATTERN),
    target: value["target"] === ANY_MATERIAL ? ANY_MATERIAL : name(value["target"], `${where}.target`, MATERIAL_PATTERN),
    shapeWidth: finite(value["shapeWidth"], `${where}.shapeWidth`, 0, 100),
    shapeHeight: finite(value["shapeHeight"], `${where}.shapeHeight`, 0, 100),
    shapeWidthRandomRange: finite(value["shapeWidthRandomRange"], `${where}.shapeWidthRandomRange`, 0, 100),
    shapeHeightRandomRange: finite(value["shapeHeightRandomRange"], `${where}.shapeHeightRandomRange`, 0, 100),
    // Drops closer than 10 cm would be millions: refused.
    interval: finite(value["interval"], `${where}.interval`, 0.1, 100),
    intervalRandomRange: finite(value["intervalRandomRange"], `${where}.intervalRandomRange`, 0, 100),
    seed: name(value["seed"], `${where}.seed`, /^[\w./-]{1,200}$/),
    ...(digDepth > 0 ? { digDepth } : {}),
    ...(value["onTop"] === true ? { onTop: true } : {}),
    ...(value["slopeLimit"] === undefined ? {} : { slopeLimit: finite(value["slopeLimit"], `${where}.slopeLimit`, 0, 180) }),
  };
}

/** The jobs the window sent, checked (the main process only paints what is valid). */
export function readPreviewJobs(value: unknown): PreviewJob[] {
  if (!Array.isArray(value) || value.length > MOST_JOBS) {
    throw new Error(`The preview's jobs must be a list of at most ${MOST_JOBS}.`);
  }
  return value.map((job: unknown, index) => {
    const where = `job ${index}`;
    if (!isRecord(job)) {
      throw new Error(`${where} must be an object.`);
    }
    const placement = job["placement"];
    if (!isRecord(placement)) {
      throw new Error(`${where}.placement must be an object.`);
    }
    const rains = job["rainfalls"];
    if (!Array.isArray(rains) || rains.length > MOST_RAINS) {
      throw new Error(`${where}.rainfalls must be a list of at most ${MOST_RAINS}.`);
    }
    const cellSize = job["cellSize"];
    if (cellSize !== null && !(PIECE_CELL_SIZES as readonly unknown[]).includes(cellSize)) {
      throw new Error(`${where}.cellSize must be null or one of ${PIECE_CELL_SIZES.join(", ")}.`);
    }
    const solids = job["solids"];
    if (solids !== undefined && (!Array.isArray(solids) || solids.length === 0 || solids.length > MOST_SOLIDS || cellSize === null)) {
      throw new Error(`${where}.solids must be a list of 1 to ${MOST_SOLIDS} solids, on a cell size.`);
    }
    return {
      placementId: name(job["placementId"], `${where}.placementId`, /^[\w-]{1,64}$/),
      piece: name(job["piece"], `${where}.piece`, /^[0-9A-Za-z_]{1,96}$/),
      placement: {
        position: vec3(placement["position"], `${where}.placement.position`),
        rotation: vec3(placement["rotation"], `${where}.placement.rotation`, -720, 720),
        scale: vec3(placement["scale"], `${where}.placement.scale`, -1000, 1000),
      },
      cellSize: cellSize as number | null,
      materials: readMaterialMap(job["materials"], `${where}.materials`),
      rainfalls: rains.map((rain, rainIndex) => readRain(rain, `${where}.rainfalls[${rainIndex}]`)),
      ...(solids === undefined ? {} : { solids: solids.map((solid: unknown, solidIndex) => readSolid(solid, `${where}.solids[${solidIndex}]`)) }),
    };
  });
}
