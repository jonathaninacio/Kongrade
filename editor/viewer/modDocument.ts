/**
 * The mod the Create environment builds: a map of its own, shown alone in Create, independent from
 * the game's maps (the patcher installs it under one). Plain data, without dependencies: the window and the tests use it.
 *
 * The first kind is the **sublayer**: an arrival tunnel at the top and an exit tunnel at the bottom (radius 15, the
 * standard passage between sublayers), each shown as a ring; the level's limits will extend them up and down later.
 *
 * The second is the **game layer**, only in the risky mode: a stratum of one of the
 * game's own maps, the one View showed when "Risk it" was pressed, changed and added to in Create. A mod made from it
 * is risky (its patch says `"risky": true`): it changes the game's base strata.
 */

import { dataNumber } from "../../core/formats/numbers.ts";
import { readDialogue, type NpcDialogue } from "./npcDialogue.ts";
import { readGameName, type GameName, type GameNameKind } from "./gameName.ts";
import { isMoodValue, OWN_MOOD, type MoodValues } from "../../core/game/moodSettings.ts";
import { withClearAir } from "./moodControls.ts";
import { RAINFALL_AREA_MODELS, type RainfallAreaModel } from "../../core/voxel/rainfallAreas.ts";
import { SOLID_EFFECTS, SOLID_FORMS, readSolidRelief, SOLID_ROUNDING_LIMITS, SOLID_SIDES_LIMITS, type SolidEffect, type SolidForm, type SolidRelief } from "../../core/voxel/solids.ts";
import { readScript, type Script } from "./scriptBlock.ts";
import { isRegion, readRegion, regionSize, type Region } from "./regionBlock.ts";
import { isTriggerArea, triggerAreaSize } from "./triggerArea.ts";
import { dangerZoneSize, isDangerZone } from "./dangerZone.ts";
import { sublayerDeathZone, sublayerWorldWall } from "../../core/bnzon/sublayerShared.ts";
import { aimedBarrel, readBarrel, withBarrelsFollowing, withTarget, type BarrelShot, type BarrelTarget } from "./barrelBlock.ts";
import { cameraPlace, readLookAt, uprightCamera } from "./cameraBlock.ts";
import { modAsset, readModAsset, type CatalogueAsset } from "./assetCatalogue.ts";

export type Vec3 = readonly [number, number, number];

/** The standard hole between two sublayers (chosen in game on 2026-12-02). */
export const TUNNEL_RADIUS = 15;

/**
 * A tunnel's mouth: where it opens (the top of its ring in Create, the top of its tube in the game: what you see is what
 * the game gets), its radius, and its direction (degrees around the vertical: the player lands facing it).
 */
export interface Tunnel {
  readonly position: Vec3;
  readonly radius: number;
  readonly direction: number;
}

/**
 * A copy of a catalogue asset placed in the mod: the asset's key in the catalogue, its name, where its element is, how
 * it is turned (degrees, as the game's Rotate) and stretched (as the game's Scale); a group's parts follow its element.
 */
export interface ModPlacement {
  readonly id: string;
  readonly assetKey: string;
  readonly label: string;
  readonly position: Vec3;
  readonly rotation: Vec3;
  readonly scale: Vec3;
  /** Pinned at the top of Create's list, under the two tunnels (always first). */
  readonly pinned: boolean;
  /**
   * A RecycleVoxel pair only (RECYCLE_VOXEL_KEY): box B, where box A's matter goes (the game's RecycleTarget link);
   * box A is the placement itself. A box's scale is its size in metres.
   */
  readonly target?: PlacementTransform;
  /** A copy of a game NPC whose conversation is a simple balloon: its lines and their switches (editor/viewer/npcDialogue.ts). */
  readonly dialogue?: NpcDialogue;
  /** A copy of a game banana: its name in the banana collection, in every language (editor/viewer/bananaName.ts). */
  readonly bananaName?: GameName;
  /** A copy of a game checkpoint: its name on the map, in every language (editor/viewer/checkpointName.ts). */
  readonly checkpointName?: GameName;
  /**
   * A copy of a voxel piece: the size of the cells (metres) the piece is made again on, with the rains painted on it
   * (absent: `DEFAULT_PIECE_CELL_SIZE`). Read by Create's terrain preview and by the patcher's derived piece.
   */
  readonly cellSize?: number;
  /**
   * A copy of a voxel piece: the material slot each of its own slots becomes ("Rock_Type_00" → "Grass_Type_01"; a slot
   * absent keeps its material). Two slots may become the same one: they are joined.
   */
  readonly materials?: Readonly<Record<string, string>>;
  /**
   * A copy of a voxel piece: the palette its slots pick in, by the game's preset name ("MeltLevel00"); absent: the
   * palette of the map it was captured in. A piece has one palette: choosing a material of another one changes it
   * for every slot. The patcher gives the scene that palette's key.
   */
  readonly palette?: string;
  /** A copy of a voxel element: its "Priority" (absent: the game's own). Written into the copy by the patcher. */
  readonly priority?: number;
  /**
   * A Write block, a copy of a voxel piece or of an imported model ("Not affected by rain"): no rain
   * of the mod is painted on it. The pieces under it and beside it keep their own.
   */
  readonly notAffectedByRain?: true;
  /**
   * A copy of rains (one, or a group): how deep each rain digs (map metres), by the Id of its element (the copy's own
   * or one of its group's); a rain absent or at 0 does not dig (`RainfallPaint.digDepth`).
   */
  readonly digDepths?: Readonly<Record<string, number>>;
  /**
   * An ungrouped copy (editor/viewer/placementAsset.ts): the Id of the one element of its group asset it places (absent:
   * the whole asset).
   */
  readonly element?: string;
  /**
   * A copy of an NPC: the wait it plays (its row's "WaitAnim", a place in the game's list of waits for its kind of NPC;
   * absent: the game's own). Written into the copy by the patcher.
   */
  readonly waitAnim?: number;
  /**
   * The group the copy belongs to in Create ("Group001"…), made by the user from a selection (the right-click menu,
   * "Group"): its members are selected, moved, turned and stretched together, and listed in one fold. Absent: none. A
   * group is only for the editor: the game gets each copy where it is, unless the group is baked (`baked`).
   */
  readonly group?: string;
  /**
   * A Write block only: baked together with the other blocks of its group, all marked so (editor/viewer/bakeTogether.ts):
   * they are one voxel piece in the game. Never without `group`.
   */
  readonly baked?: true;
  /** A World mood block only: what it takes away (absent: `DEFAULT_WORLD_RESET`). */
  readonly worldReset?: WorldReset;
  /** A custom rain only: its settings (absent: `DEFAULT_CUSTOM_RAIN`). */
  readonly customRain?: CustomRain;
  /** A Water block only: its type and its look (absent: `DEFAULT_WATER`). */
  readonly water?: Water;
  /** An intro or return camera's two cameras (absent: the game's framing, `DEFAULT_INTRO_CAMERAS`). */
  readonly introCameras?: IntroCameras;
  /** A return camera only: it shows what the intro camera shows, its own cameras put aside (absent: its own). */
  readonly sameAsIntro?: true;
  /**
   * A Write / Erase / Dig block only: its form, its effect and a Write block's material (absent: `DEFAULT_VOXEL_SOLID`).
   * Its palette is the placement's `palette`, its cell size the placement's `cellSize`.
   */
  readonly solid?: VoxelSolid;
  /**
   * The switches of the mod in the copy's switch slots (editor/viewer/switchLinks.ts): slot key → switch id ("appear" →
   * "s1"). Absent: none.
   */
  readonly switchLinks?: Readonly<Record<string, string>>;
  /** A Script block only: its chain of events (editor/viewer/scriptBlock.ts; absent: `DEFAULT_SCRIPT`). */
  readonly script?: Script;
  /**
   * A Region block only: its colour, description and tasks (editor/viewer/regionBlock.ts; absent: `DEFAULT_REGION`). Its
   * name is the label, its scale its size in metres; never exported.
   */
  readonly region?: Region;
  /**
   * A Barrel only: its shot, its landing in the mod's frame (editor/viewer/barrelBlock.ts; absent: the new barrel's).
   * The barrel faces its landing: its rotation follows it.
   */
  readonly barrel?: BarrelShot;
  /** A Camera only: the point it looks at, in the mod's frame (editor/viewer/cameraBlock.ts). */
  readonly lookAt?: Vec3;
}

/** The highest place in a list of waits (the game's longest has 16). */
export const WAIT_ANIM_MAX = 255;

/**
 * The game's piece types (Voxel/VoxelPartsType) by the cell size they are drawn on: the type, not the data, sets how
 * finely the game draws a piece (import batch 2, 2026-12-08: blades of 0.6 m kept apart at 0.5
 * and 0.8 m, partly lost at 1 and 1.2 m, one wall at 1.5 m). The 0.5 m type is MapObj50cm (a MapObjDefault on cells
 * of 0.5 m, shown on the in-game map), not SculptureSceneMapObj (until 2026-12-08: its `IsDisplayOnMap` is false, and
 * the map left those pieces out). A voxel piece of the mod (a copied piece made again, an imported model) is made on
 * one of these sizes and gets its type.
 */
export const PIECE_TYPES: Readonly<Record<string, string>> = {
  "0.5": "MapObj50cm",
  "0.8": "MapObjDefault80cm",
  "1": "MapObjDefault",
  "1.2": "MapObjDefault120cm",
  "1.5": "MapObjDefault150cm",
};
/** The cell sizes a voxel piece of the mod can be made on: those of the game's piece types. */
export const PIECE_CELL_SIZES = [0.5, 0.8, 1, 1.2, 1.5] as const;
/**
 * Sizes once offered for copied pieces (the sizes of the game's own pieces' data) that no piece type draws: read as the
 * nearest finer type's size, which is what the game drew them on anyway (2026-12-08).
 */
const OLD_PIECE_CELL_SIZES: Readonly<Record<string, number>> = { "0.25": 0.5, "0.75": 0.8 };

/** The game's piece type drawn on a cell size of `PIECE_CELL_SIZES`. */
export function pieceTypeOf(cellSize: number): string {
  const type = PIECE_TYPES[String(cellSize)];
  if (type === undefined) {
    throw new Error(`No piece type has cells of ${cellSize} m; the sizes are ${PIECE_CELL_SIZES.join(", ")} m.`);
  }
  return type;
}
/**
 * The cell size of a copied piece when none is chosen (the island in 0.5 m cells
 * was 560 KB, in 1.2 m 98 KB, and looked nearly the same).
 */
export const DEFAULT_PIECE_CELL_SIZE = 1.2;
/** A palette: a material preset of the game, by its name ("MeltLevel00"). */
const PALETTE_NAME = /^[A-Za-z0-9_]{1,64}$/;
/** A material slot of a piece ("Rock_Type_00"), as the patcher accepts them. */
export const MATERIAL_SLOT = /^[A-Za-z]+_Type_\d{2}$/;
/** The lowest and highest "Priority" a copy can be given. */
export const PRIORITY_RANGE = [-100000, 100000] as const;

/** The cell size a copied piece is made again on. */
export function cellSizeOf(placement: Pick<ModPlacement, "cellSize">): number {
  return placement.cellSize ?? DEFAULT_PIECE_CELL_SIZE;
}
/** The deepest a rain can dig (metres). */
export const DIG_DEPTH_MAX = 10;

/** A switch of the mod's own, named by the user: NPCs' lines listen to it (later, the mod's elements turn it on). */
export interface ModSwitch {
  readonly id: string;
  readonly name: string;
  /** Kept in the save (a "StageSwitchSave"), or the map's own until the player leaves it. */
  readonly saved: boolean;
}

/** The longest name of a mod's switch. */
export const SWITCH_NAME_MAX = 60;

/** The two tunnels of a sublayer. */
export type TunnelName = "arrival" | "exit";

/** What the move, rotate and scale tools change in a copy. */
export type PlacementTransform = Pick<ModPlacement, "position" | "rotation" | "scale">;

/**
 * What the mod says of itself (its name, number of layers, author, version, description, contact, website), as a
 * .bnzon header holds them: edited in Create's Properties with nothing selected (moved there from
 * View, which only opens the game's worlds now). Absent until the author fills one in.
 */
export interface ModInfo {
  readonly name: string;
  readonly layerCount: number;
  /** The layers' names, one per layer (empty texts: not named), in the patch's "sublayerNames". */
  readonly sublayerNames: readonly string[];
  readonly author: string;
  readonly version: string | null;
  readonly description: string | null;
  readonly contact: string | null;
  readonly website: string | null;
  /** What changed in this version (Kongrade Patcher shows it when it updates the mod); null: not said. */
  readonly releaseNotes: string | null;
  /**
   * The mod's hidden identity ("<author>/<name>" when it was first exported): the Ids of everything it adds come from it,
   * so that renaming the mod later keeps the player's save (bananas taken, switches) and the patcher sees an update.
   * Absent: not exported yet, the current author and name stand in (`modIdKey`).
   */
  readonly idKey?: string;
}

/** A mod's identity: its frozen `idKey`, else its author and name as they are now. */
export function modIdKey(info: Pick<ModInfo, "name" | "author" | "idKey">): string {
  return info.idKey ?? `${info.author.trim()}/${info.name.trim()}`;
}

/** The document with its identity frozen (once its details are complete); unchanged when it already has one. */
export function withFrozenIdKey(document: ModDocument): ModDocument {
  const info = document.info;
  if (info === undefined || info.idKey !== undefined || !isModInfoValid(info)) {
    return document;
  }
  return { ...document, info: { ...info, idKey: modIdKey(info) } };
}

export const EMPTY_MOD_INFO: ModInfo = { name: "", layerCount: 1, sublayerNames: [], author: "", version: null, description: null, contact: null, website: null, releaseNotes: null };

export interface SublayerDocument {
  readonly kind: "sublayer";
  readonly info?: ModInfo;
  /** The tunnel the player falls in by (open downward, at the top) and the one that leads lower (open upward, at the bottom). */
  readonly arrival: Tunnel;
  readonly exit: Tunnel;
  readonly placements: readonly ModPlacement[];
  /** The mod's own switches, in the order made. */
  readonly switches: readonly ModSwitch[];
  /** The 3D models made into pieces in the Import environment (absent: none). */
  readonly models?: readonly ImportedModel[];
  /** Its own copy of each catalogue asset its copies place, by key (absent: none; `withModAsset`). */
  readonly assets?: Readonly<Record<string, CatalogueAsset>>;
}

