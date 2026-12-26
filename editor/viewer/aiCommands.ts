/**
 * The AI's actions on a mod, the same whether it works on a session file (editor/ai/editorCommands.ts) or in the
 * editor's open window (editor/renderer/viewer.ts `runAiCommand`): each is one of the window's actions, through the same
 * functions, with the same refusals (no super power for the AI). Each takes the mod
 * and gives the mod changed, or throws the refusal the AI reads.
 */

import { bakedGroupOf, bakedMembers } from "./bakedGroups.ts";
import { bakeProblem, bakeProblemText, groupProblem, joinProblem, scriptsUsing, withBakedApart, withBakedTogether, type BakeProblem } from "./bakeTogether.ts";
import { cardName, isBuildCard, isBuiltInCard, placedCard, type PlacingCard } from "./assetPlacing.ts";
import { buildOfGroup, isBakedBuild, withBuildPlaced, type Build } from "./myBuilds.ts";
import { RELIEF_NOISES } from "../../core/voxel/solidNoise.ts";
import { ROUNDED_FORMS, SOLID_EFFECTS, SOLID_FORMS, SOLID_RELIEF_LIMITS, SOLID_SIDES_LIMITS, type SolidRelief } from "../../core/voxel/solids.ts";
import { MOOD_PRESETS, presetMood } from "./moodPresets.ts";
import {
  CUSTOM_RAIN_LIMITS,
  CUSTOM_RAIN_STEPS,
  RAIN_BEHAVIOURS,
  customRainOf,
  isCustomRain,
  withCustomRain,
  withCustomRainModel,
  type CustomRain,
  DEFAULT_PIECE_CELL_SIZE,
  EMPTY_MOD_INFO,
  PIECE_CELL_SIZES,
  RELIEF_SIZES,
  RELIEF_STRENGTHS,
  SOLID_ROUNDING_MAX,
  SOLID_ROUNDING_STEP,
  cellSizeOf,
  copiedPlacements,
  elementName,
  ELEMENT_NAME_MAX,
  groupMembers,
  groupNames,
  groupOfSelection,
  isVoxelSolid,
  isWorldResetBlock,
  isWaterBlock,
  waterOf,
  withWater,
  WATER_LOOKS,
  WATER_TYPES,
  modAssetOf,
  modelsOf,
  voxelSolidOf,
  withAddedToGroup,
  withGroup,
  withGroupRenamed,
  withPlacementRenamed,
  withModAsset,
  withoutGroup,
  withPastedPlacements,
  modelOfPlacement,
  withNotAffectedByRain,
  withPlacementCellSize,
  withPlacementPinned,
  withVoxelSolid,
  withVoxelSolidLabel,
  VOXEL_SOLID_NAME_MAX,
  withWorldReset,
  withoutMist,
  withTakenAway,
  worldResetOf,
  type VoxelSolid,
  isFixedPlacement,
  FLOOR_BOX_METRES,
  WORLD_LIMIT_SIZE_LIMITS,
  withWorldLimitChanged,
  worldLimitOf,
  isMovingCamera,
  showsIntroView,
  isRecyclePair,
  isReturnCannon,
  tunnelOfPlacement,
  withModInfo,
  withoutPlacements,
  withPlacementTransformed,
  withTunnelMoved,
  type ModDocument,
  type ModInfo,
  type ModPlacement,
  type PlacementTransform,
  type TunnelName,
  type Vec3,
  gameLayerScenarios,
  withOtherScenarios,
  type GameLayerDocument,
} from "./modDocument.ts";
import type { ModPatchBlocker } from "./modExport.ts";
import { isScriptBlock, scriptOf } from "./scriptBlock.ts";
import { cameraView, withCameraChanged } from "./aiCameras.ts";
import { SCRIPT_NAME_MAX } from "./aiScripts.ts";
import { isCamera } from "./cameraBlock.ts";
import { hasCameras } from "./cameraViews.ts";
import { shotOfScript, shownSecondsOfScript } from "./scriptCamera.ts";
import { BARREL_ARC_LIMITS, BASE_LEAN_LIMIT, barrelOf, barrelReach, flightOf, isBarrel, nextBarrels, shootsRightAt, withAlone, withBarrel, withBarrelToElement, withItself, withTarget, type BarrelShot } from "./barrelBlock.ts";
import { canLandOn } from "./barrelTargets.ts";
import {
  elementsInside,
  isRegion,
  regionBox,
  regionOf,
  regionsOf,
  REGION_COLOR_NAMES,
  REGION_REFUSALS,
  withRegionColor,
  withRegionDescription,
  withRegionNamed,
  withRegionTaskAdded,
  withRegionTaskDone,
  withRegionTaskRemoved,
  type RegionRefusal,
} from "./regionBlock.ts";
import { dialogueOffer, dialogueView, gameNameView } from "./aiDialogue.ts";
import { nameKindOfAsset } from "./gameNameKinds.ts";
import type { AssetOfPlacement } from "./modExport.ts";
import type { CatalogueAsset } from "./assetCatalogue.ts";

/** What the move / rotate / scale tools and Delete allow on an element. */
export interface AllowedChanges {
  readonly move: boolean;
  readonly rotate: "all" | "vertical" | "no";
  readonly scale: boolean;
  readonly delete: boolean;
}

/** The move / rotate / scale tools and Delete on an element, as the window allows them (viewer.ts `updateCopyTools`, `deleteCopies`). */
export function allowedChanges(placement: ModPlacement): AllowedChanges {
  // A region: always straight (its box along the map's axes); its scale is its size.
  if (isRegion(placement)) {
    return { move: true, rotate: "no", scale: true, delete: true };
  }
  // A tunnel IN or OUT, a return cannon: moved, turned around the vertical only, never stretched.
  if (tunnelOfPlacement(placement) !== null || isReturnCannon(placement)) {
    return { move: true, rotate: "vertical", scale: false, delete: true };
  }
  // A Barrel: moved (its landing stays: set_barrel moves it), always facing its landing, never stretched.
  if (isBarrel(placement)) {
    return { move: true, rotate: "no", scale: false, delete: true };
  }
  // A Camera: moved (what it looks at stays: set_camera moves it and says where it looks), never stretched.
  if (isCamera(placement)) {
    return { move: true, rotate: "no", scale: false, delete: true };
  }
  // A Water block: its water stays flat.
  if (isWaterBlock(placement)) {
    return { move: true, rotate: "vertical", scale: true, delete: true };
  }
  // A RecycleVoxel pair: its two boxes are moved one by one in the window (not offered to the AI yet).
  if (isRecyclePair(placement)) {
    return { move: false, rotate: "no", scale: false, delete: true };
  }
  // A floor box (stretched, never turned), or the point of the intro or return camera (moved only, and not while the
  // return camera shows the intro's view); none deleted.
  if (isFixedPlacement(placement)) {
    return { move: !showsIntroView(placement), rotate: "no", scale: !isMovingCamera(placement), delete: false };
  }
  return { move: true, rotate: "all", scale: true, delete: true };
}

