/**
 * Builds the game files of a new voxel piece (the format was checked in the game with the Python prototype).
 *
 * A piece placed as terrain needs three files:
 *   - "ObjectData/Voxel/<name>.alsarc": a SARC archive with one .vgeob file per material;
 *   - "Voxel/Geometry/<name>.alsarc": a SARC archive with the piece's description (box, grid size, cell size,
 *     materials);
 *   - "Pack/Actor/PieceMod_<name>.pack": the actor of the piece. It is a copy of a game terrain piece's actor pack (the
 *     "base actor", for example RaceLevelParts05), with its own VoxelParts setting (our geometry and parts type), its
 *     own actor setting, and a visibility box ("clipping") taken from a game piece whose box is large enough.
 *
 * Nothing here comes from inside a game file except what is copied from the player's own game at patch time.
 */

import { shownNumbers } from "../formats/numbers.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { BymlTypeCode, isBymlHash, type BymlHash, type BymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";
import { encodeVgeob } from "../formats/vgeob.ts";
import { setAtPath } from "../bnzon/fieldPath.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { ShapedPiece } from "./shapes.ts";
import { gameOrigin, type Vector3, type VoxelGrid } from "./voxelGrid.ts";

/** The prefix of the actors of our pieces, so they can never have the name of a game actor. */
export const PIECE_ACTOR_PREFIX = "PieceMod_";
/** The hash multiplier and data alignment of the game's voxel archives. */
const VOXEL_ARCHIVE_MULTIPLIER = 0x65;
const VOXEL_ARCHIVE_ALIGNMENT = 0x80;
/** The data alignment of actor packs written by the prototype and accepted by the game. */
const ACTOR_PACK_ALIGNMENT = 8;
/** The version of the geometry description and of the BYML documents of the game. */
const GEOMETRY_DESCRIPTION_VERSION = 5;
const BYML_VERSION = 7;
/** The label of our actors, as the prototype wrote it (so the files stay byte-identical to its validated ones). */
const ACTOR_LABEL_PREFIX = "アトリエ[MOD] ";

/**
 * The in-game cell size of each piece type (Voxel/VoxelPartsType). The game rebuilds a piece on the grid of its type,
 * whatever the cell size of its geometry, so the geometry uses the same size. "SculptureSceneMapObj" pieces do not
 * appear on the in-game map (its `IsDisplayOnMap` is false); the "MapObjDefault…" ones and "MapObj50cm" (a
 * "MapObjDefault" on cells of 0.5 m) do.
 */
export const CELL_SIZE_BY_PARTS_TYPE: Readonly<Record<string, number>> = {
  SculptureSceneMapObj: 0.5,
  MapObj50cm: 0.5,
  MapObjDefault80cm: 0.8,
  MapObjDefault: 1.0,
  MapObjDefault120cm: 1.2,
  MapObjDefault150cm: 1.5,
};

export interface PieceGameFiles {
  /** New game files by game path (with ".zs"), not compressed yet. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly actorName: string;
  /** For the resource size table: each new file and the game file of the same kind whose margin it copies. */
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /** For the resource size table: each new member of the actor pack and the game member of the same kind. */
  readonly packMemberTemplates: ReadonlyMap<string, { readonly pack: string; readonly member: string }>;
  /** Game paths (without ".zs") that the map's preload lists must hold. */
  readonly preloadPaths: readonly string[];
}

function float32(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float32, bytes };
}

function int32(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.int32, bytes };
}

function boolean(value: boolean): BymlScalar {
  const bytes = new Uint8Array(4);
  bytes[0] = value ? 1 : 0;
  return { kind: "scalar", typeCode: BymlTypeCode.boolean, bytes };
}

function hash(entries: [string, BymlValue][]): BymlHash {
  return { kind: "hash", entries: new Map(entries) };
}

function vectorHash(vector: Vector3, make: (value: number) => BymlScalar): BymlHash {
  return hash([
    ["X", make(vector[0])],
    ["Y", make(vector[1])],
    ["Z", make(vector[2])],
  ]);
}

/**
 * What a geometry's material names are: "MaterialType", a slot of the scene's palette ("Rock_Type_00"), as the terrain
 * pieces; or "Material", a material of the game by its own name ("VoxelNPC000"), as most bodies of the voxel NPCs.
 */
export type VoxelMaterialKind = "MaterialType" | "Material";

