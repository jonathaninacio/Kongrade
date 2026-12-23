/**
 * The game's characters of the catalogue's "NPCs" category:
 * one placement of the game for each, chosen by us, copied without the game's links, so that a copy changes
 * nothing in the game. Only where they are in the game is written here: each one is read from the user's own game.
 *
 * All were put in a sublayer with our own balloon and loaded (seen in game).
 * Left out: the plain Void, the Grumpy that is down, and Banaroot, the character of the game's ending, not to be
 * put just anywhere (View still captures him).
 *
 * Plain data, for the window too.
 */

import type { AssetPicture, CatalogueAsset } from "./assetCatalogue.ts";
import { elementKind } from "./elementKind.ts";
import type { SceneObject } from "./sceneData.ts";

export interface GameNpcPlacement {
  /** The game's actor. */
  readonly unit: string;
  /** The name on its card. */
  readonly name: string;
  readonly map: string;
  readonly scenario: number;
  readonly id: string;
  /** The map whose preload list has its files, when its own has none (a part of a bigger map). */
  readonly preloadMap?: string;
}

/** Kongs, then animals, then voxel people. */
export const GAME_NPCS: readonly GameNpcPlacement[] = [
  // Kongs.
  { unit: "Npc2KongTalkerCrankyKong", name: "Cranky Kong", map: "IslandLevelStage", scenario: 3, id: "c7bba146-6bb5-4860-a307-2f4a815625a1" },
  { unit: "Npc2KongTalkerDiddyKong", name: "Diddy Kong", map: "IslandLevelStage", scenario: 1, id: "0b63cec5-7d5f-4034-8a02-4b1d01b24952" },
  { unit: "Npc2KongTalkerDixieKong", name: "Dixie Kong", map: "IslandLevelStage", scenario: 1, id: "7b70fb09-082f-4103-a470-2ead8206ce8b" },
  { unit: "Npc2KongTalkerBossKong", name: "Grumpy Kong", map: "RushVersusStage", scenario: 1, id: "b6642439-9ab9-4c54-8d9b-a55da65b5e85" },
  { unit: "Npc2KongTalkerBossKongSwing", name: "Grumpy Kong, swinging", map: "FortLevelStage", scenario: 1, id: "28b17494-56db-4a1f-85cb-9ae3eac4fa7d" },
  { unit: "Npc2KongTalkerPoppyKong", name: "Poppy Kong", map: "RushVersusStage", scenario: 1, id: "ff0f2da5-05de-419a-b5c8-9bb211e59397" },
  { unit: "Npc2KongTalkerVoidSad", name: "Void Kong, sad", map: "IslandLevelStage", scenario: 1, id: "7220ef22-2502-4635-ad66-33c37c2d2c70" },
  // Animals and others.
  { unit: "Npc2AnimalTalkerElephant", name: "Elephant", map: "MeltLevelStage", scenario: 1, id: "1468df88-c812-4198-a7ab-f79b722dacdc" },
  { unit: "Npc2FastTraveler", name: "Fast traveler", map: "CoreTrialStage", scenario: 1, id: "f40512cf-bcfb-4f6f-9ba5-970da3581ed0" },
  { unit: "Npc2GreatHarmoneel", name: "Great Harmoneel", map: "CoreLevelStage", scenario: 2, id: "c72b101f-cb9a-4d9d-a3c3-7f481efa049d" },
  { unit: "Npc2AnimalTalkerMonkeyFisher", name: "Monkey, fisher", map: "LakeLevelStage", scenario: 1, id: "1951bf2e-980c-4b16-901d-7b61768e4650" },
  { unit: "Npc2AnimalTalkerMonkeyMiner", name: "Monkey, miner", map: "GroundLevelStage", scenario: 1, id: "761cdda3-4ec3-4e2f-ae97-dc54cd455f70" },
  { unit: "Npc2AnimalTalkerMonkeyMinerOther", name: "Monkey, other miner", map: "GroundLevelStage", scenario: 1, id: "887cb9b9-4d59-48c7-903f-36296268e49e" },
  { unit: "Npc2AnimalTalkerOstrich", name: "Ostrich", map: "BranchLevelStage", scenario: 3, id: "737b0236-d8d6-4260-8574-f6c7fa3e67a7" },
  { unit: "Npc2TalkerRambi", name: "Rambi", map: "RaceLevelStage", scenario: 1, id: "75183dc7-fa68-426a-8df8-b58c42cf1192" },
  { unit: "Npc2AnimalTalkerSnake", name: "Snake", map: "DesertLevelF2Step00", scenario: 1, id: "f04bbaea-8540-4f0f-8a10-07adecbfeb3f", preloadMap: "DesertLevelStage" },
  { unit: "Npc2TalkerSquawks", name: "Squawks", map: "IceLevelStage", scenario: 3, id: "438f51ce-79d4-46e7-b7aa-929edf6b860d" },
  { unit: "Npc2TalkerSquawksIsland", name: "Squawks, DK Island", map: "IslandLevelStage", scenario: 5, id: "4a2625bf-b6ce-4094-927a-413d657fda79" },
  { unit: "Npc2AnimalTalkerZebra", name: "Zebra", map: "BranchLevelStage", scenario: 3, id: "627e566a-7180-4d6c-bc8d-7b6653f475b5" },
  // Voxel people.
  { unit: "Npc2DodgeBoy", name: "DodgeBoy", map: "IslandLevelPrefab_Sub03", scenario: 1, id: "ad899322-547d-480d-ba03-5a1597510e03", preloadMap: "IslandLevelStage" },
  { unit: "Npc2VoxelAmiibo", name: "Voxel amiibo", map: "SoundLevelStage", scenario: 3, id: "620eb119-916b-4eb6-a91a-74d1e0d17e8c" },
  { unit: "Npc2VoxelTalkerArrowDown", name: "Voxel arrow, down", map: "DesertLevelStage", scenario: 2, id: "185fc1d5-a3f1-41c4-a7e6-570d59d5ea5d" },
  { unit: "Npc2VoxelTalkerArrowLeft", name: "Voxel arrow, left", map: "ForestLevelStage", scenario: 1, id: "62fd0c63-dc2c-4974-988f-2cce296109f3" },
  { unit: "Npc2VoxelTalkerArrowRight", name: "Voxel arrow, right", map: "ArenaLevelStage", scenario: 1, id: "4655f713-a9f5-453f-99a6-cf0545757e39" },
  { unit: "Npc2VoxelTalkerArrowUp", name: "Voxel arrow, up", map: "CityLevelStage", scenario: 1, id: "c0286e20-a7c2-40b5-bd86-461661bce3fe" },
  { unit: "Npc2VoxelTalkerDefault", name: "Voxel default", map: "ArenaLevelStage", scenario: 1, id: "53f98f24-2784-4358-b05b-2c63b76f240e" },
  { unit: "Npc2VoxelTalkerElephant", name: "Voxel elephant", map: "MeltLevelStage", scenario: 4, id: "8a793e1b-77b8-4e14-9814-eb34f39cec0d" },
  { unit: "Npc2VoxelTalkerFlat", name: "Voxel flat", map: "CoreLevelStage", scenario: 1, id: "9acb717f-b614-45b4-abf3-228f6ba67aab" },
  { unit: "Npc2VoxelTalkerFocus", name: "Voxel focus", map: "ArenaLevelStage", scenario: 1, id: "77322e86-de54-4d96-aed2-043a32d07d55" },
  { unit: "Npc2VoxelGatekeeper", name: "Voxel gatekeeper", map: "SoundLevelStage", scenario: 2, id: "ecd1614a-1b9a-4f13-a201-be149f56b0d7" },
  { unit: "Npc2VoxelGatekeeperR", name: "Voxel gatekeeper R", map: "SoundLevelStage", scenario: 1, id: "5eb2750b-667f-45e9-9aeb-890cb0b928ce" },
  { unit: "Npc2VoxelTalkerGiraffe", name: "Voxel giraffe", map: "FortLevelStage", scenario: 4, id: "8f82a009-686e-434b-b364-81228bc4230d" },
  { unit: "Npc2VoxelTalkerHappy", name: "Voxel happy", map: "HillLevelStage", scenario: 1, id: "07968776-5a6a-42ae-a12f-114ca38ca2c7" },
  { unit: "Npc2VoxelTalkerHorizontal", name: "Voxel horizontal", map: "BranchLevelStage", scenario: 1, id: "f1b1bc59-8e04-4509-9f31-4db298b793a2" },
  { unit: "Npc2VoxelTalkerLion", name: "Voxel lion", map: "MeltLevelStage", scenario: 1, id: "b8d255bc-790b-46a6-957d-054f7410495e" },
  { unit: "Npc2VoxelTalkerLookFarAway", name: "Voxel looking far away", map: "IceLevelStage", scenario: 1, id: "01aa6f94-8a4d-4b90-82b5-2c5930b4deed" },
  { unit: "Npc2VoxelTalkerMonkeyFisher", name: "Voxel monkey, fisher", map: "FortLevelStage", scenario: 4, id: "1902a0f6-a271-49ed-9495-17656bae20b8" },
  { unit: "Npc2VoxelTalkerOstrich", name: "Voxel ostrich", map: "ForestLevelStage", scenario: 1, id: "0dc58dc3-fe1c-43ae-87ae-f4f1542e0be7" },
  { unit: "Npc2VoxelTalkerRandom", name: "Voxel random", map: "CityLevelStage", scenario: 1, id: "f7643f72-7d1f-49aa-9b61-1b80ce3f6302" },
  { unit: "Npc2VoxelRhythmSyncMorphing", name: "Voxel rhythm", map: "SoundLevelStage", scenario: 4, id: "d3a3db95-a3f6-4237-ba7d-fad2868f5c76" },
  { unit: "Npc2VoxelTalkerSad", name: "Voxel sad", map: "CityLevelStage", scenario: 1, id: "db283c3b-7ca8-41ed-b15a-7425eea70068" },
  { unit: "Npc2VoxelTalkerSoundBAlto", name: "Voxel singer, alto", map: "SoundLevelStage", scenario: 4, id: "b649204e-a60a-43c1-ae4c-fc72c4841d5f" },
  { unit: "Npc2VoxelTalkerSoundBBass", name: "Voxel singer, bass", map: "SoundLevelStage", scenario: 4, id: "1300dbf5-0c1a-4aac-9a65-d3c97f189e86" },
  { unit: "Npc2VoxelTalkerSoundBTenor", name: "Voxel singer, tenor", map: "SoundLevelStage", scenario: 4, id: "39c0a245-356a-47af-bcd8-ac123930e5cb" },
  { unit: "Npc2VoxelTalkerSlim", name: "Voxel slim", map: "CityLevelStage", scenario: 1, id: "a6628ed2-f873-4717-ac38-d42cab04dce7" },
  { unit: "Npc2VoxelTalkerSnake", name: "Voxel snake", map: "DesertLevelStage", scenario: 2, id: "9adcb507-8e30-4a8b-82e6-700a5aa58974" },
  { unit: "Npc2VoxelTalkerSoundA", name: "Voxel sound A", map: "SoundLevelStage", scenario: 1, id: "fb67fdf9-78e5-45ac-8fbb-a3ef3ef81d0a" },
  { unit: "Npc2VoxelTalkerSoundB", name: "Voxel sound B", map: "SoundLevelStage", scenario: 4, id: "4a49a15c-1735-4c00-9adf-56d147f8e862" },
  { unit: "Npc2VoxelTalkerSquare", name: "Voxel square", map: "CoreTrialStage", scenario: 1, id: "f9bdf60c-6098-4626-88d3-81807653a48a" },
  { unit: "Npc2VoxelTalkerZebra", name: "Voxel zebra", map: "FortLevelStage", scenario: 4, id: "b29126f4-7eaf-423a-afad-f12bce44ea57" },
];