/** An element of the mod as the AI sees it (Create's list and Properties). */
export interface ElementView {
  readonly id: string;
  readonly name: string;
  readonly card: string;
  readonly position: Vec3;
  readonly rotation: Vec3;
  readonly scale: Vec3;
  /** The group it moves with in the window (right-click "Group"); null: none. */
  readonly group: string | null;
  /** A Write block baked together with the others of its group: they are one piece in the game (absent: a piece of its own). */
  readonly bakedTogether?: true;
  /** "Not affected by rain": no rain of the mod is painted on it (absent: the rains are). */
  readonly notAffectedByRain?: true;
  /** Pinned at the top of Create's list. */
  readonly pinned: boolean;
  readonly can: AllowedChanges;
}

/**
 * The mod: its details, its tunnels, its regions (the places the user named, editor/viewer/regionBlock.ts), its
 * elements. With `assetOf`, each NPC that has a Dialogue tab shows its texts and the Types it may take, and each game
 * banana its name (before their first change, the game's, read then).
 */
export function documentView(document: ModDocument, assetOf?: AssetOfPlacement): object {
  return {
    kind: document.kind,
    details: document.info ?? EMPTY_MOD_INFO,
    ...presentInView(document),
    tunnels: document.kind === "sublayer" ? { arrival: document.arrival, exit: document.exit } : null,
    models: modelsOf(document).map((model) => ({ id: model.id, name: model.name })),
    regions: regionsOf(document).map(regionView),
    elements: document.placements.map((placement): ElementView => ({
      id: placement.id,
      name: placement.label,
      card: placement.assetKey,
      position: placement.position,
      rotation: placement.rotation,
      scale: placement.scale,
      group: placement.group ?? null,
      ...(placement.baked === undefined ? {} : { bakedTogether: true as const }),
      ...(placement.notAffectedByRain === undefined ? {} : { notAffectedByRain: true as const }),
      pinned: placement.pinned,
      ...(isVoxelSolid(placement) ? { block: { ...voxelSolidOf(placement), ...(voxelSolidOf(placement).effect === "write" ? { cellSize: cellSizeOf(placement) } : {}) } } : {}),
      ...(isWorldResetBlock(placement) ? { worldReset: worldResetOf(placement) } : {}),
      ...(isWaterBlock(placement) ? { water: waterOf(placement) } : {}),
      ...(isBarrel(placement) ? { barrel: shownBarrel(placement) } : {}),
      ...(isCustomRain(placement) ? { rain: customRainOf(placement) } : {}),
      ...(hasCameras(placement) ? { camera: cameraView(document, placement) } : {}),
      ...(isScriptBlock(placement) ? { script: scriptView(document, placement) } : {}),
      ...dialogueOf(document, placement, assetOf),
      can: allowedChanges(placement),
    })),
  };
}

/** A script with the camera it shows, wherever it is held, and how long it is on screen (editor/viewer/scriptCamera.ts). */
function scriptView(document: ModDocument, placement: ModPlacement): object {
  const { camera: _, ...script } = scriptOf(placement);
  const shot = shotOfScript(document, placement.id);
  return shot === null ? script : { ...script, camera: { ...shot, onScreen: shownSecondsOfScript(document, placement.id) } };
}

function dialogueOf(document: ModDocument, placement: ModPlacement, assetOf: AssetOfPlacement | undefined): object {
  const kind = assetOf === undefined ? null : nameKindOfAsset(assetOf(placement));
  if (kind !== null) {
    const name = placement[kind.field];
    return { [kind.field]: name === undefined ? "the game's, read at the first change" : gameNameView(name) };
  }
  const offer = assetOf === undefined ? null : dialogueOffer(assetOf(placement), document.kind);
  if (offer === null) {
    return {};
  }
  return {
    dialogue: {
      ...(placement.dialogue === undefined ? { kind: offer.own, lines: offer.own === null ? "none: it talks its own way (kind banana makes it give one)" : "the game's, read at the first change" } : dialogueView(placement.dialogue)),
      kinds: offer.kinds,
    },
  };
}

/** A region as its Properties show it: its name, colour, description, To do list, and its box (metres). */
export function regionView(placement: ModPlacement): object {
  const region = regionOf(placement);
  return { id: placement.id, name: placement.label, color: region.color, description: region.description, tasks: region.tasks, box: regionBox(placement) };
}

/** The cards, with a search on their names (as the catalogue's search field), each its key and name. */
export function cardList(cards: readonly PlacingCard[], search: unknown): object[] {
  const wanted = typeof search === "string" ? search.trim().toLowerCase() : "";
  return cards
    .filter((card) => wanted === "" || cardName(card).toLowerCase().includes(wanted))
    .map((card) =>
      isBuiltInCard(card)
        ? { key: card.key, name: card.name, from: "built in" }
        : isBuildCard(card)
          ? { key: card.key, name: card.name, from: "My builds", elements: card.placements.length, ...(isBakedBuild(card) ? { baked: true } : {}) }
        : { key: card.key, name: cardName(card), unit: card.element.unitName, from: `${card.stage} scenario ${card.scenario}`, category: card.category, elements: card.parts.length + 1 },
    );
}

export function vectorOf(value: unknown, what: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3 || !value.every((number) => typeof number === "number" && Number.isFinite(number))) {
    throw new Error(`${what} must be three numbers [x, y, z].`);
  }
  return [value[0] as number, value[1] as number, value[2] as number];
}

/** A card placed at a point (a click in the view), with the same refusals; `made`: the new element's id, or a build's group and its elements. */
export function withCardPlaced(document: ModDocument, cards: readonly PlacingCard[], key: unknown, position: unknown): { document: ModDocument; made: { added: string | string[]; group?: string }; name: string } {
  const at = vectorOf(position, "position");
  const card = cards.find((candidate) => candidate.key === key);
  if (card === undefined) {
    throw new Error("No card has this key: see list_catalogue.");
  }
  if (isBuildCard(card)) {
    const build = withBuildPlaced(document, card, at);
    return { document: build.document, made: { added: build.ids, group: build.group }, name: build.group };
  }
  const placed = placedCard(document, card, cardName(card), at);
  if (typeof placed === "string") {
    throw new Error(
      placed === "exitThere" ? "The mod has a tunnel OUT already." : placed === "sublayerOnly" ? `Only a sublayer has a ${cardName(card)}.` : `The mod has its ${cardName(card)} already.`,
    );
  }
  return { document: placed, made: { added: placed.placements.at(-1)?.id ?? "" }, name: cardName(card) };
}