/** The piece's description, as the game's own descriptions are written. */
export function makeGeometryDescription(name: string, piece: ShapedPiece, materialKind: VoxelMaterialKind = "MaterialType"): BymlHash {
  const materials = [...piece.cellsByMaterial.keys()].sort();
  const box: [string, BymlValue][] = [
    ["AABBMax", vectorHash(piece.grid.aabbMax, float32)],
    ["AABBMin", vectorHash(piece.grid.aabbMin, float32)],
  ];
  const gridSize = vectorHash(piece.grid.size, int32);
  return hash([
    ...box,
    ["ArchiveName", name],
    ["CellSize", float32(piece.grid.cellSize)],
    ["ConnectJoint", boolean(false)],
    ["EnableHermite", boolean(false)],
    ["FileList", { kind: "array", items: materials.map((material) => `Work/ActorData/Model/Voxel/${name}/${material}.vgeob`) }],
    ["GridNum", gridSize],
    [
      "MaterialList",
      {
        kind: "array",
        items: materials.map((material) => hash([...box, ["GridNum", gridSize], ["Name", material], ["Type", materialKind]])),
      },
    ],
    ["MaterialPriorityTable", ""],
    ["Version", int32(GEOMETRY_DESCRIPTION_VERSION)],
    ["VolumeType", "Sdf"],
  ]);
}

/**
 * The game piece whose visibility box ("clipping") our piece borrows: the smallest one that holds it.
 * - ForestLevelParts088: never hidden from afar ("NonClip"), box X -80..80, Y 0..40, Z -110..90;
 * - CoreLevelParts00: a small box (pieces up to 40 from the centre, Y -10..110);
 * - ForestLevelParts146: a large box, 0..500 on each axis.
 * These rules come from the prototype. A piece that no box holds is refused: it could disappear while in view (a big
 * piece must be built in the positive part of its own frame, 0..500, to use the large box).
 */
export function chooseClippingSource(minimum: Vector3, maximum: Vector3): string {
  const fitsForest088 =
    minimum[1] >= 0 &&
    maximum[1] <= 40 &&
    minimum[0] >= -80 &&
    maximum[0] <= 80 &&
    minimum[2] >= -90 &&
    maximum[2] <= 90;
  if (fitsForest088) {
    return "ForestLevelParts088";
  }
  const isSmall =
    maximum[1] <= 110 && minimum[1] >= -10 && Math.max(...[...minimum, ...maximum].map(Math.abs)) <= 40;
  if (isSmall) {
    return "CoreLevelParts00";
  }
  const fitsForest146 = [...minimum, ...maximum].every((value) => value >= 0 && value <= LARGE_CLIPPING_SIZE);
  if (!fitsForest146) {
    throw new Error(
      `the piece's box (${shownNumbers(minimum)} to ${shownNumbers(maximum)}) fits in no visibility box of the game. A big ` +
        `piece must be built between 0 and ${LARGE_CLIPPING_SIZE} on each axis of its own frame.`,
    );
  }
  return "ForestLevelParts146";
}

/**
 * A piece built by the patcher, moved into the positive part of its own frame when no visibility box holds it where it
 * is (an imported model is built around its own centre: the user's "rockmanifold", -83..83). Its cells are moved by
 * `shift` (whole cells, so they stay on the grid) and its position by the same amount through its rotation and scale
 * (`toWorld`: the piece's frame to the map), so it stays exactly where it was. A piece that a box already holds, or that
 * no shift can fit, is given back as it is (`chooseClippingSource` then says why).
 */
export function inPositiveFrame(
  piece: ShapedPiece,
  position: Vector3,
  toWorld: (point: Vector3) => Vector3,
): { piece: ShapedPiece; position: Vector3; shift: Vector3 } {
  const { aabbMin, aabbMax, cellSize } = piece.grid;
  try {
    chooseClippingSource(aabbMin, aabbMax);
    return { piece, position, shift: [0, 0, 0] };
  } catch {
    // Moved below.
  }
  const shift = aabbMin.map((low) => (low < 0 ? Math.ceil(-low / cellSize - 1e-9) * cellSize : 0)) as unknown as Vector3;
  const moved = (vector: Vector3): Vector3 => [vector[0] + shift[0], vector[1] + shift[1], vector[2] + shift[2]];
  const origin = toWorld([0, 0, 0]);
  const shiftInWorld = toWorld(shift).map((value, axis) => value - origin[axis as 0 | 1 | 2]);
  return {
    piece: { ...piece, grid: { ...piece.grid, aabbMin: moved(aabbMin), aabbMax: moved(aabbMax), origin: moved(piece.grid.origin) } },
    position: [position[0] - shiftInWorld[0]!, position[1] - shiftInWorld[1]!, position[2] - shiftInWorld[2]!],
    shift,
  };
}