/** A stratum of one of the game's maps, opened in Create by "Risk it" (the risky mode): its map, scenario and sublayer. */
export interface GameLayerDocument {
  readonly kind: "gameLayer";
  readonly info?: ModInfo;
  readonly stage: string;
  /** Numbered from 1, as the game's scenarios. */
  readonly scenario: number;
  /** The other scenarios of its map that the mod is in, in order (absent: none; `withOtherScenarios`). */
  readonly alsoIn?: readonly number[];
  /** The sublayer View showed (its index), or null for all of them. */
  readonly sublayer: number | null;
  readonly placements: readonly ModPlacement[];
  readonly switches: readonly ModSwitch[];
  readonly models?: readonly ImportedModel[];
  readonly assets?: Readonly<Record<string, CatalogueAsset>>;
}

export type ModDocument = SublayerDocument | GameLayerDocument;

/**
 * Each copy placed from the catalogue makes the mod keep its own copy of the asset: one per asset,
 * however many copies place it. The catalogue only keeps assets at hand: an asset taken out of it, or captured again,
 * changes nothing in a mod.
 */
export function withModAsset(document: ModDocument, asset: CatalogueAsset): ModDocument {
  if (document.assets?.[asset.key] !== undefined) {
    return document;
  }
  return { ...document, assets: { ...document.assets, [asset.key]: modAsset(asset) } };
}

/** The mod's own copy of the asset its copy places, or undefined (a built-in block, a model, or an asset it lacks). */
export function modAssetOf(document: ModDocument, key: string): CatalogueAsset | undefined {
  return document.assets?.[key];
}

/** The document keeping only the assets its copies still place (a saved session holds no others). */
export function withUsedAssetsOnly(document: ModDocument): ModDocument {
  if (document.assets === undefined) {
    return document;
  }
  const used = new Set(document.placements.map((placement) => placement.assetKey));
  const kept = Object.fromEntries(Object.entries(document.assets).filter(([key]) => used.has(key)));
  const { assets: _, ...rest } = document;
  return Object.keys(kept).length === 0 ? rest : { ...rest, assets: kept };
}