/** A change of an element's place, turn (degrees) or size, as its Properties' fields. */
export interface ElementChange {
  readonly position?: unknown;
  readonly rotation?: unknown;
  readonly scale?: unknown;
}

const degrees = (value: number): number => ((value % 360) + 360) % 360;

/** An element moved, turned or stretched, or a sublayer's own tunnel ("arrival", "exit": moved, turned around the vertical). */
export function withElementChanged(document: ModDocument, id: unknown, change: ElementChange): ModDocument {
  const position = change.position === undefined ? undefined : vectorOf(change.position, "position");
  const rotation = change.rotation === undefined ? undefined : vectorOf(change.rotation, "rotation");
  const scale = change.scale === undefined ? undefined : vectorOf(change.scale, "scale");
  if (id === "arrival" || id === "exit") {
    if (document.kind !== "sublayer") {
      throw new Error("Only a sublayer has its own tunnels.");
    }
    if (scale !== undefined || (rotation !== undefined && (rotation[0] !== 0 || rotation[2] !== 0))) {
      throw new Error("A tunnel is turned around the vertical only, never stretched.");
    }
    const name: TunnelName = id;
    return withTunnelMoved(document, name, { ...(position === undefined ? {} : { position }), ...(rotation === undefined ? {} : { direction: degrees(rotation[1]) }) });
  }
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error("No element has this id: see describe_mod.");
  }
  const can = allowedChanges(placement);
  if (position !== undefined && !can.move) {
    throw new Error(`${placement.label} cannot be moved this way.`);
  }
  if (rotation !== undefined && (can.rotate === "no" || (can.rotate === "vertical" && (rotation[0] !== 0 || rotation[2] !== 0)))) {
    throw new Error(can.rotate === "no" ? `${placement.label} cannot be turned.` : `${placement.label} is turned around the vertical only: [0, y, 0].`);
  }
  if (scale !== undefined && !can.scale) {
    throw new Error(`${placement.label} cannot be stretched.`);
  }
  if (isCamera(placement)) {
    // Moved as its Properties move it: never onto what it looks at.
    return position === undefined ? document : withCameraChanged(document, placement.id, { position });
  }
  const transform: Partial<PlacementTransform> = {
    ...(position === undefined ? {} : { position }),
    ...(rotation === undefined ? {} : { rotation: can.rotate === "vertical" ? [0, degrees(rotation[1]), 0] : rotation }),
    ...(scale === undefined ? {} : { scale }),
  };
  return withPlacementTransformed(document, placement.id, transform);
}

/** Delete: the elements given (not a sublayer's floor boxes nor its intro camera, which it always has). */
export function withElementsRemoved(document: ModDocument, ids: unknown): ModDocument {
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
    throw new Error("ids must be a list of element ids.");
  }
  const removable = new Set(document.placements.filter((placement) => allowedChanges(placement).delete).map((placement) => placement.id));
  const refused = ids.filter((id) => !removable.has(id));
  if (refused.length > 0) {
    throw new Error(`These cannot be deleted (unknown, or a block the sublayer always has): ${refused.join(", ")}.`);
  }
  return withoutPlacements(document, ids);
}

/** The texts of a mod's details the AI may set (Export's details form). */
export const DETAIL_KEYS = ["name", "author", "version", "description", "contact", "website", "releaseNotes"] as const;
export type DetailsChange = Partial<Pick<ModInfo, (typeof DETAIL_KEYS)[number]>>;

/** The scenarios a game layer is in, as its details tick them; nothing for a sublayer, which has none of its own. */
export function presentInView(document: ModDocument): { readonly presentIn?: readonly number[] } {
  return document.kind === "gameLayer" ? { presentIn: gameLayerScenarios(document) } : {};
}

/** The "Present in" boxes of a game layer's details: `offered` are its map's scenarios; the one it was opened from stays. */
function withPresentIn(document: ModDocument, given: unknown, offered: (document: GameLayerDocument) => readonly number[]): ModDocument {
  if (document.kind !== "gameLayer") {
    throw new Error("presentIn is for a mod that changes a game map (Risk it): a sublayer is where the floor above it is.");
  }
  const numbers = offered(document);
  if (!Array.isArray(given) || !given.every((number): number is number => numbers.includes(number as number))) {
    throw new Error(`presentIn must be a list of ${document.stage}'s scenarios: ${numbers.join(", ")}.`);
  }
  if (!given.includes(document.scenario)) {
    throw new Error(`The mod was opened from scenario ${document.scenario}: it is always present in it.`);
  }
  return withOtherScenarios(document, given);
}

/** The mod's details form: the texts given change, the others stay; `presentIn` gives a game layer's scenarios, among those `offered`. */
export function withDetailsChanged(document: ModDocument, given: Readonly<Record<string, unknown>>, offered: (document: GameLayerDocument) => readonly number[]): ModDocument {
  const info = document.info ?? EMPTY_MOD_INFO;
  const change: Record<string, string> = {};
  for (const key of DETAIL_KEYS) {
    const value = given[key];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== "string") {
      throw new Error(`${key} must be a text.`);
    }
    change[key] = value;
  }
  const changed = withModInfo(document, { ...info, ...change });
  return given["presentIn"] === undefined ? changed : withPresentIn(changed, given["presentIn"], offered);
}

/** What keeps a mod from being exported, in words for the AI (Export's own reasons); null: nothing. */
export function blockerText(blocker: ModPatchBlocker): string | null {
  return blocker === null
    ? null
    : blocker.kind === "versions"
      ? "The game's and the recomp's versions are not known: the install folder must be chosen in the editor's Parameters."
      : blocker.kind === "details"
        ? "The mod needs a name and an author (set_details)."
        : blocker.kind === "bananaLines"
          ? `These NPCs give a banana but say nothing: ${blocker.labels.join(", ")}.`
          : blocker.kind === "unknownCodes"
          ? `These have a text with a [[…]] mark that is not a code of the game: ${blocker.labels.join(", ")}.`
          : `These appear then disappear in their scripts: ${blocker.labels.join(", ")}.`;
}