/** The size of the large visibility box (ForestLevelParts146), from 0 on each axis. */
const LARGE_CLIPPING_SIZE = 500;

function readBymlHash(data: Uint8Array | undefined, where: string): { root: BymlHash; version: number } {
  if (data === undefined) {
    throw new Error(`${where} is missing.`);
  }
  const document = readByml(data);
  if (document.root === null || !isBymlHash(document.root)) {
    throw new Error(`${where} is not an object.`);
  }
  return { root: document.root, version: document.version };
}

/** The two voxel archives of a piece (not compressed) and the box of its geometry. */
export interface PieceVoxelArchives {
  readonly geometryArchive: Uint8Array;
  readonly voxelDataArchive: Uint8Array;
  readonly aabbMin: Vector3;
  readonly aabbMax: Vector3;
}

/** How far from its own place (in cells) the game may put a piece's samples: float rounding only. */
const PLACE_TOLERANCE = 0.01;

/** Stops for a grid that the game would put elsewhere than where it was built (core/voxel/voxelGrid.ts). */
function checkGridPlace(name: string, { aabbMin, aabbMax, size, cellSize, origin }: VoxelGrid): void {
  const inGame = gameOrigin(aabbMin, aabbMax, size, cellSize);
  if (inGame.some((value, axis) => Math.abs(value - origin[axis as 0 | 1 | 2]) > PLACE_TOLERANCE * cellSize)) {
    throw new Error(`the piece "${name}" (${size.join("×")} samples) would not be in game where it was built: its box and its grid do not have the same centre.`);
  }
}

/** The voxel archives of a piece made of shapes. */
export function buildShapedPieceArchives(name: string, piece: ShapedPiece, materialKind: VoxelMaterialKind = "MaterialType"): PieceVoxelArchives {
  checkGridPlace(name, piece.grid);
  const description = writeByml(makeGeometryDescription(name, piece, materialKind), { version: BYML_VERSION });
  const geometryArchive = writeSarc(
    new Map([[`${name}.al__gen__VoxelGeometry.bgyml`, description]]),
    VOXEL_ARCHIVE_MULTIPLIER,
    VOXEL_ARCHIVE_ALIGNMENT,
  );
  const voxelData = new Map<string, Uint8Array>();
  for (const [material, cells] of piece.cellsByMaterial) {
    voxelData.set(`${material}.vgeob`, encodeVgeob(cells));
  }
  const voxelDataArchive = writeSarc(voxelData, VOXEL_ARCHIVE_MULTIPLIER, VOXEL_ARCHIVE_ALIGNMENT);
  return { geometryArchive, voxelDataArchive, aabbMin: piece.grid.aabbMin, aabbMax: piece.grid.aabbMax };
}

/**
 * All the game files of a new piece: its voxel archives (as given) and its actor pack. With `derivedFrom` (a piece
 * derived from that game piece, which is also `baseActor`), the piece keeps the game piece's own visibility box, and
 * the game piece's files are the models of its room in the size table. With `removeActorDecor`, the actor's decor (its
 * "ModelClusterUser": tufts of grass… the game puts on the piece) is given an empty list in
 * a component of its own (37 actors of the game have a ModelClusterUser naming no decor).
 */