/** A document's own assets, read back (by key, each its own key). */
function readModAssets(value: unknown, where: string): Readonly<Record<string, CatalogueAsset>> {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object (key → asset).`);
  }
  const assets: Record<string, CatalogueAsset> = {};
  for (const [key, entry] of Object.entries(value)) {
    const asset = readModAsset(entry);
    if (asset === null || asset.key !== key) {
      throw new Error(`${where}["${key}"] must be an asset captured in View, under its own key.`);
    }
    assets[key] = asset;
  }
  return assets;
}

/**
 * The document with every place, turn and stretch kept to 3 decimals (core/formats/numbers.ts: a millimetre),
 * the tunnels' too. A placement already rounded stays the same object (the history compares them).
 */
export function withRoundedNumbers(document: ModDocument): ModDocument {
  const rounded = (vector: Vec3): Vec3 => [dataNumber(vector[0]), dataNumber(vector[1]), dataNumber(vector[2])];
  const same = (a: Vec3, b: Vec3): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  let changed = false;
  const placements = document.placements.map((placement) => {
    const position = rounded(placement.position);
    const rotation = rounded(placement.rotation);
    const scale = rounded(placement.scale);
    const landing = placement.barrel === undefined ? undefined : rounded(placement.barrel.landing);
    const sameLanding = landing === undefined || placement.barrel === undefined || same(landing, placement.barrel.landing);
    const lookAt = placement.lookAt === undefined ? undefined : rounded(placement.lookAt);
    const sameLookAt = lookAt === undefined || placement.lookAt === undefined || same(lookAt, placement.lookAt);
    if (same(position, placement.position) && same(rotation, placement.rotation) && same(scale, placement.scale) && sameLanding && sameLookAt) {
      return placement;
    }
    changed = true;
    return { ...placement, position, rotation, scale, ...(landing === undefined || placement.barrel === undefined ? {} : { barrel: { ...placement.barrel, landing } }), ...(lookAt === undefined ? {} : { lookAt }) };
  });
  const tunnel = (shown: Tunnel): Tunnel => {
    const position = rounded(shown.position);
    const direction = dataNumber(shown.direction);
    if (same(position, shown.position) && direction === shown.direction) {
      return shown;
    }
    changed = true;
    return { ...shown, position, direction };
  };
  const tunnels = document.kind === "sublayer" ? { arrival: tunnel(document.arrival), exit: tunnel(document.exit) } : {};
  return changed ? { ...document, placements, ...tunnels } : document;
}

/** The document with the mod's details (an empty text field stays absent: null). */
export function withModInfo(document: ModDocument, info: ModInfo): ModDocument {
  const optional = (value: string | null): string | null => (value === null || value.trim() === "" ? null : value);
  // The details form does not know the identity: it stays the document's.
  const idKey = info.idKey ?? document.info?.idKey;
  return {
    ...document,
    info: {
      ...info,
      ...(idKey === undefined ? {} : { idKey }),
      version: optional(info.version),
      description: optional(info.description),
      contact: optional(info.contact),
      website: optional(info.website),
      releaseNotes: optional(info.releaseNotes),
    },
  };
}

/** A mod's details are complete enough to name it: a name, an author, 1 layer or more. */
export function isModInfoValid(info: ModInfo): boolean {
  return info.name.trim() !== "" && info.author.trim() !== "" && Number.isInteger(info.layerCount) && info.layerCount >= 1;
}

/** A mod made from this document changes the game's base strata: its patch must say `"risky": true`. */
export function isRiskyDocument(document: ModDocument): boolean {
  return document.kind === "gameLayer";
}

/** The game's stratum shown in View, opened in Create by "Risk it": nothing changed or added yet. */
export function newGameLayer(stage: string, scenario: number, sublayer: number | null): GameLayerDocument {
  return { kind: "gameLayer", stage, scenario, sublayer, placements: [], switches: [] };
}

/** The scenarios a game layer is in: the one it was opened from first, then those its author added. */
export function gameLayerScenarios(document: GameLayerDocument): readonly number[] {
  return [document.scenario, ...(document.alsoIn ?? [])];
}

/** The game layer in the scenarios `others` too, and no other but the one it was opened from. */
export function withOtherScenarios(document: GameLayerDocument, others: readonly number[]): GameLayerDocument {
  const { alsoIn: _, ...rest } = document;
  const alsoIn = [...new Set(others)].filter((number) => number !== document.scenario).sort((first, second) => first - second);
  return alsoIn.length === 0 ? rest : { ...rest, alsoIn };
}

/** The kinds of mod "New" offers (only the sublayer for now; the game layer comes from View's "Risk it"). */
export const MOD_KINDS = ["sublayer"] as const;
export type ModKind = (typeof MOD_KINDS)[number];

/** How far apart the two tunnels of a new sublayer are (the picture of "New": the arrival up right, the exit down left). */
const NEW_SUBLAYER_HALF_WIDTH = 60;
const NEW_SUBLAYER_HALF_HEIGHT = 100;

/**
 * Where a new sublayer's tunnels face: 270°, a quarter turn clockwise seen from above from +Z (0°), so that both arrows
 * point the same way, from the arrival towards the exit (along −X).
 */
const NEW_SUBLAYER_DIRECTION = 270;

/**
 * A new sublayer: its two tunnels, facing the same way, and pinned at the top of the list, between them, a return cannon
 * (a way back up in every new sublayer), a World mood block around the whole sublayer
 * (the fog of the floor above stayed; neutral, `NEUTRAL_WORLD_RESET`), both deletable, and its three floor boxes, which are not
 * (`withFloorBoxes`) nor its intro and return cameras (`withIntroCamera`, `withReturnCamera`); the World mood block, the floor area,
 * the map border, the invisible wall and the death zone are one group, "World limit" (`withWorldLimit`).
 */
export function newSublayer(): SublayerDocument {
  return withWorldLimit(withReturnCamera(withIntroCamera(withFloorBoxes({
    kind: "sublayer",
    arrival: { position: [NEW_SUBLAYER_HALF_WIDTH, NEW_SUBLAYER_HALF_HEIGHT, 0], radius: TUNNEL_RADIUS, direction: NEW_SUBLAYER_DIRECTION },
    exit: { position: [-NEW_SUBLAYER_HALF_WIDTH, -NEW_SUBLAYER_HALF_HEIGHT, 0], radius: TUNNEL_RADIUS, direction: NEW_SUBLAYER_DIRECTION },
    placements: [
      { ...newReturnCannon([0, 0, 0]), id: "p1", pinned: true },
      { ...newWorldResetBlock([0, 0, 0], "sublayer"), id: "p2", pinned: true },
    ],
    switches: [],
  }))));
}

/**
 * The document as every change leaves it: the barrels that shoot to a barrel or an element land on it, and its numbers
 * are kept to 3 decimals (`withRoundedNumbers`). A document already so stays the same object.
 */
export function withTidiedPlacements(document: ModDocument): ModDocument {
  return withRoundedNumbers(withBarrelsFollowing(withRoundedNumbers(document)));
}

/** The document with one more copy placed (its id: the next free "p<n>"). */
export function withPlacement(document: ModDocument, placement: Omit<ModPlacement, "id" | "pinned">): ModDocument {
  const used = new Set(document.placements.map((existing) => existing.id));
  let number = document.placements.length + 1;
  while (used.has(`p${number}`)) {
    number++;
  }
  return { ...document, placements: [...document.placements, { ...placement, id: `p${number}`, pinned: false }] };
}

/**
 * The document with one copy moved, turned or stretched (by its id; an unknown id changes nothing). A region stays
 * straight and within its sizes, whatever asks (a tool, a field, a group, the AI).
 */
export function withPlacementTransformed(document: ModDocument, id: string, change: Partial<PlacementTransform>): ModDocument {
  const changed = (placement: ModPlacement): ModPlacement => {
    const next = { ...placement, ...change };
    return isRegion(placement)
      ? { ...next, rotation: [0, 0, 0], scale: regionSize(next.scale) }
      : isTriggerArea(placement)
        ? { ...next, scale: triggerAreaSize(next.scale) }
        : isDangerZone(placement)
          ? { ...next, scale: dangerZoneSize(next.scale) }
          : uprightCamera(aimedBarrel(next));
  };
  return { ...document, placements: document.placements.map((placement) => (placement.id === id ? changed(placement) : placement)) };
}

/** The document with a copy pinned at the top of the list, or unpinned (by its id). */
export function withPlacementPinned(document: ModDocument, id: string, pinned: boolean): ModDocument {
  return { ...document, placements: document.placements.map((placement) => (placement.id === id ? { ...placement, pinned } : placement)) };
}

/** The document with a tunnel moved or turned around the vertical: tunnels stay flat (no other turn, no stretch). */
export function withTunnelMoved(document: ModDocument, name: TunnelName, change: Partial<Pick<Tunnel, "position" | "direction">>): ModDocument {
  // A game layer has no tunnels of its own.
  if (document.kind !== "sublayer") {
    return document;
  }
  const to = change.position;
  const from = document[name].position;
  // The exit takes the sublayer's death zone with it: left above it, the zone would close the way out.
  const placements =
    name === "arrival" || to === undefined
      ? document.placements
      : document.placements.map((placement) =>
          floorBoxOf(placement) === "deathZone" ? { ...placement, position: placement.position.map((value, axis) => value + (to[axis] ?? 0) - (from[axis] ?? 0)) as unknown as Vec3 } : placement,
        );
  return { ...document, placements, [name]: { ...document[name], ...change } };
}

// ---------- Tunnels IN and OUT: built-ins of the risky mode ----------

/**
 * The catalogue's built-in tunnels, in the risky mode only: placed like copies, each a tunnel of the
 * standard radius. IN is an arrival (the player falls in from above, as a sublayer's arrival), OUT an exit (it leads
 * lower). Their direction is their Rotate Y (degrees; the player lands facing it); they are never turned otherwise nor
 * stretched.
 */
export const TUNNEL_IN_KEY = "builtin:TunnelIn";
export const TUNNEL_OUT_KEY = "builtin:TunnelOut";
export const TUNNEL_IN_NAME = "Tunnel IN";
export const TUNNEL_OUT_NAME = "Tunnel OUT";

/** Which tunnel a placement is (IN: "arrival", OUT: "exit"), or null for any other copy. */
export function tunnelOfPlacement(placement: Pick<ModPlacement, "assetKey">): TunnelName | null {
  return placement.assetKey === TUNNEL_IN_KEY ? "arrival" : placement.assetKey === TUNNEL_OUT_KEY ? "exit" : null;
}

/**
 * Whether a mod holds its tunnel OUT: a sublayer always (its own), a game layer when one was placed (one at most: a
 * second one is refused).
 */
export function hasExitTunnel(document: ModDocument): boolean {
  return document.kind === "sublayer" || document.placements.some((placement) => placement.assetKey === TUNNEL_OUT_KEY);
}

/** A new tunnel IN ("arrival") or OUT ("exit") with its ring at `at`, facing as a new sublayer's tunnels do. */
export function newTunnelPlacement(name: TunnelName, at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  return {
    assetKey: name === "arrival" ? TUNNEL_IN_KEY : TUNNEL_OUT_KEY,
    label: name === "arrival" ? TUNNEL_IN_NAME : TUNNEL_OUT_NAME,
    position: at,
    rotation: [0, NEW_SUBLAYER_DIRECTION, 0],
    scale: [1, 1, 1],
  };
}

/** A tunnel placement as a tunnel: its ring's place, the standard radius, its direction. */
export function placementTunnel(placement: Pick<ModPlacement, "position" | "rotation">): Tunnel {
  return { position: placement.position, radius: TUNNEL_RADIUS, direction: placement.rotation[1] };
}

// ---------- The return cannon: a sublayer's way back up ----------

/**
 * The built-in return cannon of a sublayer: the patcher makes it (operation "addReturnCannon", the Lagoon's cannon), aimed
 * at the rim of the exit tunnel of the floor above. Its place is where it stands; it is turned around the vertical only.
 */
export const RETURN_CANNON_KEY = "builtin:ReturnCannon";
export const RETURN_CANNON_NAME = "Return cannon";
/** The Lagoon's cannon faces 90° (its Rotate: −180, 90, −180). */
const RETURN_CANNON_DIRECTION = 90;

/** The game model Create draws a return cannon with (the Lagoon cannon's own, read from the user's game files). */
export const RETURN_CANNON_MODEL = "CannonBarrelSwitch";

/** Whether a placement is a return cannon. */
export function isReturnCannon(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === RETURN_CANNON_KEY;
}

/** A new return cannon standing on `at`. */
export function newReturnCannon(at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  return { assetKey: RETURN_CANNON_KEY, label: RETURN_CANNON_NAME, position: at, rotation: [0, RETURN_CANNON_DIRECTION, 0], scale: [1, 1, 1] };
}

// ---------- The floor boxes of a sublayer ----------

/**
 * What makes a sublayer a floor of its level, as boxes the author places (in every sublayer, not
 * deletable): the floor area (the current floor, the level's music and environment), the map border (the map of the
 * floor) and the landing (where DK lands: it plays the floor's intro). Each an AreaCubeCenter of the game: its place is
 * its centre, its scale the game's (10 m per unit); moved and stretched, never turned (the patch says only their place
 * and size: core/bnzon/bnzonTypes.ts `PatchFloorBoxes`). The patcher makes them (core/bnzon/placeSublayer.ts).
 */
const FIRST_FLOOR_BOXES = ["floorArea", "mapBorder", "landing"] as const;
/**
 * And its world limit: the invisible wall (the box DK cannot leave) and the death zone that
 * catches his falls (`withWorldLimit`).
 */
export const FLOOR_BOX_NAMES = [...FIRST_FLOOR_BOXES, "worldWall", "deathZone"] as const;
export type FloorBoxName = (typeof FLOOR_BOX_NAMES)[number];
export const FLOOR_BOX_KEYS: Readonly<Record<FloorBoxName, string>> = {
  floorArea: "builtin:FloorArea",
  mapBorder: "builtin:MapBorder",
  landing: "builtin:Landing",
  worldWall: "builtin:InvisibleWall",
  deathZone: "builtin:SublayerDeathZone",
};
export const FLOOR_BOX_LABELS: Readonly<Record<FloorBoxName, string>> = { floorArea: "Floor area", mapBorder: "Map border", landing: "Landing", worldWall: "Invisible wall", deathZone: "Death zone" };
/** A floor box's metres per unit of its scale (the game's Scale). */
export const FLOOR_BOX_METRES = 10;
/** A landing box: 60 × 20 × 60 m. */
const LANDING_SCALE: Vec3 = [6, 2, 6];

/** Which floor box a placement is, or null. */
export function floorBoxOf(placement: Pick<ModPlacement, "assetKey">): FloorBoxName | null {
  return FLOOR_BOX_NAMES.find((name) => FLOOR_BOX_KEYS[name] === placement.assetKey) ?? null;
}

/**
 * The sublayer with its first three floor boxes, each one it lacks added (pinned) where it goes by default: the floor area and
 * the map border a cube around both tunnels (from midway between them, 100 m more than they are apart), the landing
 * under the arrival, at the exit's height.
 */
export function withFloorBoxes(document: SublayerDocument): SublayerDocument {
  const [ax, ay, az] = document.arrival.position;
  const [ex, ey, ez] = document.exit.position;
  const side = Math.max(30, Math.round((Math.max(Math.abs(ax - ex), Math.abs(ay - ey), Math.abs(az - ez)) + 100) / 10));
  const centre: Vec3 = [(ax + ex) / 2, (ay + ey) / 2, (az + ez) / 2];
  const where: Record<(typeof FIRST_FLOOR_BOXES)[number], Pick<ModPlacement, "position" | "scale">> = {
    floorArea: { position: centre, scale: [side, side, side] },
    mapBorder: { position: centre, scale: [side, side, side] },
    landing: { position: [ax, ey, az], scale: LANDING_SCALE },
  };
  let result: SublayerDocument = document;
  for (const name of FIRST_FLOOR_BOXES) {
    result = withFloorBox(result, name, where[name]);
  }
  return result;
}

/** The sublayer with the floor box `name` added (pinned) at `where`, when it lacks it. */
function withFloorBox(document: SublayerDocument, name: FloorBoxName, where: Pick<ModPlacement, "position" | "scale">): SublayerDocument {
  if (document.placements.some((placement) => floorBoxOf(placement) === name)) {
    return document;
  }
  const added = withPlacement(document, { assetKey: FLOOR_BOX_KEYS[name], label: FLOOR_BOX_LABELS[name], rotation: [0, 0, 0], ...where });
  return { ...document, placements: added.placements.map((placement, index) => (index === added.placements.length - 1 ? { ...placement, pinned: true } : placement)) };
}

// ---------- The world limit: how far the player can go in a sublayer ----------

/** The group a sublayer's boxes start in: they move and stretch together (World limit). */
export const WORLD_LIMIT_GROUP = "World limit";

/** Whether a copy is one of the boxes that hold the whole sublayer: they move and stretch together. */
export function isWorldLimitBox(placement: Pick<ModPlacement, "assetKey">): boolean {
  const box = floorBoxOf(placement);
  return isWorldResetBlock(placement) || (box !== null && box !== "landing");
}

/**
 * The sublayer with its invisible wall and its death zone, added where they go by default (core/bnzon/sublayerShared.ts)
 * and grouped with the other boxes that hold it all. In a sublayer made before them (`holding`), the wall stands beyond
 * everything it holds: nothing the player could reach is shut out. A group made by hand with other elements in it is
 * left as it is; an automatic name ("Group001") becomes "World limit".
 */
export function withWorldLimit(document: SublayerDocument, holding = false): SublayerDocument {
  const has = (name: FloorBoxName): boolean => document.placements.some((placement) => floorBoxOf(placement) === name);
  if (has("worldWall") && has("deathZone")) {
    return document;
  }
  const box = ({ center, size }: { readonly center: Vec3; readonly size: Vec3 }): Pick<ModPlacement, "position" | "scale"> => ({
    position: center,
    scale: size.map((side) => Math.round((side / FLOOR_BOX_METRES) * 1000) / 1000) as unknown as Vec3,
  });
  const { arrival, exit } = document;
  const places = holding ? [arrival.position, exit.position, ...document.placements.map(({ position }) => position)] : [];
  const made = withFloorBox(withFloorBox(document, "worldWall", box(sublayerWorldWall(arrival.position, exit.position, places))), "deathZone", box(sublayerDeathZone(exit.position)));
  const ofBoxesOnly = (group: string): boolean => made.placements.every((placement) => placement.group !== group || isWorldLimitBox(placement));
  const joining = made.placements.filter((placement) => isWorldLimitBox(placement) && (placement.group === undefined || ofBoxesOnly(placement.group)));
  const named = joining.map(({ group }) => group).find((group) => group !== undefined && !GROUP_NAME.test(group));
  const name = named ?? (groupNames(made).includes(WORLD_LIMIT_GROUP) ? nextGroupName(made) : WORLD_LIMIT_GROUP);
  const ids = new Set(joining.map(({ id }) => id));
  return { ...made, placements: made.placements.map((placement) => (ids.has(placement.id) ? { ...placement, group: name } : placement)) };
}

/** The boxes of the group that holds the sublayer's invisible wall, with the wall first; null: the wall is in no group. */
export function worldLimitOf(document: ModDocument): { readonly group: string; readonly wall: ModPlacement; readonly boxes: readonly ModPlacement[] } | null {
  const wall = document.placements.find((placement) => floorBoxOf(placement) === "worldWall");
  if (wall?.group === undefined || groupMembers(document, wall.group).length === 0) {
    return null;
  }
  return { group: wall.group, wall, boxes: [wall, ...document.placements.filter((placement) => placement !== wall && placement.group === wall.group && isWorldLimitBox(placement))] };
}

/** The largest side of a world limit (metres). */
export const WORLD_LIMIT_SIZE_LIMITS = [50, 20000] as const;

/**
 * The document, its world limit just moved or stretched, with its World mood, floor area and map border still over all of
 * it: smaller than its wall at first, they do not shrink with it (`before`: the boxes as they were, by id) but down to the
 * wall itself. A limit of 2500 m made 200 m would leave the light and the music on 24 m.
 */
export function withWorldLimitCovered(document: ModDocument, before: ReadonlyMap<string, Pick<ModPlacement, "scale">>): ModDocument {
  const limit = worldLimitOf(document);
  if (limit === null || !before.has(limit.wall.id)) {
    return document;
  }
  const { wall } = limit;
  const covering = new Set(limit.boxes.filter((box) => box !== wall && floorBoxOf(box) !== "deathZone").map(({ id }) => id));
  const covered = (box: ModPlacement, was: Pick<ModPlacement, "scale">): ModPlacement => {
    const scale = box.scale.map((side, axis) => Math.max(side, Math.min(was.scale[axis] ?? side, wall.scale[axis] ?? side))) as unknown as Vec3;
    // Made larger, it stays inside the wall.
    const position = box.position.map((value, axis) => {
      const middle = wall.position[axis] ?? 0;
      const room = Math.max(0, (((wall.scale[axis] ?? 0) - (scale[axis] ?? 0)) * FLOOR_BOX_METRES) / 2);
      return scale[axis] === box.scale[axis] ? value : Math.min(middle + room, Math.max(middle - room, value));
    }) as unknown as Vec3;
    return { ...box, position, scale };
  };
  return {
    ...document,
    placements: document.placements.map((placement) => {
      const was = covering.has(placement.id) ? before.get(placement.id) : undefined;
      return was === undefined ? placement : covered(placement, was);
    }),
  };
}

/**
 * The document with its world limit moved (`center`) or sized (`size`, metres): its invisible wall gets them, and the
 * other boxes of its group follow, stretched as much around its middle (`withWorldLimitCovered`). The other elements of the
 * group stay.
 */
export function withWorldLimitChanged(document: ModDocument, change: { readonly center?: Vec3; readonly size?: Vec3 }): ModDocument {
  const limit = worldLimitOf(document);
  if (limit === null) {
    return document;
  }
  const { wall } = limit;
  const [low, high] = WORLD_LIMIT_SIZE_LIMITS;
  const round = (value: number): number => Math.round(value * 1000) / 1000;
  const center = change.center ?? wall.position;
  const factors = wall.scale.map((side, axis) => {
    const asked = change.size?.[axis];
    return asked === undefined || !Number.isFinite(asked) ? 1 : Math.min(high, Math.max(low, Math.abs(asked))) / (side * FLOOR_BOX_METRES);
  });
  const ids = new Set(limit.boxes.map(({ id }) => id));
  const stretched = (placement: ModPlacement): ModPlacement => ({
    ...placement,
    position: placement.position.map((value, axis) => round((center[axis] ?? 0) + (value - (wall.position[axis] ?? 0)) * (factors[axis] ?? 1))) as unknown as Vec3,
    scale: placement.scale.map((side, axis) => round(side * (factors[axis] ?? 1))) as unknown as Vec3,
  });
  const changed = { ...document, placements: document.placements.map((placement) => (ids.has(placement.id) ? stretched(placement) : placement)) };
  return withWorldLimitCovered(changed, new Map(limit.boxes.map((box) => [box.id, box])));
}

// ---------- The intro camera: what the floor's intro shows ----------

/**
 * The built-in intro camera of a sublayer (a camera to show the sublayer): the point the floor's
 * intro camera turns around and zooms on, when the player first lands (the game's KeyMoveCameraZoom, linked to the
 * FloorIntroCamera the patcher makes). Every sublayer has one, pinned: it can be moved, not turned (its two cameras are,
 * `IntroCameras`), stretched nor deleted. The patch says its place and its rail camera ("introCamera",
 * core/bnzon/bnzonTypes.ts).
 */
export const INTRO_CAMERA_KEY = "builtin:IntroCamera";
export const INTRO_CAMERA_LABEL = "Intro camera";
/** Where the game has it: this far above its landing (m). */
const INTRO_CAMERA_ABOVE_LANDING = 34.2;

/** Whether a placement is a sublayer's intro camera. */
export function isIntroCamera(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === INTRO_CAMERA_KEY;
}

/**
 * The built-in return camera of a sublayer: what the player sees when a save starts again
 * at the sublayer's checkpoint, the intro's other camera in the game (its LevelIntroCamera). Made and set as the intro
 * camera; at first it shows the intro's view (`sameAsIntro`), as in the mods made before it. Every sublayer has one.
 */
export const RETURN_CAMERA_KEY = "builtin:ReturnCamera";
export const RETURN_CAMERA_LABEL = "Return camera";

export function isReturnCamera(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === RETURN_CAMERA_KEY;
}

/** Whether a placement goes from a start camera to an end one: the intro camera or the return camera. */
export function isMovingCamera(placement: Pick<ModPlacement, "assetKey">): boolean {
  return isIntroCamera(placement) || isReturnCamera(placement);
}

/** Whether a placement is a return camera that shows the intro's view (it has nothing of its own to draw nor to move). */
export function showsIntroView(placement: Pick<ModPlacement, "assetKey" | "sameAsIntro">): boolean {
  return isReturnCamera(placement) && placement.sameAsIntro === true;
}

/** The sublayer with its return camera, added (pinned, showing the intro's view) where its intro camera is when it has none. */
export function withReturnCamera(document: SublayerDocument): SublayerDocument {
  if (document.placements.some(isReturnCamera)) {
    return document;
  }
  const position = document.placements.find(isIntroCamera)?.position ?? document.arrival.position;
  const added = withPlacement(document, { assetKey: RETURN_CAMERA_KEY, label: RETURN_CAMERA_LABEL, position: [...position], rotation: [0, 0, 0], scale: [1, 1, 1], sameAsIntro: true });
  return { ...document, placements: added.placements.map((placement, index) => (index === added.placements.length - 1 ? { ...placement, pinned: true } : placement)) };
}

/**
 * The return camera `id` showing the intro's view (`same`), or its own: the one it had, else a copy of the intro's to
 * start from.
 */
export function withReturnCameraSame<T extends ModDocument>(document: T, id: string, same: boolean): T {
  const intro = document.placements.find(isIntroCamera);
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id || !isReturnCamera(placement)) {
        return placement;
      }
      const { sameAsIntro: _old, ...own } = placement;
      if (same) {
        return { ...own, sameAsIntro: true as const };
      }
      return own.introCameras !== undefined || intro === undefined ? own : { ...own, position: [...intro.position], ...(intro.introCameras === undefined ? {} : { introCameras: intro.introCameras }) };
    }),
  };
}

/** The sublayer with its intro camera, added (pinned) above its landing as in the game when it has none. */
export function withIntroCamera(document: SublayerDocument): SublayerDocument {
  if (document.placements.some(isIntroCamera)) {
    return document;
  }
  const landing = document.placements.find((placement) => floorBoxOf(placement) === "landing");
  const [x, y, z] = landing?.position ?? [document.arrival.position[0], document.exit.position[1], document.arrival.position[2]];
  const added = withPlacement(document, { assetKey: INTRO_CAMERA_KEY, label: INTRO_CAMERA_LABEL, position: [x, y + INTRO_CAMERA_ABOVE_LANDING, z], rotation: [0, 0, 0], scale: [1, 1, 1] });
  return { ...document, placements: added.placements.map((placement, index) => (index === added.placements.length - 1 ? { ...placement, pinned: true } : placement)) };
}

/**
 * The floor intro's two cameras: the intro is made the game's rail
 * camera (seen turning in game), which goes from the start camera to the end one, each standing
 * where it is and looking at its own target. Offsets from the intro camera's place (its point): moving it moves all.
 * Its angle of view, `INTRO_CAMERA_FOVY`, was measured in game. In game it goes around what stands in its way.
 */
export interface IntroKey {
  readonly camera: Vec3;
  readonly target: Vec3;
}
export interface IntroCameras {
  readonly start: IntroKey;
  readonly end: IntroKey;
  /** How long it goes, in the game's steps (MaxStep). */
  readonly duration: number;
}
/** What of an intro camera the tools and the Properties edit: its point (all of it), its start or its end camera. */
export type IntroPart = "point" | "start" | "end";

/**
 * The intro camera's angle of view, top to bottom, in degrees, for its drawing: measured in game (Lot camera intro 3-3,
 * 2026-12-10: posts 10 m and 20 m aside at 40 m, 335 and 670 pixels from the middle of a 2000-pixel picture: about 73.5°
 * across, 45.5° top to bottom at 16:9).
 */
export const INTRO_CAMERA_FOVY = 45;

/** Where a camera stands at `distance` from `at`, by its angles (0: from +Z, 90: from +X; positive: above). */
export const introCameraAt = (at: Vec3, angles: { readonly angleH: number; readonly angleV: number }, distance: number): Vec3 => cameraPlace(at, angles, distance);

/** The game's own framing, as two cameras: the Lagoon's zoom (from 0°, 20° above, 25 m then 32 m, 472 steps). */
export const DEFAULT_INTRO_CAMERAS: IntroCameras = {
  start: { camera: introCameraAt([0, 0, 0], { angleH: 0, angleV: 20 }, 25), target: [0, 0, 0] },
  end: { camera: introCameraAt([0, 0, 0], { angleH: 0, angleV: 20 }, 32), target: [0, 0, 0] },
  duration: 472,
};

/** The limits of its duration, in steps. */
export const INTRO_DURATION_LIMITS = [30, 3600] as const;

export function introCamerasOf(placement: Pick<ModPlacement, "introCameras">): IntroCameras {
  return placement.introCameras ?? DEFAULT_INTRO_CAMERAS;
}

const sameVec = (a: Vec3, b: Vec3): boolean => a.every((value, index) => Math.abs(value - b[index]!) < 1e-9);

/** The intro or return camera `id` with `cameras` (the game's framing: none kept). */
export function withIntroCameras<T extends ModDocument>(document: T, id: string, cameras: IntroCameras): T {
  const fallback = DEFAULT_INTRO_CAMERAS;
  const isDefault =
    cameras.duration === fallback.duration &&
    (["start", "end"] as const).every((part) => sameVec(cameras[part].camera, fallback[part].camera) && sameVec(cameras[part].target, fallback[part].target));
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id || !isMovingCamera(placement)) {
        return placement;
      }
      const { introCameras: _old, ...rest } = placement;
      return isDefault ? rest : { ...rest, introCameras: cameras };
    }),
  };
}

function readIntroCameras(value: unknown, where: string): IntroCameras {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const vector = (read: unknown, at: string): Vec3 => {
    if (!Array.isArray(read) || read.length !== 3 || !read.every((item) => typeof item === "number" && Number.isFinite(item) && Math.abs(item) <= 100000)) {
      throw new Error(`${at} must be three numbers.`);
    }
    return [read[0], read[1], read[2]];
  };
  const key = (name: "start" | "end"): IntroKey => {
    const read = value[name];
    if (!isRecord(read)) {
      throw new Error(`${where}.${name} must be an object { camera, target }.`);
    }
    return { camera: vector(read["camera"], `${where}.${name}.camera`), target: vector(read["target"], `${where}.${name}.target`) };
  };
  const duration = value["duration"];
  const [low, high] = INTRO_DURATION_LIMITS;
  if (typeof duration !== "number" || !Number.isInteger(duration) || duration < low || duration > high) {
    throw new Error(`${where}.duration must be a whole number from ${low} to ${high}.`);
  }
  return { start: key("start"), end: key("end"), duration };
}

/** A framing saved by the editor of 2026-12-10 before the rail camera (one line, angles and distances): its two cameras. */
function readOldIntroFraming(value: unknown, where: string): IntroCameras {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const number = (key: string): number => {
    const read = value[key];
    if (typeof read !== "number" || !Number.isFinite(read)) {
      throw new Error(`${where}.${key} must be a number.`);
    }
    return read;
  };
  const angles = { angleH: number("angleH"), angleV: number("angleV") };
  const [low, high] = INTRO_DURATION_LIMITS;
  return {
    start: { camera: introCameraAt([0, 0, 0], angles, number("startDistance")), target: [0, 0, 0] },
    end: { camera: introCameraAt([0, 0, 0], angles, number("endDistance")), target: [0, 0, 0] },
    duration: Math.min(high, Math.max(low, Math.round(number("duration")))),
  };
}


/** Whether a placement is one a sublayer always has (not deleted): a floor box, its intro or its return camera. */
export function isFixedPlacement(placement: Pick<ModPlacement, "assetKey">): boolean {
  return floorBoxOf(placement) !== null || isMovingCamera(placement);
}

// ---------- The World mood block ----------

/**
 * The built-in World mood block. What it takes away, each its own choice:
 * - the height fog of the floor above, inside its box: a copy of a "YFogInvalidArea" of the game (proven in
 *   game), made by Export as any copy. A box (AreaCubeCenter): its place is its centre, its scale the game's (10 m
 *   per unit); it can be moved, turned, stretched and deleted;
 * - the decor of the mod's pieces (their actor's "ModelClusterUser": the tufts of grass… the game puts on some pieces
 *   whatever their material): for every voxel piece of the mod, wherever the box is.
 */
export const WORLD_RESET_KEY = "builtin:WorldReset";
/** Its name (once "World reset": its key and saved fields keep that one). */
export const WORLD_RESET_NAME = "World mood";
/** The key and name the block had before 2026-12-07 (read in older files). */
const OLD_WORLD_RESET_KEY = "builtin:DefaultEnvironment";
/** The names it had before: a block that still has one is read with today's. */
const OLD_WORLD_RESET_NAMES: ReadonlySet<unknown> = new Set(["Default environment", "World reset"]);
/** A new block's scale: 300 m on each side, around both tunnels of a new sublayer. */
const WORLD_RESET_SCALE: Vec3 = [30, 30, 30];

/** What a World mood block takes away (true: taken away). */
export interface WorldReset {
  /** The height fog of the floor above, inside the box. */
  readonly fog: boolean;
  /** The decor of every voxel piece of the mod. */
  readonly actorDecor: boolean;
  /**
   * The glow of the sublayer (the bloom that makes the Rhinodrome's pale sky glow): true, taken away
   * (the black desert's bloom); absent or false, kept (some may want it). The whole sublayer.
   */
  readonly glow?: boolean;
  /**
   * The sublayer's ambient effect (the Rhinodrome's paper confetti; snowflakes, leaves… of other levels): "none", the
   * level's taken away on its floor; an effect of the game's name ("EnvEffectIceLevelBlizzard"), shown instead; absent,
   * the level's. The whole sublayer.
   */
  readonly envEffect?: string;
  /**
   * The sublayer's mood, borrowed from a level of the game (its environment's name and a profile of it, "IceLevel",
   * "IceLevel03"); absent: the level's own mood. For the whole sublayer, wherever the box is.
   */
  readonly mood?: WorldResetMood;
}

/**
 * A mood borrowed from a level of the game, with the settings changed by hand (`core/game/moodSettings.ts`: by hash,
 * only the ones that differ from the profile's). The level's own mood with settings changed: the Rhinodrome's profile
 * (`OWN_MOOD`).
 */
export interface WorldResetMood {
  readonly environment: string;
  readonly profile: string;
  readonly settings?: MoodValues;
}

/** A block's choices when it has none of its own: the fog taken away (as the block always did), the decor kept. */
export const DEFAULT_WORLD_RESET: WorldReset = { fog: true, actorDecor: false };
/**
 * The choices of a sublayer's new block, as neutral as can be (a new sublayer always has a World mood that resets): nothing of the Rhinodrome above, neither its fog, its glow nor its confetti.
 * Written in the block, so that a mod saved before keeps the look it had.
 */
export const NEUTRAL_WORLD_RESET: WorldReset = { ...DEFAULT_WORLD_RESET, glow: true, envEffect: "none" };

/** What a World mood block's checkboxes take away: "effect", the level's ambient effect (its paper confetti). */
export type WorldResetChoice = "fog" | "actorDecor" | "glow" | "effect";

/** Whether a World mood block takes something away. */
export function isTakenAway(reset: WorldReset, choice: WorldResetChoice): boolean {
  return choice === "effect" ? reset.envEffect === "none" : reset[choice] === true;
}

/** A World mood block's choices with something taken away, or kept. */
export function withTakenAway(reset: WorldReset, choice: WorldResetChoice, taken: boolean): WorldReset {
  if (choice !== "effect") {
    return { ...reset, [choice]: taken };
  }
  const { envEffect: _, ...rest } = reset;
  return taken ? { ...rest, envEffect: "none" } : rest;
}

/** A World mood block's choices with neither mist nor haze (`withClearAir`), or with its mood's own again. */
export function withoutMist(reset: WorldReset, clear: boolean): WorldReset {
  const { mood, ...rest } = reset;
  const { environment, profile } = mood ?? OWN_MOOD;
  const settings = withClearAir(mood?.settings ?? {}, clear);
  if (Object.keys(settings).length > 0) {
    return { ...rest, mood: { environment, profile, settings } };
  }
  // Nothing changed by hand any more: the mood it borrows, or none.
  return environment === OWN_MOOD.environment && profile === OWN_MOOD.profile ? rest : { ...rest, mood: { environment, profile } };
}

/** Whether a saved key is the World mood block's, today's or the one before 2026-12-07. */
function isWorldResetKey(key: unknown): boolean {
  return key === WORLD_RESET_KEY || key === OLD_WORLD_RESET_KEY;
}

/** Whether a placement is a World mood block. */
export function isWorldResetBlock(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === WORLD_RESET_KEY;
}

/** What a World mood block takes away. */
export function worldResetOf(placement: Pick<ModPlacement, "worldReset">): WorldReset {
  return placement.worldReset ?? DEFAULT_WORLD_RESET;
}

/** A new World mood block centred on `at`: a sublayer's is neutral (the glow and the confetti are a sublayer's choices). */
export function newWorldResetBlock(at: Vec3, kind: ModDocument["kind"]): Omit<ModPlacement, "id" | "pinned"> {
  const block = { assetKey: WORLD_RESET_KEY, label: WORLD_RESET_NAME, position: at, rotation: [0, 0, 0], scale: WORLD_RESET_SCALE } as const;
  return kind === "sublayer" ? { ...block, worldReset: NEUTRAL_WORLD_RESET } : block;
}

/** The document with a World mood block's choices changed. */
export function withWorldReset(document: ModDocument, id: string, reset: WorldReset): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => (placement.id === id && isWorldResetBlock(placement) ? { ...placement, worldReset: reset } : placement)),
  };
}

// ---------- The custom rain ----------

/**
 * The built-in custom rain (a rain made to measure): an area (a box centred on
 * its place, or an upright cylinder standing on it; 10 m per unit of scale, as the game's areas) where drops fall and
 * leave a shape of a material on the mod's pieces. Not an element of the game: the patcher paints it on the pieces
 * (their "derived" rains), as Create's Bake shows. What each drop does:
 * - "paint": the surface it lands on becomes the material (the game's rains);
 * - "onTop": its shape is laid on the surface, in the empty space (a coat: proven in game);
 * - "dig": it digs a trough down to `digDepth` and lines it with the material.
 */
export const CUSTOM_RAIN_KEY = "builtin:CustomRain";
export const CUSTOM_RAIN_NAME = "Custom rain";
export const RAIN_BEHAVIOURS = ["paint", "onTop", "dig"] as const;
export type RainBehaviour = (typeof RAIN_BEHAVIOURS)[number];

export interface CustomRain {
  readonly model: RainfallAreaModel;
  /** The distance between two drops (metres) and how far each one strays. */
  readonly interval: number;
  readonly intervalJitter: number;
  /** The size of what each drop leaves (metres): across, and along the surface's normal; and their random ranges. */
  readonly width: number;
  readonly widthJitter: number;
  readonly height: number;
  readonly heightJitter: number;
  /** The steepest surface it lands on (degrees: 90 up to walls, 180 ceilings too). */
  readonly slopeLimit: number;
  /** Another number, another draw of the drops (the same settings). */
  readonly seed: number;
  readonly behaviour: RainBehaviour;
  /** How deep a digging rain digs (metres). */
  readonly digDepth: number;
  /** The material slot it leaves ("Snow_Type_00"), read in each piece's palette. */
  readonly material: string;
  /** The palette the material was picked in (to show its name), or null. */
  readonly palette: string | null;
  /** The material slot it falls on, or null for any. */
  readonly target: string | null;
  /** Lower first: the rains are painted in this order (equal: the automatic order). */
  readonly priority: number;
}

/** The ranges of a custom rain's numbers. */
export const CUSTOM_RAIN_LIMITS = {
  interval: [0.25, 20],
  intervalJitter: [0, 20],
  width: [0.25, 20],
  widthJitter: [0, 20],
  height: [0.1, 10],
  heightJitter: [0, 10],
  slopeLimit: [0, 180],
  seed: [0, 999999],
  digDepth: [0.05, DIG_DEPTH_MAX],
  priority: [-100, 100],
} as const;

/** The steps of a custom rain's sliders in its Properties (a value is its low end plus a whole number of steps). */
export const CUSTOM_RAIN_STEPS = {
  interval: 0.25,
  intervalJitter: 0.25,
  width: 0.25,
  widthJitter: 0.25,
  height: 0.1,
  heightJitter: 0.1,
  slopeLimit: 5,
  digDepth: 0.05,
} as const;

/**
 * The document with a custom rain's area changed between a box centred on its place and a cylinder standing on it:
 * the same space, its base moves (the Properties' "Shape").
 */
export function withCustomRainModel(document: ModDocument, id: string, model: RainfallAreaModel): ModDocument {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined || !isCustomRain(placement) || customRainOf(placement).model === model) {
    return document;
  }
  const half = 5 * placement.scale[1];
  const [x, y, z] = placement.position;
  const moved = withPlacementTransformed(document, id, { position: [x, model === "AreaCylinderBase" ? y - half : y + half, z] });
  return withCustomRain(moved, id, { ...customRainOf(placement), model });
}

/** A new custom rain: snow laid on top, in a thick coat, on any material. */
export const DEFAULT_CUSTOM_RAIN: CustomRain = {
  model: "AreaCubeCenter",
  interval: 1,
  intervalJitter: 1,
  width: 3,
  widthJitter: 1,
  height: 2.5,
  heightJitter: 0.5,
  slopeLimit: 90,
  seed: 1,
  behaviour: "onTop",
  digDepth: 0.5,
  material: "Snow_Type_00",
  palette: null,
  target: null,
  priority: 0,
};

/** A new rain's area: 60 × 40 × 60 m. */
const CUSTOM_RAIN_SCALE: Vec3 = [6, 4, 6];

/** Whether a placement is a custom rain. */
export function isCustomRain(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === CUSTOM_RAIN_KEY;
}

/** A custom rain's settings. */
export function customRainOf(placement: Pick<ModPlacement, "customRain">): CustomRain {
  return placement.customRain ?? DEFAULT_CUSTOM_RAIN;
}

/** A new custom rain over `at` (its box's bottom 10 m under it: the drops fall on what was clicked). */
export function newCustomRain(at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  return { assetKey: CUSTOM_RAIN_KEY, label: CUSTOM_RAIN_NAME, position: [at[0], at[1] + 5 * CUSTOM_RAIN_SCALE[1] - 10, at[2]], rotation: [0, 0, 0], scale: CUSTOM_RAIN_SCALE };
}

/** The document with a custom rain's settings changed. */
export function withCustomRain(document: ModDocument, id: string, rain: CustomRain): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => (placement.id === id && isCustomRain(placement) ? { ...placement, customRain: rain } : placement)),
  };
}

// ---------- Water blocks ----------

/**
 * The built-in Water block (its look and its kind are chosen in its Properties): water DK
 * swims in, as the game makes it, always both parts together: a swim zone (a box centred on its place, 10 m per unit
 * of scale, as the game's areas) and a water surface of the game laid on its top, stretched to its size (proved in game).
 * The type is the zone's (Material 0, 1, 2: normal, poison, icy); the look is the surface's. Turned
 * around the vertical only: the water stays flat.
 */
export const WATER_KEY = "builtin:Water";
export const WATER_NAME = "Water";
export const WATER_TYPES = ["normal", "poison", "icy"] as const;
export type WaterType = (typeof WATER_TYPES)[number];
/** The game's water surfaces a Water block can show (modExport.ts `WATER_SURFACES` says where each is). */
export const WATER_LOOKS = ["melt", "iceTutorial", "iceTrial", "lake", "forestPoison"] as const;
export type WaterLook = (typeof WATER_LOOKS)[number];

export interface Water {
  readonly type: WaterType;
  readonly look: WaterLook;
}

export const DEFAULT_WATER: Water = { type: "normal", look: "melt" };

/** A new Water block: 30 × 10 × 30 m. */
const WATER_SCALE: Vec3 = [3, 1, 3];

export function isWaterBlock(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === WATER_KEY;
}

export function waterOf(placement: Pick<ModPlacement, "water">): Water {
  return placement.water ?? DEFAULT_WATER;
}

/** A new Water block under `at` (its top, the water's surface, where it was clicked). */
export function newWaterBlock(at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  return { assetKey: WATER_KEY, label: WATER_NAME, position: [at[0], at[1] - 5 * WATER_SCALE[1], at[2]], rotation: [0, 0, 0], scale: WATER_SCALE };
}

/** The document with a Water block's type or look changed. */
export function withWater(document: ModDocument, id: string, water: Water): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => (placement.id === id && isWaterBlock(placement) ? { ...placement, water } : placement)),
  };
}

function readWater(value: unknown, where: string): Water {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const type = value["type"];
  if (typeof type !== "string" || !(WATER_TYPES as readonly string[]).includes(type)) {
    throw new Error(`${where}.type must be one of ${WATER_TYPES.join(", ")}.`);
  }
  const look = value["look"];
  if (typeof look !== "string" || !(WATER_LOOKS as readonly string[]).includes(look)) {
    throw new Error(`${where}.look must be one of ${WATER_LOOKS.join(", ")}.`);
  }
  return { type: type as WaterType, look: look as WaterLook };
}

// ---------- Write / Erase / Dig blocks ----------

/**
 * A Write, Erase or Dig block: a cube, a sphere or an upright cylinder (10 m per unit of scale, centred on its place,
 * turned and stretched as any copy). Not an element of the game: in a precomputed map the game reads no shape, so at
 * export each Write block becomes a voxel piece of the mod ("addVoxelPiece" with "solids", core/voxel/solids.ts) cut by
 * the Erase and Dig blocks that overlap it. They cut only the mod's Write blocks (not its copied pieces, not the
 * game's terrain); Erase and Dig cut the same way.
 */
export const VOXEL_SOLID_KEY = "builtin:VoxelSolid";
/** The catalogue's cards: one per effect ("builtin:VoxelSolid/write"); the form is chosen in the Properties. */
export const VOXEL_SOLID_CARD_PREFIX = `${VOXEL_SOLID_KEY}/`;
/** One unit of a block's scale, in metres (as the game's areas). */
export const VOXEL_SOLID_UNIT = 10;

export interface VoxelSolid {
  readonly form: SolidForm;
  readonly effect: SolidEffect;
  /** A Write block's material slot, read in the placement's palette; the one a Dig block takes away; unused by Erase. */
  readonly material: string;
  /**
   * A "model" block's imported model (its id in `models`): the block takes its form, at its own size times the block's
   * scale; a Write model keeps its elements' materials. Absent for the other forms.
   */
  readonly model?: string;
  /**
   * A Write "model" block's own materials, one slot per element of its model (read in the block's palette); null, or past
   * the list, keeps that element's own (chosen on the block, for this block only). Absent: all its model's.
   */
  readonly partMaterials?: readonly (string | null)[];
  /** A cylinder's sides (3 to 12; absent: round). */
  readonly sides?: number;
  /** How round a cube's or a cylinder's edges are, in metres (absent: sharp). */
  readonly rounding?: number;
  /** Bumps on its surface (absent: smooth; core/voxel/solids.ts `SolidRelief`). */
  readonly relief?: SolidRelief;
  /** The relief turned off: its settings kept, greyed in Properties, but neither baked nor exported. */
  readonly reliefOff?: true;
}

/** The relief's Strength (five values) and Size (ten, about ×1.26 each), in metres (a strength of 0: smooth). */
export const RELIEF_STRENGTHS = [0, 1, 2, 4, 8] as const;
export const RELIEF_SIZES = [4, 5, 6, 8, 10, 13, 16, 20, 25, 32] as const;
/** A cube's or a cylinder's rounding, as its slider offers it: 0 to 10 m, by 0.25 m. */
export const SOLID_ROUNDING_MAX = 10;
export const SOLID_ROUNDING_STEP = 0.25;

export const DEFAULT_VOXEL_SOLID: VoxelSolid = { form: "cube", effect: "write", material: "Rock_Type_00" };
/** A new block: 6 m across. */
const VOXEL_SOLID_SCALE: Vec3 = [0.6, 0.6, 0.6];

/** The name a block shows: "Cube Write", "Sphere Erase"… */
export function voxelSolidName(solid: Pick<VoxelSolid, "form" | "effect">): string {
  const word = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);
  return `${word(solid.form)} ${word(solid.effect)}`;
}

/** The catalogue card's key of an effect. */
export function voxelSolidCardKey(effect: SolidEffect): string {
  return `${VOXEL_SOLID_CARD_PREFIX}${effect}`;
}

/** The block a catalogue card's key places (a cube of its effect), or null when it is not a block's card. */
export function voxelSolidOfCard(key: string): Pick<VoxelSolid, "form" | "effect"> | null {
  if (!key.startsWith(VOXEL_SOLID_CARD_PREFIX)) {
    return null;
  }
  const effect = key.slice(VOXEL_SOLID_CARD_PREFIX.length);
  return (SOLID_EFFECTS as readonly string[]).includes(effect) ? { form: "cube", effect: effect as SolidEffect } : null;
}

export function isVoxelSolid(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === VOXEL_SOLID_KEY;
}

export function voxelSolidOf(placement: Pick<ModPlacement, "solid">): VoxelSolid {
  return placement.solid ?? DEFAULT_VOXEL_SOLID;
}

/** A new block centred on `at`. */
export function newVoxelSolid(at: Vec3, chosen: Pick<VoxelSolid, "form" | "effect">): Omit<ModPlacement, "id" | "pinned"> {
  const solid: VoxelSolid = { ...DEFAULT_VOXEL_SOLID, ...chosen };
  return { assetKey: VOXEL_SOLID_KEY, label: voxelSolidName(solid), position: [...at], rotation: [0, 0, 0], scale: VOXEL_SOLID_SCALE, solid };
}

/** The document with a Script block's script changed. */
export function withScript(document: ModDocument, id: string, script: Script): ModDocument {
  return { ...document, placements: document.placements.map((placement) => (placement.id === id ? { ...placement, script } : placement)) };
}

/**
 * The document with a block's form, effect or material changed (its label follows when it was the automatic one), and
 * with `palette` its palette.
 */
export function withVoxelSolid(document: ModDocument, id: string, solid: VoxelSolid, palette?: string): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id || !isVoxelSolid(placement)) {
        return placement;
      }
      const automatic = placement.label === voxelSolidName(voxelSolidOf(placement));
      return { ...placement, solid, ...(automatic ? { label: voxelSolidName(solid) } : {}), ...(palette === undefined ? {} : { palette }) };
    }),
  };
}

// ---------- The sublayer's blocks, offered again by the catalogue ----------

/**
 * The blocks a new sublayer starts with, which the catalogue offers again (in case one was
 * deleted by accident): the return cannon, the World mood, the three floor boxes, the intro camera and the return camera.
 */
export const SUBLAYER_BLOCK_KEYS: readonly string[] = [
  RETURN_CANNON_KEY,
  WORLD_RESET_KEY,
  FLOOR_BOX_KEYS.floorArea,
  FLOOR_BOX_KEYS.mapBorder,
  FLOOR_BOX_KEYS.landing,
  INTRO_CAMERA_KEY,
  RETURN_CAMERA_KEY,
];

/** Why a block was not placed: it belongs to sublayers only, or the sublayer already has its one. */
export type BlockRefusal = "sublayerOnly" | "alreadyThere";

/**
 * The document with one more of the sublayer's blocks at `at` (pinned, as in a new sublayer), or why not. The World
 * reset goes in any mod; the others only in a sublayer. A sublayer has one floor area, one map border, one landing
 * one intro camera and one return camera (Export keeps only the first of each): a second one is refused. A new floor box keeps the size it
 * has in a new sublayer.
 */
export function withSublayerBlock(document: ModDocument, key: string, at: Vec3): ModDocument | BlockRefusal {
  const pinnedLast = (changed: ModDocument): ModDocument => ({
    ...changed,
    placements: changed.placements.map((placement, index) => (index === changed.placements.length - 1 ? { ...placement, pinned: true } : placement)),
  });
  if (key === WORLD_RESET_KEY) {
    return pinnedLast(withPlacement(document, newWorldResetBlock(at, document.kind)));
  }
  if (document.kind !== "sublayer") {
    return "sublayerOnly";
  }
  if (key === RETURN_CANNON_KEY) {
    return pinnedLast(withPlacement(document, newReturnCannon(at)));
  }
  const floorBox = floorBoxOf({ assetKey: key });
  const isCamera = isMovingCamera({ assetKey: key });
  if (floorBox === null && !isCamera) {
    return document;
  }
  if (document.placements.some((placement) => placement.assetKey === key)) {
    return "alreadyThere";
  }
  // Added where a new sublayer has it, then moved to `at`.
  const added = !isCamera ? withFloorBoxes(document) : key === INTRO_CAMERA_KEY ? withIntroCamera(document) : withReturnCamera(document);
  return { ...added, placements: added.placements.map((placement) => (placement.assetKey === key ? { ...placement, position: at } : placement)) };
}

// ---------- RecycleVoxel: a pair of boxes, A and B ----------

/** The catalogue's built-in RecycleVoxel (not a captured asset: the editor makes it). */
export const RECYCLE_VOXEL_KEY = "builtin:RecycleVoxel";
export const RECYCLE_VOXEL_NAME = "RecycleVoxel";
/** Box A (the matter there at first: the game's SrcVoxel) or box B (where it goes: DstVoxel, behind RecycleTarget). */
export type RecycleBoxName = "source" | "target";
/** A new pair's boxes (metres), and how far apart they stand. */
export const RECYCLE_DEFAULT_SIZE: Vec3 = [5, 2, 5];
const RECYCLE_DEFAULT_GAP = 2;
/** The smallest and largest side of a box (metres). */
export const RECYCLE_SIZE_MIN = 0.5;
export const RECYCLE_SIZE_MAX = 2000;

/** Whether a placement is a RecycleVoxel pair (it has a box B). */
export function isRecyclePair(placement: ModPlacement): placement is ModPlacement & { readonly target: PlacementTransform } {
  return placement.target !== undefined;
}

/** A new pair standing on `at`: box A's base there (its position: the middle of its base), box B beside it along +X, both unturned. */
export function newRecyclePair(at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  const [width, height, depth] = RECYCLE_DEFAULT_SIZE;
  return {
    assetKey: RECYCLE_VOXEL_KEY,
    label: RECYCLE_VOXEL_NAME,
    position: at,
    rotation: [0, 0, 0],
    scale: [width, height, depth],
    target: { position: [at[0] + width + RECYCLE_DEFAULT_GAP, at[1], at[2]], rotation: [0, 0, 0], scale: [width, height, depth] },
  };
}

/**
 * One box of a pair: where the middle of its base is (the game's Translate), how it is turned around it (degrees, Z
 * then Y then X), its size (metres). Both boxes have box A's size: the game's 113 pairs all do, and box B takes box
 * A's matter cell for cell, so a bigger B is never filled. A size B kept in an older file is not read.
 */
export function recycleBox(placement: ModPlacement, name: RecycleBoxName): PlacementTransform {
  return name === "target" && placement.target !== undefined
    ? { position: placement.target.position, rotation: placement.target.rotation, scale: placement.scale }
    : { position: placement.position, rotation: placement.rotation, scale: placement.scale };
}

/** A box's sides kept between RECYCLE_SIZE_MIN and RECYCLE_SIZE_MAX (a side dragged through zero does not turn over). */
export function recycleSize(size: Vec3): Vec3 {
  const side = (value: number): number => Math.min(RECYCLE_SIZE_MAX, Math.max(RECYCLE_SIZE_MIN, Math.abs(value)));
  return [side(size[0]), side(size[1]), side(size[2])];
}

/**
 * The document with one box of a pair moved, turned or resized (by the pair's id; anything else changes nothing).
 * Resizing either box resizes both (recycleBox).
 */
export function withRecycleBoxChanged(document: ModDocument, id: string, name: RecycleBoxName, change: Partial<PlacementTransform>): ModDocument {
  const kept: Partial<PlacementTransform> = change.scale === undefined ? change : { ...change, scale: recycleSize(change.scale) };
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id || !isRecyclePair(placement)) {
        return placement;
      }
      const { scale, ...placed } = kept;
      const size = scale ?? placement.scale;
      return name === "source"
        ? { ...placement, ...placed, scale: size, target: { ...placement.target, scale: size } }
        : { ...placement, scale: size, target: { ...placement.target, ...placed, scale: size } };
    }),
  };
}

/** The document with a copy's cell size set (null: back to the game piece's own). */
export function withPlacementCellSize(document: ModDocument, id: string, cellSize: number | null): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const { cellSize: _old, ...rest } = placement;
      return cellSize === null ? rest : { ...rest, cellSize };
    }),
  };
}

/** The document where the mod's rains are painted on an element, or not ("Not affected by rain"). */
export function withNotAffectedByRain(document: ModDocument, id: string, notAffected: boolean): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const { notAffectedByRain: _old, ...rest } = placement;
      return notAffected ? { ...rest, notAffectedByRain: true } : rest;
    }),
  };
}

/** The document with one material slot of a copied piece changed (null, or the slot itself: back to its own). */
export function withPlacementMaterial(document: ModDocument, id: string, slot: string, material: string | null): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const { materials: old, ...rest } = placement;
      const materials: Record<string, string> = { ...old };
      if (material === null || material === slot) {
        delete materials[slot];
      } else {
        materials[slot] = material;
      }
      return Object.keys(materials).length === 0 ? rest : { ...rest, materials };
    }),
  };
}

/** The document with a copy's priority set (null: back to the game's own). */
export function withPlacementPriority(document: ModDocument, id: string, priority: number | null): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const { priority: _old, ...rest } = placement;
      return priority === null ? rest : { ...rest, priority };
    }),
  };
}

/** The document with a copy's wait set (null: back to the game's own). */
export function withPlacementWaitAnim(document: ModDocument, id: string, waitAnim: number | null): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const { waitAnim: _old, ...rest } = placement;
      return waitAnim === null ? rest : { ...rest, waitAnim };
    }),
  };
}

/** The document with how deep one rain of a copy digs (by the copy's id and the rain's element Id; 0 takes it out). */
export function withPlacementDigDepth(document: ModDocument, id: string, elementId: string, depth: number): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const depths = Object.fromEntries(Object.entries(placement.digDepths ?? {}).filter(([key]) => key !== elementId));
      if (depth > 0) {
        depths[elementId] = depth;
      }
      const { digDepths: _old, ...rest } = placement;
      return Object.keys(depths).length === 0 ? rest : { ...rest, digDepths: depths };
    }),
  };
}

/** The document with a copy's dialogue set (by its id). */
export function withPlacementDialogue(document: ModDocument, id: string, dialogue: NpcDialogue): ModDocument {
  return { ...document, placements: document.placements.map((placement) => (placement.id === id ? { ...placement, dialogue } : placement)) };
}

/** The document with a copy's banana name set (by its id). */
export function withPlacementName(document: ModDocument, id: string, kind: Pick<GameNameKind, "field">, name: GameName): ModDocument {
  return { ...document, placements: document.placements.map((placement) => (placement.id === id ? { ...placement, [kind.field]: name } : placement)) };
}

/** The document with one more switch of its own (saved), named `name` (trimmed, cut to SWITCH_NAME_MAX), and its id. */
export function withSwitch(document: ModDocument, name: string): { document: ModDocument; id: string } {
  const used = new Set(document.switches.map((existing) => existing.id));
  let number = document.switches.length + 1;
  while (used.has(`s${number}`)) {
    number++;
  }
  const id = `s${number}`;
  const kept = name.trim().slice(0, SWITCH_NAME_MAX) || id;
  return { document: { ...document, switches: [...document.switches, { id, name: kept, saved: true }] }, id };
}

/** The document without the copy `id` (the same document when it has no such copy). */
export function withoutPlacement(document: ModDocument, id: string): ModDocument {
  return withoutPlacements(document, [id]);
}

/** The document without the copies named (the ones it does not hold are ignored); a group left with one copy ends. */
export function withoutPlacements(document: ModDocument, ids: readonly string[]): ModDocument {
  // A floor box is never deleted (a sublayer always has its three).
  return withGroupsTidied({ ...document, placements: document.placements.filter((placement) => !ids.includes(placement.id) || isFixedPlacement(placement)) });
}

// ---------- groups of copies (Create: the right-click menu's "Group") ----------

/** A new group's name: "Group" and its number, three figures at least ("Group001"); its author can rename it. */
export const GROUP_NAME = /^Group(\d{3,})$/;

/** The longest name an element or a group takes from "Rename…" (as a block's and a region's). */
export const ELEMENT_NAME_MAX = 60;

/** A typed name as an element or a group keeps it: its spaces tidied; null when empty, too long or with a control character. */
export function elementName(typed: string, longest: number = ELEMENT_NAME_MAX): string | null {
  const name = typed.replace(/\s+/g, " ").trim();
  return name === "" || name.length > longest || /\p{Cc}/u.test(name) ? null : name;
}

/** The name of the next group: one more than the highest number used ("Group001" for the first). */
export function nextGroupName(document: ModDocument): string {
  let highest = 0;
  for (const placement of document.placements) {
    const number = GROUP_NAME.exec(placement.group ?? "")?.[1];
    if (number !== undefined) {
      highest = Math.max(highest, Number(number));
    }
  }
  return `Group${String(highest + 1).padStart(3, "0")}`;
}

/** The copies of a group, by id, in the document's order (none for a group of fewer than two copies). */
export function groupMembers(document: ModDocument, name: string): string[] {
  const members = document.placements.filter((placement) => placement.group === name).map((placement) => placement.id);
  return members.length >= 2 ? members : [];
}

/** The groups of the document (two copies or more each), by name, in the order of their first copy. */
export function groupNames(document: ModDocument): string[] {
  return [...new Set(document.placements.flatMap((placement) => (placement.group === undefined ? [] : [placement.group])))].filter(
    (name) => groupMembers(document, name).length >= 2,
  );
}

/** A copy out of its group (and no longer baked with it). */
function withoutItsGroup(placement: ModPlacement): ModPlacement {
  const { group: _group, baked: _baked, ...alone } = placement;
  return alone;
}

/** The document where a group of one copy (its others taken out or grouped elsewhere) is no group any more. */
export function withGroupsTidied(document: ModDocument): ModDocument {
  const kept = new Set(groupNames(document));
  if (document.placements.every((placement) => placement.group === undefined || kept.has(placement.group))) {
    return document;
  }
  return {
    ...document,
    placements: document.placements.map((placement) => {
      return placement.group === undefined || kept.has(placement.group) ? placement : withoutItsGroup(placement);
    }),
  };
}

/**
 * The document where the copies named (and every copy of the groups they belong to) make one new group. Null when
 * fewer than two copies would be in it. A group within a group is not kept: its copies join the new one (a baked group
 * would no longer be baked: the callers refuse it, bakeTogether.ts `groupProblem`).
 */
export function withGroup(document: ModDocument, ids: readonly string[]): { document: ModDocument; name: string } | null {
  const chosen = new Set(ids);
  const joining = new Set(document.placements.filter((placement) => chosen.has(placement.id)).flatMap((placement) => (placement.group === undefined ? [] : [placement.group])));
  const members = document.placements.filter((placement) => chosen.has(placement.id) || (placement.group !== undefined && joining.has(placement.group)));
  if (members.length < 2) {
    return null;
  }
  const name = nextGroupName(document);
  const inGroup = new Set(members.map((placement) => placement.id));
  const grouped = { ...document, placements: document.placements.map((placement) => (inGroup.has(placement.id) ? { ...withoutItsGroup(placement), group: name } : placement)) };
  return { document: withGroupsTidied(grouped), name };
}

/**
 * The document with a group renamed (right-click "Rename…" on it): the same document when there is no such group. Two
 * groups never share a name: the callers refuse one already used (`groupNames`).
 */
export function withGroupRenamed(document: ModDocument, from: string, to: string): ModDocument {
  if (groupMembers(document, from).length === 0) {
    return document;
  }
  return { ...document, placements: document.placements.map((placement) => (placement.group === from ? { ...placement, group: to } : placement)) };
}

/**
 * The document where the elements named join a group that exists (right-click "Add to group…", or dragged onto it in the
 * list): they only, not the others of the group they leave, which ends when one element is left in it. In a baked
 * group, they are baked with it (the callers check that they fit: bakeTogether.ts `joinProblem`).
 */
export function withAddedToGroup(document: ModDocument, ids: readonly string[], name: string): ModDocument {
  if (groupMembers(document, name).length === 0) {
    return document;
  }
  const joining = new Set(ids);
  const baked = document.placements.filter((placement) => placement.group === name).every((placement) => placement.baked === true);
  return withGroupsTidied({
    ...document,
    placements: document.placements.map((placement) => (joining.has(placement.id) ? { ...withoutItsGroup(placement), group: name, ...(baked ? { baked: true as const } : {}) } : placement)),
  });
}

/** The document with one element renamed (right-click "Rename…"); a sublayer's own floor boxes and cameras keep theirs. */
export function withPlacementRenamed(document: ModDocument, id: string, name: string): ModDocument {
  return { ...document, placements: document.placements.map((placement) => (placement.id === id && !isFixedPlacement(placement) ? { ...placement, label: name } : placement)) };
}

/** The document without the group named: its copies stay where they are, each on its own. */
export function withoutGroup(document: ModDocument, name: string): ModDocument {
  return { ...document, placements: document.placements.map((placement) => (placement.group === name ? withoutItsGroup(placement) : placement)) };
}

/**
 * The copies a click on `id` in the view selects: the whole group it belongs to, `id` last (the
 * one the Properties show); a copy of no group alone.
 */
export function clickedCopies(document: ModDocument, id: string): string[] {
  const group = document.placements.find((placement) => placement.id === id)?.group;
  const members = group === undefined ? [] : groupMembers(document, group);
  return members.length === 0 ? [id] : [...members.filter((member) => member !== id), id];
}

// ---------- copy and paste (Create: Ctrl+C, Ctrl+V, the right-click menu) ----------

/**
 * The copies `ids` as Create's clipboard keeps them: every copy named but a sublayer's own blocks (floor boxes, intro
 * camera: one each), with their groups (a group copied whole stays a group when pasted), in the document's order.
 */
export function copiedPlacements(document: ModDocument, ids: readonly string[]): ModPlacement[] {
  const chosen = new Set(ids);
  return document.placements.filter((placement) => chosen.has(placement.id) && !isFixedPlacement(placement));
}

/** The point of copies that goes where they are pasted or placed: their middle across, their lowest place. */
export function pasteAnchor(placements: readonly Pick<ModPlacement, "position">[]): Vec3 {
  const places = placements.map((placement) => placement.position);
  return [places.reduce((sum, place) => sum + place[0], 0) / places.length, Math.min(...places.map((place) => place[1])), places.reduce((sum, place) => sum + place[2], 0) / places.length];
}

/**
 * The document with the clipboard's copies added, each moved by `offset` (a RecycleVoxel pair's box B too), with new
 * ids, unpinned; each group of the clipboard becomes a new group of its own (the copies pasted are not in the groups
 * they were copied from), and a Barrel copied with what it shoots to shoots to that one's copy (alone, to the place where
 * it lands). Returns the new copies' ids, in order.
 */
export function withPastedPlacements(document: ModDocument, copied: readonly ModPlacement[], offset: Vec3): { document: ModDocument; ids: string[] } {
  const move = (point: Vec3): Vec3 => [point[0] + offset[0], point[1] + offset[1], point[2] + offset[2]];
  const groups = new Map<string, string>();
  let pasted = document;
  const ids: string[] = [];
  const newIds = new Map<string, string>();
  for (const placement of copied) {
    // A game layer's tunnel OUT is one only; a tunnel IN is never made again (an old mod's: not exported).
    if (placement.assetKey === TUNNEL_IN_KEY || (placement.assetKey === TUNNEL_OUT_KEY && hasExitTunnel(pasted))) {
      continue;
    }
    const { id: _id, pinned: _pinned, group, baked, target, ...rest } = placement;
    let newGroup: string | undefined;
    if (group !== undefined && copied.filter((other) => other.group === group).length >= 2) {
      newGroup = groups.get(group) ?? nextGroupName(pasted);
      groups.set(group, newGroup);
    }
    pasted = withPlacement(pasted, {
      ...rest,
      position: move(placement.position),
      ...(target === undefined ? {} : { target: { ...target, position: move(target.position) } }),
      ...(placement.barrel === undefined ? {} : { barrel: { ...placement.barrel, landing: move(placement.barrel.landing) } }),
      ...(placement.lookAt === undefined ? {} : { lookAt: move(placement.lookAt) }),
      ...(newGroup === undefined ? {} : { group: newGroup, ...(baked === undefined ? {} : { baked }) }),
    });
    const newId = pasted.placements[pasted.placements.length - 1]!.id;
    ids.push(newId);
    newIds.set(placement.id, newId);
  }
  const target = (to: BarrelTarget): BarrelTarget | null => {
    const id = newIds.get(to.id);
    return id === undefined ? null : { ...to, id };
  };
  const placements = pasted.placements.map((placement) =>
    placement.barrel?.to !== undefined && ids.includes(placement.id) ? { ...placement, barrel: withTarget(placement.barrel, target(placement.barrel.to)) } : placement,
  );
  return { document: { ...pasted, placements }, ids };
}

/** The group whose copies are exactly `ids` (in any order), or null. */
export function groupOfSelection(document: ModDocument, ids: readonly string[]): string | null {
  const group = document.placements.find((placement) => placement.id === ids[0])?.group;
  if (group === undefined) {
    return null;
  }
  const members = groupMembers(document, group);
  return members.length === ids.length && ids.every((id) => members.includes(id)) ? group : null;
}

/** The document without its last copy placed. */
export function withoutLastPlacement(document: ModDocument): ModDocument {
  return { ...document, placements: document.placements.slice(0, -1) };
}

// ---------- reading (a session file is outside data: everything is checked) ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readVec3(value: unknown, where: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3 || !value.every((item) => typeof item === "number" && Number.isFinite(item))) {
    throw new Error(`${where} must be three numbers.`);
  }
  return [value[0] as number, value[1] as number, value[2] as number];
}

function readTunnel(value: unknown, where: string): Tunnel {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const { radius, direction } = value;
  if (typeof radius !== "number" || !(radius > 0) || radius > 500) {
    throw new Error(`${where}.radius must be a number above 0 (at most 500).`);
  }
  if (typeof direction !== "number" || !Number.isFinite(direction)) {
    throw new Error(`${where}.direction must be a number (degrees).`);
  }
  return { position: readVec3(value["position"], `${where}.position`), radius, direction };
}

function readText(value: unknown, where: string, longest: number): string {
  if (typeof value !== "string" || value.length === 0 || value.length > longest) {
    throw new Error(`${where} must be a text of 1 to ${longest} characters.`);
  }
  return value;
}

function readSwitches(value: unknown, where: string): ModSwitch[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error(`${where} must be a list.`);
  }
  return value.map((item: unknown, index) => {
    if (!isRecord(item)) {
      throw new Error(`${where}[${index}] must be an object.`);
    }
    return {
      id: readText(item["id"], `${where}[${index}].id`, 64),
      name: readText(item["name"], `${where}[${index}].name`, SWITCH_NAME_MAX),
      saved: item["saved"] !== false,
    };
  });
}

function readTransform(value: unknown, where: string): PlacementTransform {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  return {
    position: readVec3(value["position"], `${where}.position`),
    rotation: readVec3(value["rotation"], `${where}.rotation`),
    scale: readVec3(value["scale"], `${where}.scale`),
  };
}

function readCellSize(value: unknown, where: string): number {
  if (typeof value === "number" && OLD_PIECE_CELL_SIZES[String(value)] !== undefined) {
    return OLD_PIECE_CELL_SIZES[String(value)]!;
  }
  if (typeof value !== "number" || !(PIECE_CELL_SIZES as readonly number[]).includes(value)) {
    throw new Error(`${where} must be one of ${PIECE_CELL_SIZES.join(", ")}.`);
  }
  return value;
}

/**
 * The document with a material chosen for one slot of a copied piece: the slot becomes `material` (a slot of the
 * palette `palette`), and the piece takes that palette (null: the palette of the map it was captured in).
 */
export function withPlacementMaterialChoice(document: ModDocument, id: string, slot: string, material: string, palette: string | null): ModDocument {
  const chosen = withPlacementMaterial(document, id, slot, material);
  return {
    ...chosen,
    placements: chosen.placements.map((placement) => {
      if (placement.id !== id) {
        return placement;
      }
      const { palette: _old, ...rest } = placement;
      return palette === null ? rest : { ...rest, palette };
    }),
  };
}

function readPalette(value: unknown, where: string): string {
  if (typeof value !== "string" || !PALETTE_NAME.test(value)) {
    throw new Error(`${where} must be the name of a game palette, such as "MeltLevel00".`);
  }
  return value;
}

function readMaterials(value: unknown, where: string): Record<string, string> {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object (material slot → material slot).`);
  }
  const materials: Record<string, string> = {};
  for (const [slot, material] of Object.entries(value)) {
    if (!MATERIAL_SLOT.test(slot) || typeof material !== "string" || !MATERIAL_SLOT.test(material)) {
      throw new Error(`${where}.${slot} must be a material slot, such as "Grass_Type_00", for a slot of the piece.`);
    }
    materials[slot] = material;
  }
  return materials;
}