// ---------- A Write / Erase / Dig block's Properties (viewer.ts `showVoxelSolidDetails`) ----------

const ofList = <Value>(value: unknown, list: readonly Value[], what: string): Value => {
  if (!list.includes(value as Value)) {
    throw new Error(`${what} must be one of ${list.join(", ")}.`);
  }
  return value as Value;
};

function elementOf(document: ModDocument, id: unknown): ModPlacement {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${String(id)}.`);
  }
  return placement;
}

/**
 * The document with a block's settings changed, as its Properties offer them: its form (a model: one of the mod's
 * imported models, at its own size), its effect, a cylinder's sides (null: round), a cube's or a cylinder's rounding,
 * its relief (not a model's; a strength of 0 smooths it) and the relief on or off, a Write block's cell size.
 */
export function withBlockChanged(document: ModDocument, id: unknown, given: Readonly<Record<string, unknown>>): ModDocument {
  const placement = elementOf(document, id);
  if (!isVoxelSolid(placement)) {
    throw new Error(`${placement.label} is not a Write / Erase / Dig block.`);
  }
  let solid: VoxelSolid = voxelSolidOf(placement);
  let next = document;
  if (given["form"] !== undefined) {
    const form = ofList(given["form"], SOLID_FORMS, "form");
    if (form === "model") {
      const models = modelsOf(document);
      const model = given["model"] ?? models[0]?.id;
      if (!models.some((candidate) => candidate.id === model)) {
        throw new Error(models.length === 0 ? "The mod has no imported model." : `model must be one of the mod's models: ${models.map((candidate) => candidate.id).join(", ")}.`);
      }
      // At its own size when first chosen, as the window does.
      if (solid.form !== "model") {
        next = withPlacementTransformed(next, placement.id, { scale: [1, 1, 1] });
      }
      solid = { ...solid, form, model: model as string };
    } else {
      const { model: _, ...rest } = solid;
      solid = { ...rest, form };
    }
  } else if (given["model"] !== undefined) {
    if (solid.form !== "model" || !modelsOf(document).some((candidate) => candidate.id === given["model"])) {
      throw new Error("model is only for a block of form model, one of the mod's models.");
    }
    solid = { ...solid, model: given["model"] as string };
  }
  if (given["effect"] !== undefined) {
    solid = { ...solid, effect: ofList(given["effect"], SOLID_EFFECTS, "effect") };
  }
  if (given["sides"] !== undefined) {
    if (solid.form !== "cylinder") {
      throw new Error("Only a cylinder has sides.");
    }
    const { sides: _, ...rest } = solid;
    const [low, high] = SOLID_SIDES_LIMITS;
    if (given["sides"] !== null && !(Number.isInteger(given["sides"]) && (given["sides"] as number) >= low && (given["sides"] as number) <= high)) {
      throw new Error(`sides must be null (round) or a whole number from ${low} to ${high}.`);
    }
    solid = given["sides"] === null ? rest : { ...rest, sides: given["sides"] as number };
  }
  if (given["rounding"] !== undefined) {
    if (!ROUNDED_FORMS.includes(solid.form)) {
      throw new Error("Only a cube, a cylinder or a ring has a rounding.");
    }
    const read = given["rounding"];
    if (typeof read !== "number" || read < 0 || read > SOLID_ROUNDING_MAX || Math.abs(read / SOLID_ROUNDING_STEP - Math.round(read / SOLID_ROUNDING_STEP)) > 1e-9) {
      throw new Error(`rounding must be 0 to ${SOLID_ROUNDING_MAX} metres, by ${SOLID_ROUNDING_STEP}.`);
    }
    const { rounding: _, ...rest } = solid;
    solid = read > 0 ? { ...rest, rounding: read } : rest;
  }
  if (given["relief"] !== undefined || given["reliefOn"] !== undefined) {
    if (solid.form === "model") {
      throw new Error("A model block has no relief.");
    }
  }
  if (given["relief"] !== undefined) {
    const wanted = given["relief"];
    if (typeof wanted !== "object" || wanted === null || Array.isArray(wanted)) {
      throw new Error("relief must be { noise?, strength?, size?, seed?, lowerHalf? }.");
    }
    const asked = wanted as Readonly<Record<string, unknown>>;
    const relief: SolidRelief = solid.relief ?? { noise: "perlin", strength: 0, size: 10, seed: 1 };
    const seed = asked["seed"] ?? relief.seed;
    const [low, high] = SOLID_RELIEF_LIMITS.seed;
    if (!Number.isInteger(seed) || (seed as number) < low || (seed as number) > high) {
      throw new Error(`relief.seed must be a whole number from ${low} to ${high}.`);
    }
    if (asked["lowerHalf"] !== undefined && typeof asked["lowerHalf"] !== "boolean") {
      throw new Error("relief.lowerHalf must be true or false.");
    }
    const made = {
      noise: ofList(asked["noise"] ?? relief.noise, RELIEF_NOISES, "relief.noise"),
      strength: ofList(asked["strength"] ?? relief.strength, RELIEF_STRENGTHS, "relief.strength"),
      size: ofList(asked["size"] ?? relief.size, RELIEF_SIZES, "relief.size"),
      seed: seed as number,
    };
    const lowerHalf = asked["lowerHalf"] ?? relief.lowerHalf === true;
    const { relief: _, ...rest } = solid;
    solid = made.strength > 0 ? { ...rest, relief: lowerHalf === true ? { ...made, lowerHalf: true } : made } : rest;
  }
  if (given["reliefOn"] !== undefined) {
    if (typeof given["reliefOn"] !== "boolean") {
      throw new Error("reliefOn must be true or false.");
    }
    const { relief, reliefOff: _, ...block } = solid;
    const kept = relief ?? { noise: "perlin", strength: 0, size: 10, seed: 1 };
    // On: a smooth block gets a visible relief at once; off: its settings kept, greyed.
    solid = given["reliefOn"] ? { ...block, relief: kept.strength > 0 ? kept : { ...kept, strength: 2 } } : relief === undefined ? block : { ...block, relief, reliefOff: true };
  }
  if (given["material"] !== undefined) {
    // A Dig block's material, the one it takes away: one of the mod's Write blocks' (the only ones it digs; viewer.ts
    // `digMaterialLines`). A Write block's is chosen in a palette: set_material.
    if (solid.effect !== "dig") {
      throw new Error("Only a Dig block takes its material here; a Write block's is chosen with set_material, and an Erase block has none.");
    }
    const offered = new Set([solid.material]);
    for (const other of next.placements) {
      if (isVoxelSolid(other) && voxelSolidOf(other).effect === "write") {
        offered.add(voxelSolidOf(other).material);
      }
    }
    solid = { ...solid, material: ofList(given["material"], [...offered].sort((a, b) => a.localeCompare(b)), "material (one of the Write blocks' materials)") };
  }
  next = withVoxelSolid(next, placement.id, solid);
  if (given["cellSize"] !== undefined) {
    if (solid.effect !== "write") {
      throw new Error("Only a Write block has a cell size.");
    }
    const size = ofList(given["cellSize"], PIECE_CELL_SIZES, "cellSize");
    next = withPlacementCellSize(next, placement.id, size === DEFAULT_PIECE_CELL_SIZE ? null : size);
  }
  // Its name, as Properties' Name field: up to VOXEL_SOLID_NAME_MAX characters; "" gives back its automatic one.
  if (given["name"] !== undefined) {
    if (typeof given["name"] !== "string" || given["name"].trim().length > VOXEL_SOLID_NAME_MAX) {
      throw new Error(`name must be a text of at most ${VOXEL_SOLID_NAME_MAX} characters ("" gives back the automatic name).`);
    }
    next = withVoxelSolidLabel(next, placement.id, given["name"]);
  }
  return next;
}

