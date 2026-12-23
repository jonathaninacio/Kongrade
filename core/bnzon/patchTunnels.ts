/**
 * The tunnels a patch declares (`BnzonPatch.tunnels`: where each opens, where it faces), made by Kongrade Patcher at
 * installation (the patch holds only their place and direction). The recipe is the one the tests
 * in game validated, for the Rhinodrome
 * (RaceLevelStage), whose numbers it uses:
 *   - a hollow tube of radius 15 (BaseRock inside, Seal outside, 1.6 m each) from the ring down to −600, under the
 *     death area at the bottom of the map (−92.8 to −592.8), in 3 pieces (a piece is at most ~340 m high), Priority 2;
 *   - the Seal material added to the Rhinodrome's material preset (it does not have it);
 *   - open (a mod follows in the patcher's list): a peg to break, a copy of the Rhinodrome's exit peg (its Sinkhole of
 *     radius 14 deep to the tube's bottom, its two VoidMaterialArea), turned to the tunnel's direction + 180°, without its
 *     mission link, its saved "destroyed" switch copied and its own case in the save; and the protection from the death
 *     area and the centred fall along the tube, copies of the Rhinodrome's exit hole's;
 *   - plugged (the last mod of the list): no peg, no zones; a solid BaseRock plug closes the tube's
 *     top 8 m;
 *   - open, but with no ground in its ring (a sublayer's exit placed off the land): a stopper, the disc of stone a mod's
 *     author would put there, which the peg digs through (`stopperOperation`, 2026-12-23). Never with ground: a stopper
 *     there spoiled the look of the entrance;
 *   - open, its mood (2026-12-07): a graphics area around the tube with a dark, misty profile (TUNNEL_ENVIRONMENT_PROFILE),
 *     from 15 m under the ring to 15 m above the tube's bottom (TUNNEL_MOOD_INSET).
 * A sublayer's exit is made the same way when it is placed (core/bnzon/placeSublayer.ts), its tube down to under its own
 * death zone instead of −600.
 *
 * The operations are written as a patch would write them and read by `parseBnzon`: checked as any patch's.
 */

import { parseBnzon } from "./parseBnzon.ts";
import type { AddVoxelPieceOperation, BnzonOperation, BnzonPatch, PatchTunnel } from "./bnzonTypes.ts";
import type { TubeTop } from "../voxel/groundInTube.ts";
import { namespaceMark } from "./namespaceMark.ts";

/** The map the recipe is for. */
export const TUNNEL_RECIPE_STAGE = "RaceLevelStage";

const STONE = 1.6;
const SEAL = 1.6;
/** The tube's bottom: under the Rhinodrome's death area (centre −342.8, 10 × 50 high: down to −592.8). */
export const RHINODROME_EXIT_BOTTOM = -600;
const SEGMENTS = 3;
const PLUG_HEIGHT = 8;
/** How deep under the ring the ground of an open exit is looked for. */
const GROUND_DEPTH = 8;
/**
 * The stopper of an open exit with no ground in its ring: a disc wider than the ring (18.2 m), as an editor's Write block.
 * In game on 2026-12-23: a stopper like the plug (inside the tube) stayed closed once the peg was broken; a disc of the
 * tube's radius opened, with ugly edges; this one opens cleanly.
 */
const STOPPER = { wider: 7, height: 6, cellSize: 1, partsType: "MapObjDefault" } as const;
const SINKHOLE_RADIUS = 14;
const ZONE_ABOVE = 3;
/** A piece is built in its own frame, its axis at (32, 32). */
const LOCAL = 32;
const TUBE_PRIORITY = 2;
const PEG_BELOW_TOP = 0.15;
const PEG = "27d5503a-516f-4673-9054-9654c6b82cc0";
const DEATH_PROTECTION = "49b0229a-2173-4c4f-8e93-7f03afddbd0d";
const CENTRED_FALL = "f6745d84-dd65-44c1-8d39-3f291cfa18dd";
/**
 * The mood of an open tunnel (the standard tunnels dark and misty): a graphics area around its
 * tube names the profile "KgTunnel", added to the Rhinodrome's environment file by the first exit (the modatory mod's).
 * The profile is the desert's dark one (desertlevel01black), proved in game as a sublayer's mood.
 * The area is a copy of a BranchLevelStage GraphicsArea (AreaCubeCenter: 10 m per unit of Scale, centred).
 */
