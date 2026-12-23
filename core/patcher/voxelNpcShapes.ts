/**
 * A voxel NPC's body shape added to the game's usual holder of shapes ("addVoxelNpcShape", for DodgeBoy).
 *
 * The game keeps the bodies of its voxel NPCs in one actor, a holder: "VoxelNpcShapeHolder" in every map, and
 * "VoxelNpcShapeHolderForDKIsland" on DK Island (chosen by its code). The two hold the same 48 shapes; only the
 * island's has "VoxelBodyDodgeBoy". A voxel NPC whose shape is missing from the holder crashes the game (proven by
 * reading its code and four crash reports).
 *
 * The shape's entry is copied, on the player's PC, from the island's holder of the player's own game. Nothing the
 * usual holder has is changed or taken away.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { isBymlHash, type BymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";

const HOLDER = "VoxelNpcShapeHolder";
const ISLAND_HOLDER = "VoxelNpcShapeHolderForDKIsland";
const PRELOAD_FOLDER = "SystemData/PreLoadList/";
const PRELOAD_LIST = /^SystemData\/PreLoadList\/(.+)\.byml\.zs$/;
/** "Work/Voxel/Geometry/<name>.al__gen__VoxelGeometry.gyml": the geometry of a shape. */
const GEOMETRY_REFERENCE = /^Work\/Voxel\/Geometry\/([^/]+)\.al__gen__VoxelGeometry\.gyml$/;
/** The data alignment of the game's actor packs. */
const ACTOR_PACK_ALIGNMENT = 8;

const packPathOf = (holder: string): string => `Pack/Actor/${holder}.pack.zs`;
const partsMemberOf = (holder: string): string => `Component/VoxelParts/${holder}.al__Actor__VoxelPartsParam.bgyml`;

export interface VoxelNpcShapeFiles {
  /** The usual holder's pack (its game path), and its new content (not compressed); null when it already has the shape. */
  readonly packPath: string;
  readonly pack: Uint8Array | null;
  /** The member of the pack that grows, and the island's, whose room in the size table fits one shape more. */
  readonly member: string;
  readonly roomTemplate: { readonly pack: string; readonly member: string };
  /** The shape's geometry, as the preload lists name it. */
  readonly preloadLine: string;
}

interface Holder {
  readonly root: BymlHash;
  readonly shapes: BymlHash;
  readonly pack: ReturnType<typeof readSarc>;
  readonly data: Uint8Array;
  readonly options: { readonly endianness: "little" | "big"; readonly version: number };
}

function readHolder(source: GameFileSource, holder: string): Holder {
  const path = packPathOf(holder);
  if (!source.has(path)) {
    const addOn = holder === ISLAND_HOLDER ? "; DK Island is in the game's add-on content" : "";
    throw new Error(`the game has no "${path}" (its voxel NPCs' shapes${addOn}).`);
  }
  const pack = readSarc(source.readFile(path));
  const data = pack.files.get(partsMemberOf(holder));
  const document = data === undefined ? undefined : readByml(data);
  const root = document?.root ?? undefined;
  const shapes = isBymlHash(root) ? root.entries.get("VoxelPartsMap") : undefined;
  if (data === undefined || document === undefined || !isBymlHash(root) || !isBymlHash(shapes)) {
    throw new Error(`"${path}" has no list of shapes ("${partsMemberOf(holder)}").`);
  }
  return { root, shapes, pack, data, options: { endianness: document.endianness, version: document.version } };
}

/** The usual holder with the shape `shape` of DK Island's holder ("VoxelBodyDodgeBoy") added at its place. */
export function makeVoxelNpcShapeFiles(source: GameFileSource, shape: string): VoxelNpcShapeFiles {
  const island = readHolder(source, ISLAND_HOLDER);
  const entry = island.shapes.entries.get(shape);
  const geometry = isBymlHash(entry) ? entry.entries.get("Geometry") : undefined;
  const geometryName = typeof geometry === "string" ? GEOMETRY_REFERENCE.exec(geometry)?.[1] : undefined;
  if (entry === undefined || geometryName === undefined) {
    throw new Error(`DK Island's voxel NPCs have no shape "${shape}" ("${packPathOf(ISLAND_HOLDER)}").`);
  }
  const preloadLine = `Voxel/Geometry/${geometryName}.alsarc`;
  if (!source.has(`${preloadLine}.zs`)) {
    throw new Error(`the game has no geometry "${preloadLine}" (the shape "${shape}").`);
  }
  const holder = readHolder(source, HOLDER);
  const result = {
    packPath: packPathOf(HOLDER),
    member: partsMemberOf(HOLDER),
    roomTemplate: { pack: packPathOf(ISLAND_HOLDER), member: partsMemberOf(ISLAND_HOLDER) },
    preloadLine,
  };
  if (holder.shapes.entries.has(shape)) {
    return { ...result, pack: null };
  }
  if (Buffer.compare(writeByml(holder.root, holder.options), holder.data) !== 0) {
    throw new Error(`"${packPathOf(HOLDER)}" cannot be rewritten without changes; it is not patched.`);
  }
  const shapes: BymlHash = { kind: "hash", entries: new Map<string, BymlValue>([...holder.shapes.entries, [shape, entry]]) };
  const root: BymlHash = { kind: "hash", entries: new Map(holder.root.entries).set("VoxelPartsMap", shapes) };
  const files = new Map(holder.pack.files).set(partsMemberOf(HOLDER), writeByml(root, holder.options));
  return { ...result, pack: writeSarc(files, holder.pack.hashMultiplier, ACTOR_PACK_ALIGNMENT) };
}

/**
 * The preload lists of the game ("ArenaLevelStage_4") that load the usual holder and not `preloadLine`: every map
 * loads the geometries of all the shapes its holder has, so these lists need the line too.
 */
export function preloadListsWithoutShape(source: GameFileSource, preloadLine: string): string[] {
  const paths = (source.listPaths?.() ?? []).filter((path) => path.startsWith(PRELOAD_FOLDER));
  if (paths.length === 0) {
    throw new Error(`the game's preload lists ("${PRELOAD_FOLDER}") cannot be listed.`);
  }
  const holderLine = packPathOf(HOLDER).replace(/\.zs$/, "");
  return paths.flatMap((path) => {
    const name = PRELOAD_LIST.exec(path)?.[1];
    const root = name === undefined ? null : readByml(source.readFile(path)).root;
    const lines = root !== null && root.kind === "array" ? root.items : [];
    return name !== undefined && lines.includes(holderLine) && !lines.includes(preloadLine) ? [name] : [];
  });
}