// ---------- Pin, groups, copy and paste (Properties' pin; Create's right-click menu) ----------

export function withElementPinned(document: ModDocument, id: unknown, pinned: unknown): ModDocument {
  const placement = elementOf(document, id);
  if (typeof pinned !== "boolean") {
    throw new Error("pinned must be true or false.");
  }
  return withPlacementPinned(document, placement.id, pinned);
}

export function idsOf(document: ModDocument, ids: unknown): string[] {
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === "string")) {
    throw new Error("ids must be a list of element ids.");
  }
  for (const id of ids) {
    elementOf(document, id);
  }
  return ids as string[];
}

/** The elements named (and whole groups they belong to) made one new group: two at least, not already one whole group. */
export function withElementsGrouped(document: ModDocument, ids: unknown): { document: ModDocument; name: string; members: string[] } {
  const chosen = idsOf(document, ids);
  if (chosen.length < 2) {
    throw new Error("A group needs two elements or more.");
  }
  if (groupOfSelection(document, chosen) !== null) {
    throw new Error(`These elements are already the group ${groupOfSelection(document, chosen) ?? ""}.`);
  }
  refuse(groupProblem(document, chosen));
  const made = withGroup(document, chosen);
  if (made === null) {
    throw new Error("A group needs two elements or more.");
  }
  return { ...made, members: groupMembers(made.document, made.name) };
}

/** Create's right-click "Add to catalogue": a whole group kept among the user's builds (its picture is the window's). */
export function buildToAdd(document: ModDocument, group: unknown, addedAt: string): Build {
  const build = typeof group === "string" ? buildOfGroup(document, group, addedAt) : null;
  if (build === null) {
    throw new Error("group must be the name of a group of two elements or more (describe_mod): group_elements or bake_together makes one.");
  }
  return build;
}

/** The reason the window's menu gives when it greys a line. */
function refuse(problem: BakeProblem | null): void {
  if (problem !== null) {
    throw new Error(bakeProblemText(problem));
  }
}

/** Create's right-click "Bake together": Write blocks made one piece of the mod (`ids`, or the whole `group`). */
export function withBlocksBaked(document: ModDocument, input: Readonly<Record<string, unknown>>): { document: ModDocument; name: string; members: string[] } {
  if ((input["ids"] === undefined) === (input["group"] === undefined)) {
    throw new Error("Give ids (Write blocks) or group (a group's name), one of the two.");
  }
  const chosen = input["group"] === undefined ? idsOf(document, input["ids"]) : groupMembers(document, groupOf(document, input["group"]));
  const whole = groupOfSelection(document, chosen);
  if (whole !== null && bakedMembers(document.placements, whole).length > 0) {
    throw new Error(`These blocks are already baked together (${whole}).`);
  }
  refuse(bakeProblem(document, chosen));
  const made = withBakedTogether(document, chosen);
  if (made === null) {
    throw new Error("These blocks cannot be baked together.");
  }
  return { document: made.document, name: made.name, members: groupMembers(made.document, made.name) };
}

/** Create's right-click "Bake apart": each block of the group is a piece of its own again (they stay a group). */
export function withBlocksApart(document: ModDocument, group: unknown): { document: ModDocument; name: string; scripts: number; first: string } {
  const name = groupOf(document, group);
  const [first] = bakedMembers(document.placements, name);
  if (first === undefined) {
    throw new Error(`${name} is not baked together.`);
  }
  return { document: withBakedApart(document, name), name, scripts: scriptsUsing(document, name), first: first.id };
}

/**
 * Properties' "Not affected by rain", on the elements `ids` (a block baked with others: the whole piece). `isPiece`:
 * whether a copy is a voxel piece; the rains are painted on nothing else of the game's.
 */
export function withRainChoice(
  document: ModDocument,
  input: Readonly<Record<string, unknown>>,
  isPiece: (placement: ModPlacement) => boolean,
): { document: ModDocument; changed: string[] } {
  const notAffected = input["notAffected"];
  if (typeof notAffected !== "boolean") {
    throw new Error("notAffected must be true or false.");
  }
  const changed = new Set<string>();
  for (const id of idsOf(document, input["ids"])) {
    const placement = elementOf(document, id);
    const takesRain = isVoxelSolid(placement) ? voxelSolidOf(placement).effect === "write" : modelOfPlacement(document, placement) !== null || isPiece(placement);
    if (!takesRain) {
      throw new Error(`${placement.label} (${id}) takes no rain: a rain is painted on Write blocks, copies of voxel pieces and imported models only.`);
    }
    for (const member of bakedGroupOf(document.placements, id)?.members ?? [placement]) {
      changed.add(member.id);
    }
  }
  return { document: [...changed].reduce((next, id) => withNotAffectedByRain(next, id, notAffected), document), changed: [...changed] };
}

/** What the AI is told of a group baked apart: the scripts that used the piece now use one block only. */
export function bakedApartAnswer({ name, scripts, first }: { readonly name: string; readonly scripts: number; readonly first: string }): object {
  return { bakedApart: name, ...(scripts === 0 ? {} : { note: `${scripts} script${scripts === 1 ? "" : "s"} used the piece: now only its first block, ${first}.` }) };
}

export function groupOf(document: ModDocument, name: unknown): string {
  if (typeof name !== "string" || groupMembers(document, name).length === 0) {
    throw new Error(`The mod has no group ${String(name)}.`);
  }
  return name;
}