export function buildPieceGameFiles(
  source: GameFileSource,
  name: string,
  archives: PieceVoxelArchives,
  partsType: string,
  baseActor: string,
  derivedFrom: string | null = null,
  removeActorDecor = false,
): PieceGameFiles {
  const actorName = `${PIECE_ACTOR_PREFIX}${name}`;
  const geometryPath = `Voxel/Geometry/${name}.alsarc.zs`;
  const voxelDataPath = `ObjectData/Voxel/${name}.alsarc.zs`;
  const packPath = `Pack/Actor/${actorName}.pack.zs`;
  const basePackPath = `Pack/Actor/${baseActor}.pack.zs`;
  const { geometryArchive, voxelDataArchive } = archives;

  const basePack = readSarc(source.readFile(basePackPath));
  const packFiles = new Map(basePack.files);
  const clippingSource = derivedFrom ?? chooseClippingSource(archives.aabbMin, archives.aabbMax);
  const clippingMember = `Component/Clipping/${clippingSource}.al__Actor__ClippingParam.bgyml`;
  const clipping =
    derivedFrom === null
      ? readSarc(source.readFile(`Pack/Actor/${clippingSource}.pack.zs`)).files.get(clippingMember)
      : packFiles.get(clippingMember);
  // A game piece without a box of its own name (LevelCommonParts09, RaceLevelParts13: the shared "VoxelActor") keeps the
  // one its actor names: the new actor is its child, so nothing is written.
  if (clipping === undefined && derivedFrom === null) {
    throw new Error(`The game pack of ${clippingSource} has no "${clippingMember}".`);
  }
  if (clipping !== undefined) {
    packFiles.set(clippingMember, clipping);
  }

  const baseVoxelPartsMember = `Component/VoxelParts/${baseActor}.al__Actor__VoxelPartsParam.bgyml`;
  const baseVoxelParts = readBymlHash(basePack.files.get(baseVoxelPartsMember), `"${baseVoxelPartsMember}"`);
  let voxelParts: BymlValue = setAtPath(
    baseVoxelParts.root,
    ["VoxelPartsMap", "Default", "Geometry"],
    `Work/Voxel/Geometry/${name}.al__gen__VoxelGeometry.gyml`,
  );
  voxelParts = setAtPath(
    voxelParts,
    ["VoxelPartsMap", "Default", "Type"],
    `Work/Voxel/VoxelPartsType/${partsType}.al__Actor__VoxelPartsTypeParam.gyml`,
  );
  if (!isBymlHash(voxelParts)) {
    throw new Error("internal error: the VoxelParts setting is not an object.");
  }
  const voxelPartsMember = `Component/VoxelParts/${actorName}.al__Actor__VoxelPartsParam.bgyml`;
  packFiles.set(voxelPartsMember, writeByml(voxelParts, { version: baseVoxelParts.version }));

  // The actor's decor taken away: the base's ModelClusterUser with an empty list, under the piece's own name.
  const baseDecorMember = `Component/ModelClusterUser/${baseActor}.al__Actor__ModelClusterUser.bgyml`;
  const baseDecor = removeActorDecor ? basePack.files.get(baseDecorMember) : undefined;
  const decorMember = `Component/ModelClusterUser/${actorName}.al__Actor__ModelClusterUser.bgyml`;
  if (baseDecor !== undefined) {
    const decor = readBymlHash(baseDecor, `"${baseDecorMember}"`);
    const emptied = setAtPath(decor.root, ["ModelClusterModelSettingsList"], { kind: "array", items: [] });
    if (!isBymlHash(emptied)) {
      throw new Error(`internal error: "${baseDecorMember}" is not an object.`);
    }
    packFiles.set(decorMember, writeByml(emptied, { version: decor.version }));
  }

  const actorMember = `Actor/${actorName}.al__Actor__ActorParam.bgyml`;
  const actorSetting = hash([
    ["$parent", `Work/Actor/${baseActor}.al__Actor__ActorParam.gyml`],
    [
      "Components",
      hash([
        ["VoxelParts", `Work/Component/VoxelParts/${actorName}.al__Actor__VoxelPartsParam.gyml`],
        ...(clipping === undefined ? [] : [["Clipping", `Work/Component/Clipping/${clippingSource}.al__Actor__ClippingParam.gyml`] as [string, BymlValue]]),
        ...(baseDecor === undefined ? [] : [["ModelClusterUser", `Work/Component/ModelClusterUser/${actorName}.al__Actor__ModelClusterUser.gyml`] as [string, BymlValue]]),
      ]),
    ],
    ["Label", `${ACTOR_LABEL_PREFIX}${name}`],
  ]);
  packFiles.set(actorMember, writeByml(actorSetting, { version: baseVoxelParts.version }));

  return {
    files: new Map([
      [geometryPath, geometryArchive],
      [voxelDataPath, voxelDataArchive],
      [packPath, writeSarc(packFiles, basePack.hashMultiplier, ACTOR_PACK_ALIGNMENT)],
    ]),
    actorName,
    sizeTemplates: new Map([
      [geometryPath, `Voxel/Geometry/${derivedFrom ?? "CoreLevelParts00"}.alsarc.zs`],
      [voxelDataPath, `ObjectData/Voxel/${derivedFrom ?? "CoreLevelParts00"}.alsarc.zs`],
      [packPath, basePackPath],
    ]),
    packMemberTemplates: new Map([
      [
        actorMember,
        { pack: "Pack/Actor/DoorBonusStageIsland.pack.zs", member: "Actor/DoorBonusStageIsland.al__Actor__ActorParam.bgyml" },
      ],
      [voxelPartsMember, { pack: basePackPath, member: baseVoxelPartsMember }],
      ...(baseDecor === undefined ? [] : ([[decorMember, { pack: basePackPath, member: baseDecorMember }]] as const)),
    ]),
    preloadPaths: [`Pack/Actor/${actorName}.pack`, `Voxel/Geometry/${name}.alsarc`],
  };
}