export const TUNNEL_ENVIRONMENT_PROFILE = "KgTunnel";
// The kinds proved in game (without the desert's bssprojgfxbase, which the profile shares with DesertLevel01).
const TUNNEL_MOOD = { environment: "RaceLevel", fromEnvironment: "DesertLevel", profile: "DesertLevel01Black", kinds: ["bprojgfxbase", "baglblm", "bagldof"] } as const;
const GRAPHICS_AREA = { map: "BranchLevelStage", id: "cd972e5d-a9e9-4510-8184-25a5a5d26249" } as const;
/**
 * How far inside the tube the tunnel's mood begins under the ring and ends above the tube's bottom
 * (with the mood from 10 m above the ring, a camera passing near the tunnel went dark). A tube too short for
 * it keeps its middle half dark.
 */
export const TUNNEL_MOOD_INSET = 15;
/**
 * How many frames the mood takes to come and go (the game's areas: 60). With 60, the changes at
 * the tunnel's top and bottom are a bit abrupt.
 */
const MOOD_FADE_FRAMES = 180;
/** Above the floor areas (whose Priority is their floor index). */
const MOOD_PRIORITY = 100;

/** The stone that closes the top of the last floor's tube, flush with its ring. */
function plugOperation({ position: [ax, top, az], radius }: PatchTunnel, scenarios: readonly number[], seed: string, pieceName: string): object {
  return {
    operation: "addVoxelPiece",
    map: TUNNEL_RECIPE_STAGE,
    scenarios,
    name: `${pieceName}Plug`,
    partsType: "MapObjDefault80cm",
    position: at(ax - LOCAL, top - PLUG_HEIGHT, az - LOCAL),
    rotationY: 0,
    idSeed: `${seed}/plug`,
    comment: "MOD: Tunnel OUT plug (the last mod of the list: closed)",
    shapes: [{ shape: "cylinder", centerX: LOCAL, centerZ: LOCAL, baseY: 0, height: PLUG_HEIGHT, radius, material: "BaseRock_Type_00" }],
    set: { Priority: { $i32: TUBE_PRIORITY } },
  };
}

/** The stopper of an open exit with no ground in its ring: where the ground is looked for, and the piece added without. */
export interface ExitStopper {
  readonly tube: TubeTop;
  readonly piece: AddVoxelPieceOperation;
}

/** The top of the hole of an exit at `tunnel`, where its ground is looked for: the peg stands on what is there. */
export function exitTubeTop(tunnel: PatchTunnel): TubeTop {
  return { position: tunnel.position, radius: SINKHOLE_RADIUS, depth: GROUND_DEPTH };
}

/**
 * The stopper of an open exit (JSON), its top flush with the ring, added only when no ground is in its ring. Its Id is
 * not the plug's: the save keeps the holes of a piece by its Id.
 */
export function stopperOperation(tunnel: PatchTunnel, scenarios: readonly number[], seed: string, pieceName: string): object {
  const [ax, top, az] = tunnel.position;
  const radius = tunnel.radius + STOPPER.wider;
  // At its box's lowest corner, a hundredth of a metre away, as the editor's Write blocks.
  const margin = 0.01;
  return {
    operation: "addVoxelPiece",
    map: TUNNEL_RECIPE_STAGE,
    scenarios,
    name: `${pieceName}Stopper`,
    partsType: STOPPER.partsType,
    position: at(ax - radius - margin, top - STOPPER.height - margin, az - radius - margin),
    idSeed: `${seed}/stopper`,
    comment: "MOD: Tunnel OUT stopper (no ground in the ring: the peg digs through it)",
    palette: "RaceLevel00",
    solids: {
      solids: [
        {
          form: "cylinder",
          effect: "write",
          center: at(radius + margin, STOPPER.height / 2 + margin, radius + margin),
          size: at(2 * radius, STOPPER.height, 2 * radius),
          rotation: at(0, 0, 0),
          material: "BaseRock_Type_00",
        },
      ],
      rotation: at(0, 0, 0),
      scale: at(1, 1, 1),
      cellSize: STOPPER.cellSize,
      rainfalls: [],
    },
  };
}