/** Create's right-click "Rename…": an element's name (`id`) or a group's (`group`), one of the two. */
export function withElementRenamed(document: ModDocument, input: Readonly<Record<string, unknown>>): { document: ModDocument; from: string; name: string } {
  if ((input["id"] === undefined) === (input["group"] === undefined)) {
    throw new Error("Give id (an element) or group (a group's name), one of the two.");
  }
  const placement = input["id"] === undefined ? null : elementOf(document, input["id"]);
  const longest = placement !== null && isScriptBlock(placement) ? SCRIPT_NAME_MAX : ELEMENT_NAME_MAX;
  const name = typeof input["name"] === "string" ? elementName(input["name"], longest) : null;
  if (name === null) {
    throw new Error(`name must be a text of 1 to ${longest} characters.`);
  }
  if (placement !== null) {
    if (isFixedPlacement(placement)) {
      throw new Error(`${placement.label} is the sublayer's own: it keeps its name.`);
    }
    return { document: withPlacementRenamed(document, placement.id, name), from: placement.label, name };
  }
  const group = groupOf(document, input["group"]);
  if (name !== group && groupNames(document).includes(name)) {
    throw new Error(`Another group has the name ${name}.`);
  }
  return { document: withGroupRenamed(document, group, name), from: group, name };
}

/** Create's right-click "Add to group…": the elements named join a group that exists. */
export function withElementsAdded(document: ModDocument, ids: unknown, group: unknown): { document: ModDocument; name: string; members: string[]; added: number } {
  const name = groupOf(document, group);
  const joining = idsOf(document, ids).filter((id) => elementOf(document, id).group !== name);
  if (joining.length === 0) {
    throw new Error(`These elements are already in the group ${name}.`);
  }
  refuse(joinProblem(document, joining, name));
  const made = withAddedToGroup(document, joining, name);
  return { document: made, name, members: groupMembers(made, name), added: joining.length };
}

export function withGroupEnded(document: ModDocument, name: unknown): ModDocument {
  return withoutGroup(document, groupOf(document, name));
}

/** What Copy takes: the elements named, as they are now (not the tunnels, the floor boxes, the intro camera), with their imported assets. */
export interface Clipboard {
  readonly placements: readonly ModPlacement[];
  readonly assets: readonly CatalogueAsset[];
}

export function clipboardOf(document: ModDocument, ids: unknown): Clipboard {
  const placements = copiedPlacements(document, idsOf(document, ids));
  if (placements.length === 0) {
    throw new Error("None of these elements can be copied (tunnels, floor boxes and the intro camera cannot).");
  }
  return { placements, assets: [...new Set(placements.map((placement) => placement.assetKey))].flatMap((key) => modAssetOf(document, key) ?? []) };
}

/** Where pasted copies go without a pointer: beside the ones copied (metres along X; viewer.ts `PASTE_STEP`). */
export const PASTE_STEP = 10;

/** The clipboard pasted, moved by `offset` (a group copied whole becomes a new group). */
export function withClipboardPasted(document: ModDocument, clipboard: Clipboard | null, offset: unknown): { document: ModDocument; ids: string[] } {
  if (clipboard === null || clipboard.placements.length === 0) {
    throw new Error("Nothing to paste: copy elements first.");
  }
  const moved = offset === undefined ? ([PASTE_STEP, 0, 0] as const) : vectorOf(offset, "offset");
  return withPastedPlacements(clipboard.assets.reduce(withModAsset, document), clipboard.placements, [...moved]);
}

// ---------- The world limit's Properties ----------

/** The document with its world limit moved or sized (metres), and what it is then. */
export function withWorldLimitSet(document: ModDocument, given: Readonly<Record<string, unknown>>): { document: ModDocument; told: { group: string; center: Vec3; size: Vec3 } } {
  const limit = worldLimitOf(document);
  if (limit === null) {
    throw new Error(document.kind === "sublayer" ? "The invisible wall is in no group: change it alone (transform_element)." : "Only a sublayer has a world limit.");
  }
  const { center, size } = given;
  if (center === undefined && size === undefined) {
    throw new Error("Give center, size, or both.");
  }
  const [low, high] = WORLD_LIMIT_SIZE_LIMITS;
  const sides = size === undefined ? undefined : vectorOf(size, "size");
  if (sides?.some((side) => side < low || side > high)) {
    throw new Error(`size must be ${low} to ${high} metres on each side.`);
  }
  const next = withWorldLimitChanged(document, { ...(center === undefined ? {} : { center: vectorOf(center, "center") }), ...(sides === undefined ? {} : { size: sides }) });
  const wall = worldLimitOf(next)?.wall ?? limit.wall;
  return { document: next, told: { group: limit.group, center: wall.position, size: wall.scale.map((side) => side * FLOOR_BOX_METRES) as unknown as Vec3 } };
}

// ---------- The World mood block's Properties ----------

/**
 * The document with a World mood block's choices changed: what it takes away (fog, actorDecor; glow and confetti
 * on a sublayer), its preset ("none": the level's own mood back) and its mist (noMist), as its Properties offer them.
 */
export function withWorldResetChanged(document: ModDocument, id: unknown, given: Readonly<Record<string, unknown>>): ModDocument {
  const placement = elementOf(document, id);
  if (!isWorldResetBlock(placement)) {
    throw new Error(`${placement.label} is not a World mood block.`);
  }
  let reset = worldResetOf(placement);
  const yesOrNo = (key: string): boolean => {
    if (typeof given[key] !== "boolean") {
      throw new Error(`${key} must be true or false.`);
    }
    return given[key];
  };
  for (const [key, choice] of [["fog", "fog"], ["actorDecor", "actorDecor"], ["glow", "glow"], ["confetti", "effect"]] as const) {
    if (given[key] === undefined) {
      continue;
    }
    if ((choice === "glow" || choice === "effect") && document.kind !== "sublayer") {
      throw new Error(`The ${key} is a sublayer's: a game layer's World mood has no ${key}.`);
    }
    reset = withTakenAway(reset, choice, yesOrNo(key));
  }
  if (given["preset"] !== undefined) {
    if (document.kind !== "sublayer") {
      throw new Error("Only a sublayer's World mood has a mood.");
    }
    const keys = ["none", ...MOOD_PRESETS.map((preset) => preset.key)];
    const preset = MOOD_PRESETS.find((candidate) => candidate.key === ofList(given["preset"], keys, "preset"));
    const { mood: _, ...rest } = reset;
    // A preset sets its mood, fills its settings and takes the glow away (the presets were made so).
    reset = preset === undefined ? rest : { ...rest, glow: true, mood: { ...presetMood(preset), settings: preset.settings } };
  }
  // After the preset, which has a mist of its own.
  if (given["noMist"] !== undefined) {
    if (document.kind !== "sublayer") {
      throw new Error("Only a sublayer's World mood has a mist.");
    }
    reset = withoutMist(reset, yesOrNo("noMist"));
  }
  return withWorldReset(document, placement.id, reset);
}