function readPriority(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < PRIORITY_RANGE[0] || value > PRIORITY_RANGE[1]) {
    throw new Error(`${where} must be a whole number from ${PRIORITY_RANGE[0]} to ${PRIORITY_RANGE[1]}.`);
  }
  return value;
}

function readWaitAnim(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > WAIT_ANIM_MAX) {
    throw new Error(`${where} must be a whole number from 0 to ${WAIT_ANIM_MAX}.`);
  }
  return value;
}

function readDigDepths(value: unknown, where: string): Record<string, number> {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object (rain element Id → metres).`);
  }
  const depths: Record<string, number> = {};
  for (const [key, depth] of Object.entries(value)) {
    if (typeof depth !== "number" || !(depth > 0) || depth > DIG_DEPTH_MAX) {
      throw new Error(`${where}.${key} must be a number above 0 (at most ${DIG_DEPTH_MAX}).`);
    }
    depths[readText(key, `${where} (a key)`, 64)] = depth;
  }
  return depths;
}

function readGroupName(value: unknown, where: string): string {
  if (typeof value !== "string" || elementName(value) !== value) {
    throw new Error(`${where} must be a group's name ("Group001"…), ${ELEMENT_NAME_MAX} characters at most.`);
  }
  return value;
}

const MOOD_NAME = /^[A-Za-z0-9_]{1,64}$/;