const f32 = (value: number): { $f32: number } => ({ $f32: value });
const at = (x: number, y: number, z: number): { X: number; Y: number; Z: number } => ({ X: x, Y: y, Z: z });
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * An exit tunnel of the Rhinodrome at `tunnel` (the top of its ring), its tube down to `bottom`, open or plugged, as
 * patch operations (JSON).
 */
export function exitOperations(
  tunnel: PatchTunnel,
  scenarios: readonly number[],
  seed: string,
  pieceName: string,
  plugged: boolean,
  bottom: number = RHINODROME_EXIT_BOTTOM,
  withSeal = true,
): object[] {
  const BOTTOM = bottom;
  const [ax, top, az] = tunnel.position;
  const radius = tunnel.radius;
  const outerStone = radius + STONE;
  const segmentHeight = (top - BOTTOM) / SEGMENTS;
  const map = TUNNEL_RECIPE_STAGE;
  const cylinder = (height: number, outer: number, inner: number, material: string): object => ({
    shape: "cylinder",
    centerX: LOCAL,
    centerZ: LOCAL,
    baseY: 0,
    height,
    radius: outer,
    ...(inner > 0 ? { innerRadius: inner } : {}),
    material,
  });
  const operations: object[] = [];
  for (let index = 0; index < SEGMENTS; index++) {
    operations.push({
      operation: "addVoxelPiece",
      map,
      scenarios,
      name: `${pieceName}${index}`,
      partsType: "MapObjDefault80cm",
      position: at(ax - LOCAL, BOTTOM + index * segmentHeight, az - LOCAL),
      rotationY: 0,
      idSeed: `${seed}/tube-${index}`,
      comment: `MOD: Tunnel OUT ${index + 1}/${SEGMENTS} (hollow: stone inside, Seal outside)`,
      shapes: [cylinder(segmentHeight, outerStone, radius, "BaseRock_Type_00"), cylinder(segmentHeight, outerStone + SEAL, outerStone, "Seal_Type_00")],
      set: { Priority: { $i32: TUBE_PRIORITY } },
    });
  }
  // The Seal material is added once, by the first exit (the modatory mod's): a second "isNew" would find it there.
  if (withSeal) {
    operations.push({
      operation: "setDataValue",
      file: "Voxel/VoxelMaterialPreset.alsarc.zs",
      member: "RaceLevel00.al__VoxelMaterialPreset.bgyml",
      field: "Seal",
      isNew: true,
      value: "Work/Voxel/VoxelMaterialNatureList/SealDefault.al__VoxelMaterialNatureList.gyml",
    });
  }
  if (plugged) {
    operations.push(plugOperation(tunnel, scenarios, seed, pieceName));
    return operations;
  }
  const pegSwitch = `${seed}/peg-destroyed`;
  operations.push({
    operation: "copySwitch",
    map,
    fromMap: map,
    fromList: "ObjectList",
    objectId: PEG,
    link: "Links.SaveDestroyedOn.0",
    idSeed: pegSwitch,
    saveData: true,
    set: { comment: "MOD: Tunnel OUT peg destroyed (saved)" },
  });
  const turn = (tunnel.direction + 180) % 360;
  const turned: Record<string, { $f32: number }> = {};
  for (const prefix of ["", "Links.Sinkhole.0.", "Links.VoidMaterialArea.0.", "Links.VoidMaterialArea.1."]) {
    turned[`${prefix}Rotate.X`] = f32(0);
    turned[`${prefix}Rotate.Y`] = f32(turn);
    turned[`${prefix}Rotate.Z`] = f32(0);
  }
  operations.push({
    operation: "copyObject",
    fromMap: map,
    fromList: "ObjectList",
    objectId: PEG,
    toMap: map,
    scenarios,
    toList: "ObjectList",
    idSeed: `${seed}/peg`,
    remove: ["Links.WriteClearMission", "Links.SaveDestroyedOn"],
    saveData: true,
    moveTo: at(ax, top - PEG_BELOW_TOP, az),
    set: {
      comment: "MOD: Tunnel OUT peg (break it to dig the hole)",
      "Links.SaveDestroyedOn": [{ $node: pegSwitch }],
      ...turned,
      "Links.Sinkhole.0.Scale.Y": f32(round3((top - BOTTOM) / 5 + 1)),
      "Links.Sinkhole.0.Scale.X": f32(SINKHOLE_RADIUS / 5),
      "Links.Sinkhole.0.Scale.Z": f32(SINKHOLE_RADIUS / 5),
    },
  });
  const zoneHeight = top + ZONE_ABOVE - BOTTOM;
  for (const [objectId, name] of [
    [DEATH_PROTECTION, "death-zone protection"],
    [CENTRED_FALL, "centred fall"],
  ] as const) {
    operations.push({
      operation: "copyObject",
      fromMap: map,
      fromList: "AreaList",
      objectId,
      toMap: map,
      scenarios,
      toList: "AreaList",
      idSeed: `${seed}/${name.replace(/ /g, "-")}`,
      moveTo: at(ax, BOTTOM, az),
      set: {
        Links: {},
        comment: `MOD: Tunnel OUT ${name}`,
        "Rotate.X": f32(0),
        "Rotate.Y": f32(0),
        "Rotate.Z": f32(0),
        "Scale.X": f32(radius / 5),
        "Scale.Y": f32(round3(zoneHeight / 5)),
        "Scale.Z": f32(radius / 5),
      },
    });
  }
  // The tunnel's mood: its profile once (with the Seal, by the first exit), then an area around the tube naming it.
  if (withSeal) {
    operations.push({ operation: "useEnvironmentProfile", name: TUNNEL_ENVIRONMENT_PROFILE, ...TUNNEL_MOOD });
  }
  const moodInset = Math.min(TUNNEL_MOOD_INSET, (top - BOTTOM) / 4);
  const moodBottom = BOTTOM + moodInset;
  const moodHeight = top - moodInset - moodBottom;
  const lookWidth = 2 * (outerStone + SEAL);
  operations.push({
    operation: "copyObject",
    fromMap: GRAPHICS_AREA.map,
    fromList: "AreaList",
    objectId: GRAPHICS_AREA.id,
    toMap: map,
    scenarios,
    toList: "AreaList",
    idSeed: `${seed}/mood`,
    moveTo: at(ax, round3(moodBottom + moodHeight / 2), az),
    set: {
      Links: {},
      comment: "MOD: Tunnel OUT mood (dark and misty)",
      EnvName: TUNNEL_ENVIRONMENT_PROFILE,
      EnvObjSetIndex: { $i32: 0 },
      Priority: { $i32: MOOD_PRIORITY },
      InterpolationFrame: f32(MOOD_FADE_FRAMES),
      "Rotate.X": f32(0),
      "Rotate.Y": f32(0),
      "Rotate.Z": f32(0),
      "Scale.X": f32(round3(lookWidth / 10)),
      "Scale.Y": f32(round3(moodHeight / 10)),
      "Scale.Z": f32(round3(lookWidth / 10)),
    },
  });
  return operations;
}