// ---------- The Water block's Properties ----------

/** The document with a Water block's type (normal, poison, icy) or look (one of the game's surfaces) changed. */
export function withWaterChanged(document: ModDocument, id: unknown, given: Readonly<Record<string, unknown>>): ModDocument {
  const placement = elementOf(document, id);
  if (!isWaterBlock(placement)) {
    throw new Error(`${placement.label} is not a Water block.`);
  }
  const water = waterOf(placement);
  return withWater(document, placement.id, {
    type: given["type"] === undefined ? water.type : ofList(given["type"], WATER_TYPES, "type"),
    look: given["look"] === undefined ? water.look : ofList(given["look"], WATER_LOOKS, "look"),
  });
}

// ---------- The Barrel's Properties (viewer.ts `showBarrelDetails`) ----------

/** How far a barrel shoots, as its Properties show it (metres, 2 decimals). */
function shownReach(placement: ModPlacement): { distance: number; rise: number } {
  const { distance, rise } = barrelReach(placement);
  return { distance: Math.round(distance * 100) / 100, rise: Math.round(rise * 100) / 100 };
}

/** A barrel's shot as `set_barrel` takes it, and how far it goes. */
function shownBarrel(placement: ModPlacement): object {
  const { to, itself, landing: _, arcHeight, straight, ...shot } = barrelOf(placement);
  const { landing, lean } = flightOf(placement);
  // With its base: no arc, but a lean.
  const line = shot.alone === true ? { arcHeight, straight } : { leans: Math.round(lean * 10) / 10 };
  return { landing, ...line, ...shot, shootTo: to?.id ?? null, shootsByItself: itself === true, ...shownReach(placement) };
}

/**
 * The document with a barrel's shot changed, as its Properties offer it: its landing ([x, y, z], the Landing fields or
 * the ring's grip), what it shoots to (`shootTo`: the id of a barrel or of an element, null for a place), its arc height
 * (0 to 200 m), its checkboxes fast, straight and slow, its type (alone), and whether it shoots by itself. `topOf`: where
 * DK lands on an element when no landing is given (null: not known here).
 */
export function withBarrelChanged(document: ModDocument, id: unknown, given: Readonly<Record<string, unknown>>, topOf: (element: ModPlacement) => Vec3 | null = () => null): ModDocument {
  const placement = elementOf(document, id);
  if (!isBarrel(placement)) {
    throw new Error(`${placement.label} is not a Barrel.`);
  }
  const shot = barrelOf(placement);
  const flag = (key: "fast" | "straight" | "slow" | "alone" | "shootsByItself"): boolean => {
    const read = given[key];
    if (read === undefined) {
      return shot[key === "shootsByItself" ? "itself" : key] === true;
    }
    if (typeof read !== "boolean") {
      throw new Error(`${key} must be true or false.`);
    }
    return read;
  };
  const [low, high] = BARREL_ARC_LIMITS;
  const arcHeight = given["arcHeight"];
  if (arcHeight !== undefined && (typeof arcHeight !== "number" || !Number.isFinite(arcHeight) || arcHeight < low || arcHeight > high)) {
    throw new Error(`arcHeight must be a number from ${low} to ${high} (metres).`);
  }
  const landing = given["landing"] === undefined ? null : vectorOf(given["landing"], "landing");
  const changed: BarrelShot = {
    landing: landing ?? shot.landing,
    arcHeight: typeof arcHeight === "number" ? arcHeight : shot.arcHeight,
    fast: flag("fast"),
    straight: flag("straight"),
    ...(flag("slow") ? { slow: true } : {}),
  };
  if (given["shootsByItself"] === true && !flag("alone")) {
    throw new Error("A barrel with its base always waits for the player: shootsByItself is for the barrel alone (alone: true).");
  }
  if (!flag("alone") && (arcHeight !== undefined || given["straight"] === false)) {
    throw new Error("A barrel with its base leans at its landing and shoots straight: arcHeight and straight are for the barrel alone (alone: true).");
  }
  const settled = withItself(withAlone(changed, flag("alone")), flag("shootsByItself"));
  const shootTo = given["shootTo"];
  if (shootTo === undefined) {
    // A landing given is a place; else what it shoots to stays.
    return withBarrel(document, placement.id, withTarget(settled, landing === null ? (shot.to ?? null) : null));
  }
  if (shootTo === null) {
    return withBarrel(document, placement.id, withTarget(settled, null));
  }
  const target = elementOf(document, shootTo);
  if (isBarrel(target)) {
    if (barrelOf(target).alone !== true) {
      throw new Error(`${target.label} has a base: DK would land on it, not in it. shootTo takes a barrel alone (alone: true).`);
    }
    const aimed = withBarrel(document, placement.id, withTarget(settled, null));
    if (!nextBarrels(aimed, placement.id).includes(target)) {
      const isLow = !shootsRightAt({ position: placement.position, barrel: settled }, target.position);
      throw new Error(`${placement.label} cannot shoot into ${target.label}: ${isLow ? `with its base it leans ${BASE_LEAN_LIMIT}° from straight up at most, and that barrel is too low for it` : "the chain would come back to it"}.`);
    }
    if (landing !== null) {
      throw new Error("shootTo a barrel: DK flies into it, no landing is given.");
    }
    return withBarrel(document, placement.id, withTarget(settled, { kind: "barrel", id: target.id }));
  }
  if (!canLandOn(target)) {
    throw new Error(`DK cannot land on ${target.label}: shootTo takes a Barrel, a Write block, a model or an element of the game.`);
  }
  const point = landing ?? topOf(target);
  if (point === null) {
    throw new Error(`Without the editor's window the top of ${target.label} is not known: give landing too, the point of it DK lands on.`);
  }
  return withBarrelToElement(withBarrel(document, placement.id, settled), placement.id, target, point);
}

// ---------- A custom rain's Properties (viewer.ts `showCustomRainDetails`) ----------

/** The shapes of a rain's area, as its Properties name them. */
const RAIN_SHAPES = { box: "AreaCubeCenter", cylinder: "AreaCylinderBase" } as const;