function readWorldResetMood(value: unknown, where: string): WorldResetMood {
  if (!isRecord(value) || typeof value["environment"] !== "string" || !MOOD_NAME.test(value["environment"]) || typeof value["profile"] !== "string" || !MOOD_NAME.test(value["profile"])) {
    throw new Error(`${where} must be an object { "environment": a level's environment ("IceLevel"), "profile": one of its profiles ("IceLevel03") }.`);
  }
  const settings = value["settings"];
  if (settings === undefined) {
    return { environment: value["environment"], profile: value["profile"] };
  }
  if (!isRecord(settings) || !Object.entries(settings).every(([hash, setting]) => isMoodValue(hash, setting))) {
    throw new Error(`${where}.settings must be an object { "<a mood setting's hash>": a number, or 4 numbers for a colour }.`);
  }
  return { environment: value["environment"], profile: value["profile"], settings: settings as MoodValues };
}

function readGlow(value: unknown, where: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${where} must be true or false.`);
  }
  return value;
}

function readEnvEffect(value: unknown, where: string): string {
  if (typeof value !== "string" || !(value === "none" || /^EnvEffect[A-Za-z0-9_]{1,64}$/.test(value))) {
    throw new Error(`${where} must be "none" or an ambient effect of the game, such as "EnvEffectIceLevelBlizzard".`);
  }
  return value;
}

function readWorldReset(value: unknown, where: string): WorldReset {
  if (!isRecord(value) || typeof value["fog"] !== "boolean" || typeof value["actorDecor"] !== "boolean") {
    throw new Error(`${where} must be an object { "fog": true or false, "actorDecor": true or false }.`);
  }
  return {
    fog: value["fog"],
    actorDecor: value["actorDecor"],
    ...(value["glow"] === undefined ? {} : { glow: readGlow(value["glow"], `${where}.glow`) }),
    ...(value["envEffect"] === undefined ? {} : { envEffect: readEnvEffect(value["envEffect"], `${where}.envEffect`) }),
    // "look": its name before 2026-12-08.
    ...((value["mood"] ?? value["look"]) === undefined ? {} : { mood: readWorldResetMood(value["mood"] ?? value["look"], `${where}.mood`) }),
  };
}

function readCustomRain(value: unknown, where: string): CustomRain {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const number = (key: keyof typeof CUSTOM_RAIN_LIMITS, whole = false): number => {
    const [low, high] = CUSTOM_RAIN_LIMITS[key];
    const read = value[key];
    if (typeof read !== "number" || !Number.isFinite(read) || read < low || read > high || (whole && !Number.isInteger(read))) {
      throw new Error(`${where}.${key} must be a ${whole ? "whole " : ""}number from ${low} to ${high}.`);
    }
    return read;
  };
  const slot = (key: string, orNull: boolean): string | null => {
    const read = value[key];
    if (orNull && read === null) {
      return null;
    }
    if (typeof read !== "string" || !MATERIAL_SLOT.test(read)) {
      throw new Error(`${where}.${key} must be a material slot, such as "Snow_Type_00"${orNull ? ", or null" : ""}.`);
    }
    return read;
  };
  const model = value["model"];
  if (typeof model !== "string" || !(RAINFALL_AREA_MODELS as readonly string[]).includes(model)) {
    throw new Error(`${where}.model must be one of ${RAINFALL_AREA_MODELS.join(", ")}.`);
  }
  const behaviour = value["behaviour"];
  if (typeof behaviour !== "string" || !(RAIN_BEHAVIOURS as readonly string[]).includes(behaviour)) {
    throw new Error(`${where}.behaviour must be one of ${RAIN_BEHAVIOURS.join(", ")}.`);
  }
  return {
    model: model as RainfallAreaModel,
    interval: number("interval"),
    intervalJitter: number("intervalJitter"),
    width: number("width"),
    widthJitter: number("widthJitter"),
    height: number("height"),
    heightJitter: number("heightJitter"),
    slopeLimit: number("slopeLimit"),
    seed: number("seed", true),
    behaviour: behaviour as RainBehaviour,
    digDepth: number("digDepth"),
    material: slot("material", false) as string,
    palette: value["palette"] === null ? null : readPalette(value["palette"], `${where}.palette`),
    target: slot("target", true),
    priority: number("priority", true),
  };
}

function readVoxelSolid(value: unknown, where: string): VoxelSolid {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const { form, effect, material, model, partMaterials, sides, rounding, relief, reliefOff } = value;
  if (typeof form !== "string" || !(SOLID_FORMS as readonly string[]).includes(form)) {
    throw new Error(`${where}.form must be one of ${SOLID_FORMS.join(", ")}.`);
  }
  if (typeof effect !== "string" || !(SOLID_EFFECTS as readonly string[]).includes(effect)) {
    throw new Error(`${where}.effect must be one of ${SOLID_EFFECTS.join(", ")}.`);
  }
  if (typeof material !== "string" || !MATERIAL_SLOT.test(material)) {
    throw new Error(`${where}.material must be a material slot, such as "Rock_Type_00".`);
  }
  if (model !== undefined && (typeof model !== "string" || model.length === 0 || model.length > 64)) {
    throw new Error(`${where}.model must be an imported model's id.`);
  }
  if (
    partMaterials !== undefined &&
    (!Array.isArray(partMaterials) || partMaterials.length > MODEL_ELEMENTS_MAX || !partMaterials.every((slot) => slot === null || (typeof slot === "string" && MATERIAL_SLOT.test(slot))))
  ) {
    throw new Error(`${where}.partMaterials must be a list of at most ${MODEL_ELEMENTS_MAX} material slots or null.`);
  }
  const inRange = (read: unknown, [low, high]: readonly [number, number], whole: boolean): read is number =>
    typeof read === "number" && Number.isFinite(read) && read >= low && read <= high && (!whole || Number.isInteger(read));
  if (sides !== undefined && !inRange(sides, SOLID_SIDES_LIMITS, true)) {
    throw new Error(`${where}.sides must be a whole number from ${SOLID_SIDES_LIMITS[0]} to ${SOLID_SIDES_LIMITS[1]}.`);
  }
  if (rounding !== undefined && !inRange(rounding, SOLID_ROUNDING_LIMITS, false)) {
    throw new Error(`${where}.rounding must be a number from ${SOLID_ROUNDING_LIMITS[0]} to ${SOLID_ROUNDING_LIMITS[1]}.`);
  }
  const readRelief = relief === undefined ? undefined : readSolidRelief(relief, `${where}.relief`);
  if (reliefOff !== undefined && reliefOff !== true) {
    throw new Error(`${where}.reliefOff must be true when present.`);
  }
  return {
    form: form as SolidForm,
    effect: effect as SolidEffect,
    material,
    ...(model === undefined ? {} : { model }),
    ...(partMaterials === undefined ? {} : { partMaterials: partMaterials as (string | null)[] }),
    ...(sides === undefined ? {} : { sides }),
    ...(rounding === undefined ? {} : { rounding }),
    ...(readRelief === undefined ? {} : { relief: readRelief }),
    ...(reliefOff === true ? { reliefOff } : {}),
  };
}