/** The key of a game NPC's asset, the same for every mod. */
export function gameNpcKey(unit: string): string {
  return `npc:${unit}`;
}

/** A voxel NPC's body: the game draws it from a shape, its model has nothing to show (editor/viewer/voxelNpcModel.ts). */
export interface NpcBody {
  readonly geometry: string;
  /** The game's material its body takes in its own map, or null: not found. */
  readonly material: string | null;
}

/** A game NPC read from the user's game: what its copies need, and its body when it is a voxel NPC. */
export interface GameNpc {
  readonly asset: CatalogueAsset;
  readonly body: NpcBody | null;
}

/** The pictures of the category's cards, by asset key, drawn once on the user's PC and kept there. */
export type NpcPictures = Readonly<Record<string, AssetPicture>>;

/** Raised when what is kept on the user's PC (the NPCs read, their pictures) must be made again. */
export const GAME_NPCS_VERSION = 3;

/** The character of the game's ending: the only one View still captures (for the brave). */
const CAPTURED_NPC = "Npc2Banaroot";

/**
 * Whether View does not capture an element because it is one of the game's characters (a copy taken from a map, with the game's links, may harm the original; the "NPCs" category has the ones to place).
 */
export function isUncapturedNpc(object: Pick<SceneObject, "list" | "className" | "unitName" | "pieceGeometry" | "fields">): boolean {
  return elementKind(object) === "NPC" && object.unitName !== CAPTURED_NPC;
}