/**
 * The document with a custom rain's settings changed, as its Properties offer them (its material: `set_material`):
 * `shape` box or cylinder (the same space: its base moves), its sliders within their limits and by their steps (the dig
 * depth for a digging rain only, as the slider shows only then), `seed` and `priority` whole numbers, `behaviour` paint,
 * onTop or dig, and `target` the slot it falls on: null for any, else one of `targets` (the slots of the mod's pieces
 * and those its rains leave, as the "Falls on" list).
 */
export function withRainChanged(document: ModDocument, id: unknown, given: Readonly<Record<string, unknown>>, targets: readonly string[]): ModDocument {
  const placement = elementOf(document, id);
  if (!isCustomRain(placement)) {
    throw new Error(`${placement.label} is not a custom rain.`);
  }
  let changed = document;
  if (given["shape"] !== undefined) {
    const shape = ofList(given["shape"], Object.keys(RAIN_SHAPES) as (keyof typeof RAIN_SHAPES)[], "shape");
    changed = withCustomRainModel(changed, placement.id, RAIN_SHAPES[shape]);
  }
  const current = customRainOf(changed.placements.find((candidate) => candidate.id === placement.id) ?? placement);
  const next: { -readonly [Key in keyof CustomRain]: CustomRain[Key] } = { ...current };
  if (given["behaviour"] !== undefined) {
    next.behaviour = ofList(given["behaviour"], RAIN_BEHAVIOURS, "behaviour");
  }
  for (const key of Object.keys(CUSTOM_RAIN_STEPS) as (keyof typeof CUSTOM_RAIN_STEPS)[]) {
    const read = given[key];
    if (read === undefined) {
      continue;
    }
    if (key === "digDepth" && next.behaviour !== "dig") {
      throw new Error("Only a digging rain (behaviour dig) has a digDepth.");
    }
    const [low, high] = CUSTOM_RAIN_LIMITS[key];
    const step = CUSTOM_RAIN_STEPS[key];
    if (typeof read !== "number" || read < low || read > high || Math.abs((read - low) / step - Math.round((read - low) / step)) > 1e-6) {
      throw new Error(`${key} must be ${low} to ${high}, by ${step}.`);
    }
    next[key] = read;
  }
  for (const key of ["seed", "priority"] as const) {
    const read = given[key];
    if (read === undefined) {
      continue;
    }
    const [low, high] = CUSTOM_RAIN_LIMITS[key];
    if (typeof read !== "number" || !Number.isInteger(read) || read < low || read > high) {
      throw new Error(`${key} must be a whole number, ${low} to ${high}.`);
    }
    next[key] = read;
  }
  if (given["target"] !== undefined) {
    const target = given["target"];
    const offered = current.target === null || targets.includes(current.target) ? targets : [...targets, current.target];
    if (target !== null && (typeof target !== "string" || !offered.includes(target))) {
      throw new Error(`target must be null (any material) or one of the slots it can fall on: ${offered.length === 0 ? "none" : offered.join(", ")}.`);
    }
    next.target = target;
  }
  return withCustomRain(changed, placement.id, next);
}

// ---------- A region's Properties (viewer.ts `showRegionDetails`) ----------

function regionElementOf(document: ModDocument, id: unknown): ModPlacement {
  const placement = elementOf(document, id);
  if (!isRegion(placement)) {
    throw new Error(`${placement.label} is not a region.`);
  }
  return placement;
}

/** The document, or the refusal the window shows, thrown. */
const orRefused = (made: ModDocument | RegionRefusal): ModDocument => {
  if (typeof made === "string") {
    throw new Error(REGION_REFUSALS[made]);
  }
  return made;
};

/** A list of task numbers (counted from 0, as describe_mod lists them). */
function taskIndexes(value: unknown, what: string): number[] {
  if (!Array.isArray(value) || !value.every((index) => typeof index === "number" && Number.isInteger(index))) {
    throw new Error(`${what} must be a list of task numbers, counted from 0.`);
  }
  return value;
}

/**
 * The document with a region's Properties changed, as the window offers them: its `name`, `color`, `description`, and
 * its To do list (`done` and `undone`: the tasks ticked or unticked; `removeTasks`: those taken away; `addTasks`: the
 * texts added at the end). Task numbers count from 0 in the list before this change; with the window's refusals.
 */
export function withRegionChanged(document: ModDocument, id: unknown, given: Readonly<Record<string, unknown>>): ModDocument {
  const placement = regionElementOf(document, id);
  let next = document;
  const name = given["name"];
  if (name !== undefined) {
    if (typeof name !== "string") {
      throw new Error("name must be a text.");
    }
    next = orRefused(withRegionNamed(next, placement.id, name));
  }
  if (given["color"] !== undefined) {
    next = withRegionColor(next, placement.id, ofList(given["color"], REGION_COLOR_NAMES, "color"));
  }
  const description = given["description"];
  if (description !== undefined) {
    if (typeof description !== "string") {
      throw new Error("description must be a text.");
    }
    next = orRefused(withRegionDescription(next, placement.id, description));
  }
  for (const [key, done] of [
    ["done", true],
    ["undone", false],
  ] as const) {
    if (given[key] !== undefined) {
      for (const index of taskIndexes(given[key], key)) {
        next = orRefused(withRegionTaskDone(next, placement.id, index, done));
      }
    }
  }
  if (given["removeTasks"] !== undefined) {
    // From the last: the numbers stay those of the list before the change.
    for (const index of [...new Set(taskIndexes(given["removeTasks"], "removeTasks"))].sort((a, b) => b - a)) {
      next = orRefused(withRegionTaskRemoved(next, placement.id, index));
    }
  }
  const added = given["addTasks"];
  if (added !== undefined) {
    if (!Array.isArray(added) || !added.every((task) => typeof task === "string")) {
      throw new Error("addTasks must be a list of texts.");
    }
    for (const task of added) {
      next = orRefused(withRegionTaskAdded(next, placement.id, task));
    }
  }
  return next;
}

/** The elements of the mod inside a region (the window's "Inside" list): the tunnels first, then the copies. */
export function regionElementsView(document: ModDocument, id: unknown): object {
  const placement = regionElementOf(document, id);
  const cards = new Map(document.placements.map((candidate) => [candidate.id, candidate.assetKey]));
  return {
    region: placement.label,
    box: regionBox(placement),
    inside: elementsInside(document, placement.id).map((element) => ({ ...element, card: cards.get(element.id) ?? "tunnel" })),
  };
}