function readSwitchLinks(value: unknown, where: string): Record<string, string> {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object (slot → switch id).`);
  }
  const links: Record<string, string> = {};
  for (const [key, id] of Object.entries(value)) {
    links[readText(key, `${where} (a slot)`, 200)] = readText(id, `${where}.${key}`, 64);
  }
  return links;
}

function readPlacement(value: unknown, where: string): ModPlacement {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  return {
    ...(value["target"] === undefined ? {} : { target: readTransform(value["target"], `${where}.target`) }),
    ...(value["dialogue"] === undefined ? {} : { dialogue: readDialogue(value["dialogue"], `${where}.dialogue`) }),
    ...(value["bananaName"] === undefined ? {} : { bananaName: readGameName(value["bananaName"], `${where}.bananaName`) }),
    ...(value["checkpointName"] === undefined ? {} : { checkpointName: readGameName(value["checkpointName"], `${where}.checkpointName`) }),
    ...(value["cellSize"] === undefined ? {} : { cellSize: readCellSize(value["cellSize"], `${where}.cellSize`) }),
    ...(value["digDepths"] === undefined ? {} : { digDepths: readDigDepths(value["digDepths"], `${where}.digDepths`) }),
    ...(value["element"] === undefined ? {} : { element: readText(value["element"], `${where}.element`, 64) }),
    ...(value["waitAnim"] === undefined ? {} : { waitAnim: readWaitAnim(value["waitAnim"], `${where}.waitAnim`) }),
    ...(value["materials"] === undefined ? {} : { materials: readMaterials(value["materials"], `${where}.materials`) }),
    ...(value["palette"] === undefined ? {} : { palette: readPalette(value["palette"], `${where}.palette`) }),
    ...(value["priority"] === undefined ? {} : { priority: readPriority(value["priority"], `${where}.priority`) }),
    ...(value["notAffectedByRain"] === true ? { notAffectedByRain: true as const } : {}),
    ...(value["group"] === undefined ? {} : { group: readGroupName(value["group"], `${where}.group`) }),
    ...(value["group"] !== undefined && value["baked"] === true ? { baked: true as const } : {}),
    ...(value["worldReset"] === undefined ? {} : { worldReset: readWorldReset(value["worldReset"], `${where}.worldReset`) }),
    ...(value["customRain"] === undefined ? {} : { customRain: readCustomRain(value["customRain"], `${where}.customRain`) }),
    ...(value["water"] === undefined ? {} : { water: readWater(value["water"], `${where}.water`) }),
    ...(value["introCameras"] !== undefined
      ? { introCameras: readIntroCameras(value["introCameras"], `${where}.introCameras`) }
      : value["introFraming"] !== undefined
        ? { introCameras: readOldIntroFraming(value["introFraming"], `${where}.introFraming`) }
        : {}),
    ...(value["sameAsIntro"] === true ? { sameAsIntro: true as const } : {}),
    ...(value["solid"] === undefined ? {} : { solid: readVoxelSolid(value["solid"], `${where}.solid`) }),
    ...(value["switchLinks"] === undefined ? {} : { switchLinks: readSwitchLinks(value["switchLinks"], `${where}.switchLinks`) }),
    ...(value["script"] === undefined ? {} : { script: readScript(value["script"], `${where}.script`) }),
    ...(value["region"] === undefined ? {} : { region: readRegion(value["region"], `${where}.region`) }),
    ...(value["barrel"] === undefined ? {} : { barrel: readBarrel(value["barrel"], `${where}.barrel`) }),
    ...(value["lookAt"] === undefined ? {} : { lookAt: readLookAt(value["lookAt"], `${where}.lookAt`) }),
    id: readText(value["id"], `${where}.id`, 64),
    // The World mood block was "Default environment" before 2026-12-07, then "World reset" until 2026-12-22.
    assetKey: isWorldResetKey(value["assetKey"]) ? WORLD_RESET_KEY : readText(value["assetKey"], `${where}.assetKey`, 1000),
    label: isWorldResetKey(value["assetKey"]) && OLD_WORLD_RESET_NAMES.has(value["label"]) ? WORLD_RESET_NAME : readText(value["label"], `${where}.label`, 500),
    position: readVec3(value["position"], `${where}.position`),
    // Copies saved before they could be turned or stretched have neither.
    rotation: value["rotation"] === undefined ? [0, 0, 0] : readVec3(value["rotation"], `${where}.rotation`),
    scale: value["scale"] === undefined ? [1, 1, 1] : readVec3(value["scale"], `${where}.scale`),
    pinned: value["pinned"] === true,
  };
}

/** A mod document from parsed JSON (a session file); throws with the faulty field's path. */
export function readModDocument(value: unknown, where: string): ModDocument {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  if (value["kind"] !== "sublayer" && value["kind"] !== "gameLayer") {
    throw new Error(`${where}.kind must be "sublayer" or "gameLayer".`);
  }
  const placements = value["placements"];
  if (!Array.isArray(placements)) {
    throw new Error(`${where}.placements must be a list.`);
  }
  const read = placements.map((placement, index) => readPlacement(placement, `${where}.placements[${index}]`));
  // Documents saved before mods had switches have none.
  const switches = readSwitches(value["switches"], `${where}.switches`);
  // Documents saved before mods had details have none.
  const info = value["info"] === undefined ? {} : { info: readModInfo(value["info"], `${where}.info`) };
  // Documents saved before the Import environment have no models.
  const models = value["models"] === undefined ? {} : { models: readModels(value["models"], `${where}.models`) };
  const assets = value["assets"] === undefined ? {} : { assets: readModAssets(value["assets"], `${where}.assets`) };
  if (value["kind"] === "gameLayer") {
    const { stage, scenario, sublayer } = value;
    if (typeof stage !== "string" || !/^[A-Za-z0-9_]{1,64}$/.test(stage)) {
      throw new Error(`${where}.stage must be the name of one of the game's maps.`);
    }
    if (typeof scenario !== "number" || !Number.isInteger(scenario) || scenario < 1 || scenario > 99) {
      throw new Error(`${where}.scenario must be a scenario's number (from 1).`);
    }
    if (sublayer !== null && (typeof sublayer !== "number" || !Number.isInteger(sublayer) || sublayer < 0 || sublayer > 99)) {
      throw new Error(`${where}.sublayer must be a sublayer's index, or null.`);
    }
    const alsoIn = value["alsoIn"] ?? [];
    if (!Array.isArray(alsoIn) || !alsoIn.every((number): number is number => typeof number === "number" && Number.isInteger(number) && number >= 1 && number <= 99)) {
      throw new Error(`${where}.alsoIn must be a list of scenario numbers (from 1).`);
    }
    return withOtherScenarios({ kind: "gameLayer", ...info, stage, scenario, sublayer, placements: read, switches, ...models, ...assets }, alsoIn);
  }
  // A sublayer saved before its floor boxes, its intro camera, its return camera or its world limit gets them (around
  // its tunnels; its wall around all it holds).
  return withWorldLimit(withReturnCamera(withIntroCamera(withFloorBoxes({
    kind: "sublayer",
    ...info,
    arrival: readTunnel(value["arrival"], `${where}.arrival`),
    exit: readTunnel(value["exit"], `${where}.exit`),
    placements: read,
    switches,
    ...models,
    ...assets,
  }))), true);
}