/**
 * The operations that make the tunnels `patch` declares (none: no operation), open or `plugged` (the last mod of the
 * patcher's list). Throws for a tunnel without a recipe yet.
 */
export function tunnelOperations(patch: BnzonPatch, plugged: boolean): BnzonOperation[] {
  const { arrival, exit } = patch.tunnels;
  if (arrival === null && exit === null) {
    return [];
  }
  if (patch.kind === "sublayer") {
    throw new Error(`"${patch.name}" is a sublayer mod: its tunnels are made when it is placed under the floor above (core/bnzon/placeSublayer.ts).`);
  }
  if (arrival !== null) {
    throw new Error(`"${patch.name}" declares an arrival tunnel in a game map: the patcher has no recipe for it yet.`);
  }
  if (exit === null) {
    return [];
  }
  if (patch.map !== TUNNEL_RECIPE_STAGE) {
    throw new Error(`"${patch.name}" declares an exit tunnel in ${patch.map}: the patcher only makes the Rhinodrome's (${TUNNEL_RECIPE_STAGE}) yet.`);
  }
  const operations = exitOperations(exit, [patch.scenario], "tunnel-out", `Kg${namespaceMark(patch.idNamespace)}_TunnelOut`, plugged);
  // Written as a patch writes them, checked as any patch's.
  const text = JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: patch.recompVersion,
    game: patch.game,
    gameVersion: patch.gameVersion,
    tool: patch.tool,
    name: patch.name,
    author: patch.author,
    idNamespace: patch.idNamespace,
    map: patch.map,
    scenario: patch.scenario,
    operations,
  });
  return [...parseBnzon(text).operations];
}
