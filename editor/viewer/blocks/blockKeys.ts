/**
 * The keys and the names of the elements that Kongrade makes itself: the tunnels, the cameras and the blocks.
 *
 * The `assetKey` of an element says what it is. A copy of something of the game has the key of its card, and a copy of
 * a model starts with "model:". The keys of this file start with "builtin:". They are in the sessions of the users, so
 * they never change.
 */

/** A Write, Erase or Dig block (`voxelSolid.ts`). */
export const VOXEL_SOLID_KEY = "builtin:VoxelSolid";

/** The two boxes of a Recycle voxel (`recycleVoxel.ts`). */
export const RECYCLE_VOXEL_KEY = "builtin:RecycleVoxel";
export const RECYCLE_VOXEL_NAME = "RecycleVoxel";

/** Water to swim in (`waterBlock.ts`). */
export const WATER_KEY = "builtin:Water";
export const WATER_NAME = "Water";

/** A rain that the user sets up (`customRain.ts`). */
export const CUSTOM_RAIN_KEY = "builtin:CustomRain";
export const CUSTOM_RAIN_NAME = "Custom rain";

/** The light and the mist of the sublayer (`mood/worldMood.ts`). */
export const WORLD_RESET_KEY = "builtin:WorldReset";
export const WORLD_RESET_NAME = "World mood";

/** The two cameras of a sublayer (`cameras/movingCameras.ts`). */
export const INTRO_CAMERA_KEY = "builtin:IntroCamera";
export const INTRO_CAMERA_LABEL = "Intro camera";
export const RETURN_CAMERA_KEY = "builtin:ReturnCamera";
export const RETURN_CAMERA_LABEL = "Return camera";

/** The tunnels that the user can place in a map of the game, in the risky mode (`sublayer/tunnels.ts`). */
export const TUNNEL_IN_KEY = "builtin:TunnelIn";
export const TUNNEL_IN_NAME = "Tunnel IN";
export const TUNNEL_OUT_KEY = "builtin:TunnelOut";
export const TUNNEL_OUT_NAME = "Tunnel OUT";

/** The cannon that takes the player back to the floor above (`sublayer/sublayerParts.ts`). */
export const RETURN_CANNON_KEY = "builtin:ReturnCannon";
export const RETURN_CANNON_NAME = "Return cannon";

/** The boxes that make a sublayer a floor of its level (`sublayer/floorBoxes.ts`). */
export const FLOOR_BOX_NAMES = ["floorArea", "mapBorder", "landing", "worldWall", "deathZone"] as const;
export type FloorBoxName = (typeof FLOOR_BOX_NAMES)[number];

export const FLOOR_BOX_KEYS: Readonly<Record<FloorBoxName, string>> = {
  floorArea: "builtin:FloorArea",
  mapBorder: "builtin:MapBorder",
  landing: "builtin:Landing",
  worldWall: "builtin:InvisibleWall",
  deathZone: "builtin:SublayerDeathZone",
};

export const FLOOR_BOX_LABELS: Readonly<Record<FloorBoxName, string>> = {
  floorArea: "Floor area",
  mapBorder: "Map border",
  landing: "Landing",
  worldWall: "Invisible wall",
  deathZone: "Death zone",
};

/** The blocks of a new sublayer that the catalogue also has. The user can then add one again after deleting it. */
export const SUBLAYER_BLOCK_KEYS: readonly string[] = [
  RETURN_CANNON_KEY,
  WORLD_RESET_KEY,
  FLOOR_BOX_KEYS.floorArea,
  FLOOR_BOX_KEYS.mapBorder,
  FLOOR_BOX_KEYS.landing,
  INTRO_CAMERA_KEY,
  RETURN_CAMERA_KEY,
];