function readModInfo(value: unknown, where: string): ModInfo {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const text = (key: string, longest: number): string => {
    const field = value[key];
    if (typeof field !== "string" || field.length > longest) {
      throw new Error(`${where}.${key} must be a text of ${longest} characters at most.`);
    }
    return field;
  };
  const optional = (key: string, longest: number): string | null => (value[key] === null || value[key] === undefined ? null : text(key, longest));
  const layerCount = value["layerCount"];
  if (typeof layerCount !== "number" || !Number.isInteger(layerCount) || layerCount < 1 || layerCount > 99) {
    throw new Error(`${where}.layerCount must be a whole number from 1 to 99.`);
  }
  // Absent in documents saved before the names (2026-12-05): none.
  const names = value["sublayerNames"] ?? [];
  if (!Array.isArray(names) || names.length > 99 || !names.every((name) => typeof name === "string" && name.length <= 200)) {
    throw new Error(`${where}.sublayerNames must be a list of texts of 200 characters at most.`);
  }
  return {
    name: text("name", 200),
    layerCount,
    sublayerNames: names as string[],
    author: text("author", 200),
    version: optional("version", 50),
    description: optional("description", 5000),
    contact: optional("contact", 500),
    website: optional("website", 500),
    // Absent in documents saved before the release notes (2026-12-14): none.
    releaseNotes: optional("releaseNotes", 2000),
    // Absent in mods not exported since the identity was added (2026-12-09).
    ...(value["idKey"] === undefined ? {} : { idKey: text("idKey", 500) }),
  };
}

// ---------- Imported models (the Import environment: editor/renderer/importPage.ts) ----------

/**
 * A 3D model made into a voxel piece: its elements (one STL file each, in one material slot), on cells of `cellSize`.
 * Kept in the mod (its triangles in the session); a copy of it in Create places the piece (assetKey `model:<id>`), which
 * the export writes as an "addVoxelPiece" with a "model" source and the elements as STL files in "assets/" (the patcher
 * makes the voxels at install: core/voxel/meshPiece.ts).
 */
export interface ImportedModel {
  readonly id: string;
  readonly name: string;
  /** The piece's cell size in metres (CELL_SIZE_BY_PARTS_TYPE's sizes). */
  readonly cellSize: number;
  readonly elements: readonly ImportedModelElement[];
}

export interface ImportedModelElement {
  readonly name: string;
  /** Its material slot ("Rock_Type_00"): the palette of the map it is placed in gives the material. */
  readonly material: string;
  /** The palette chosen with the slot in the material window (only to show its name), or null. */
  readonly palette: string | null;
  /** Its triangles, in metres in the piece's own frame (its bottom centre at 0): base64 of float32 (little endian), 9 per triangle. */
  readonly triangles: string;
}

/**
 * A model as a Write block of it takes it: its elements with the block's own materials (`partMaterials`) where it
 * has them. The same model when it has none.
 */
export function modelWithPartMaterials(model: ImportedModel, partMaterials: readonly (string | null)[] | undefined): ImportedModel {
  if (partMaterials === undefined || !partMaterials.some((slot, index) => slot !== null && index < model.elements.length && slot !== model.elements[index]?.material)) {
    return model;
  }
  return { ...model, elements: model.elements.map((element, index) => ((partMaterials[index] ?? null) === null ? element : { ...element, material: partMaterials[index] as string })) };
}

/** A Write / Erase / Dig block's name: `typed` trimmed, or its automatic name ("Cube Write") when `typed` is empty. */
export function withVoxelSolidLabel(document: ModDocument, id: string, typed: string): ModDocument {
  const name = typed.trim().slice(0, VOXEL_SOLID_NAME_MAX);
  return {
    ...document,
    placements: document.placements.map((placement) =>
      placement.id !== id || !isVoxelSolid(placement) ? placement : { ...placement, label: name === "" ? voxelSolidName(voxelSolidOf(placement)) : name },
    ),
  };
}
/** The longest name a block takes (as a region's). */
export const VOXEL_SOLID_NAME_MAX = 60;

export const MODEL_KEY_PREFIX = "model:";
/** The cell size advised for a new model (one of `PIECE_CELL_SIZES`): the game's default type for map objects, on the map. */
export const MODEL_CELL_SIZE_ADVISED = 1;
/** The most elements a model may have (the patcher's limit too). */
export const MODEL_ELEMENTS_MAX = 64;
const MODEL_NAME_MAX = 60;

export function modelsOf(document: ModDocument): readonly ImportedModel[] {
  return document.models ?? [];
}

export function modelKey(id: string): string {
  return `${MODEL_KEY_PREFIX}${id}`;
}

/** The model a copy places, or null for any other copy. */
export function modelOfPlacement(document: ModDocument, placement: Pick<ModPlacement, "assetKey">): ImportedModel | null {
  if (!placement.assetKey.startsWith(MODEL_KEY_PREFIX)) {
    return null;
  }
  const id = placement.assetKey.slice(MODEL_KEY_PREFIX.length);
  return modelsOf(document).find((model) => model.id === id) ?? null;
}

export function isModelPlacement(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey.startsWith(MODEL_KEY_PREFIX);
}

/** Adds a model (a new id), or puts it in place of the one with its id; its copies take its new name, but those renamed. */
export function withModel(document: ModDocument, model: Omit<ImportedModel, "id"> & { readonly id?: string }): { document: ModDocument; id: string } {
  const models = modelsOf(document);
  let id = model.id;
  if (id === undefined) {
    let number = models.length + 1;
    while (models.some((candidate) => candidate.id === `m${number}`)) {
      number++;
    }
    id = `m${number}`;
  }
  const made: ImportedModel = { ...model, id };
  const before = models.find((candidate) => candidate.id === id);
  const replaced = before !== undefined;
  const key = modelKey(id);
  return {
    id,
    document: {
      ...document,
      models: replaced ? models.map((candidate) => (candidate.id === id ? made : candidate)) : [...models, made],
      placements: document.placements.map((placement) => (placement.assetKey === key && placement.label === before?.name ? { ...placement, label: made.name } : placement)),
    },
  };
}

/** Takes a model out of the mod, with its copies. */
export function withoutModel(document: ModDocument, id: string): ModDocument {
  const key = modelKey(id);
  return {
    ...document,
    models: modelsOf(document).filter((model) => model.id !== id),
    placements: document.placements
      .filter((placement) => placement.assetKey !== key)
      // A Write / Erase / Dig block in the form of the model goes back to a cube.
      .map((placement) => {
        const solid = placement.solid;
        if (solid?.model !== id) {
          return placement;
        }
        const { model: _, ...rest } = solid;
        return { ...placement, solid: { ...rest, form: "cube" as const } };
      }),
  };
}

/** Triangles as the session keeps them (base64 of little-endian float32). */
export function encodeTriangles(triangles: Float32Array): string {
  const bytes = new Uint8Array(triangles.length * 4);
  const view = new DataView(bytes.buffer);
  triangles.forEach((value, index) => view.setFloat32(index * 4, value, true));
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

export function decodeTriangles(text: string): Float32Array {
  const binary = atob(text);
  if (binary.length % 36 !== 0) {
    throw new Error("A model's triangles must be 9 numbers of 4 bytes each.");
  }
  const view = new DataView(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) {
    view.setUint8(index, binary.charCodeAt(index));
  }
  const triangles = new Float32Array(binary.length / 4);
  for (let index = 0; index < triangles.length; index++) {
    triangles[index] = view.getFloat32(index * 4, true);
  }
  return triangles;
}

function readModels(value: unknown, where: string): ImportedModel[] {
  if (!Array.isArray(value)) {
    throw new Error(`${where} must be a list.`);
  }
  const seen = new Set<string>();
  return value.map((model, index) => {
    const at = `${where}[${index}]`;
    if (!isRecord(model)) {
      throw new Error(`${at} must be an object.`);
    }
    const { id, name, cellSize, elements } = model;
    if (typeof id !== "string" || !/^m\d{1,6}$/.test(id) || seen.has(id)) {
      throw new Error(`${at}.id must be "m" and a number, once.`);
    }
    seen.add(id);
    if (typeof name !== "string" || name.trim() === "" || name.length > MODEL_NAME_MAX) {
      throw new Error(`${at}.name must be a text of 1 to ${MODEL_NAME_MAX} characters.`);
    }
    if (typeof cellSize !== "number" || !(PIECE_CELL_SIZES as readonly number[]).includes(cellSize)) {
      throw new Error(`${at}.cellSize must be one of ${PIECE_CELL_SIZES.join(", ")}.`);
    }
    if (!Array.isArray(elements) || elements.length === 0 || elements.length > MODEL_ELEMENTS_MAX) {
      throw new Error(`${at}.elements must be a list of 1 to ${MODEL_ELEMENTS_MAX} elements.`);
    }
    return {
      id,
      name,
      cellSize,
      elements: elements.map((element, elementIndex) => {
        const place = `${at}.elements[${elementIndex}]`;
        if (!isRecord(element)) {
          throw new Error(`${place} must be an object.`);
        }
        const { name: elementName, material, palette, triangles } = element;
        if (typeof elementName !== "string" || elementName.length > MODEL_NAME_MAX) {
          throw new Error(`${place}.name must be a text of ${MODEL_NAME_MAX} characters at most.`);
        }
        if (typeof material !== "string" || !MATERIAL_SLOT.test(material)) {
          throw new Error(`${place}.material must be a material slot, such as "Rock_Type_00".`);
        }
        if (palette !== null && palette !== undefined && (typeof palette !== "string" || palette.length > 64)) {
          throw new Error(`${place}.palette must be a palette's name, or null.`);
        }
        if (typeof triangles !== "string") {
          throw new Error(`${place}.triangles must be base64 text.`);
        }
        decodeTriangles(triangles);
        return { name: elementName, material, palette: typeof palette === "string" ? palette : null, triangles };
      }),
    };
  });
}
