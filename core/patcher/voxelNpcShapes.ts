/**
 * Makes the body of a voxel character of DK Island available in all the maps.
 *
 * The game keeps the bodies of its voxel characters in one actor, which this file calls the holder. DK Island has a
 * holder of its own, with one body more: the one of DodgeBoy. ⚠️ The game crashes when a character needs a body that
 * the holder of the map does not have.
 *
 * The body is copied on the player's computer, from the player's game. The holder keeps all that it had.
 */

import { fieldOf, itemsOf, withFields } from "../formats/byml/bymlEdits.ts";
import { readByml } from "../formats/byml/bymlReader.ts";
import { type BymlHash, isBymlHash } from "../formats/byml/bymlTypes.ts";
import { type BymlWriteOptions, writeByml } from "../formats/byml/bymlWriter.ts";
import { referencedName } from "../formats/byml/gameReferences.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { ACTOR_PACK_ALIGNMENT } from "./actors/actorPack.ts";
import { actorPackGamePath } from "./actors/gameActor.ts";

const HOLDER = "VoxelNpcShapeHolder";
const ISLAND_HOLDER = "VoxelNpcShapeHolderForDKIsland";
/** The list of the bodies, in the settings of a holder. */
const BODIES = "VoxelPartsMap";

const PRELOAD_FOLDER = "SystemData/PreLoadList/";
const PRELOAD_LIST = /^SystemData\/PreLoadList\/(.+)\.byml\.zs$/;

export interface VoxelNpcShapeFiles {
  /** The path of the holder in the game. */
  readonly packPath: string;
  /** The new holder. It is not compressed. Null: the holder already has the body. */
  readonly pack: Uint8Array | null;
  /** The file that grows, in the holder. */
  readonly member: string;
  /** The file of the game that needs the same room in the memory. */
  readonly roomTemplate: { readonly pack: string; readonly member: string };
  /** What makes the game load the voxels of the body with a map. */
  readonly preloadLine: string;
}

interface Holder {
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly hashMultiplier: number;
  /** The file that has the bodies, and its content. */
  readonly data: Uint8Array;
  readonly root: BymlHash;
  readonly bodies: BymlHash;
  readonly writeOptions: BymlWriteOptions;
}

function bodiesMember(holder: string): string {
  return `Component/VoxelParts/${holder}.al__Actor__VoxelPartsParam.bgyml`;
}

function readHolder(source: GameFileSource, holder: string): Holder {
  const path = actorPackGamePath(holder);
  if (!source.has(path)) {
    const addOn = holder === ISLAND_HOLDER ? "; DK Island is in the game's add-on content" : "";
    throw new Error(`the game has no "${path}" (its voxel NPCs' shapes${addOn}).`);
  }
  const { files, hashMultiplier } = readSarc(source.readFile(path));
  const data = files.get(bodiesMember(holder));
  const document = data === undefined ? undefined : readByml(data);
  const root = document?.root ?? undefined;
  const bodies = fieldOf(root, BODIES);
  if (data === undefined || document === undefined || !isBymlHash(root) || !isBymlHash(bodies)) {
    throw new Error(`"${path}" has no list of shapes ("${bodiesMember(holder)}").`);
  }
  const { endianness, version } = document;
  return { files, hashMultiplier, data, root, bodies, writeOptions: { endianness, version } };
}

/** Adds the body `shape` of DK Island, such as "VoxelBodyDodgeBoy", to the usual holder. */
export function makeVoxelNpcShapeFiles(source: GameFileSource, shape: string): VoxelNpcShapeFiles {
  const body = readHolder(source, ISLAND_HOLDER).bodies.entries.get(shape);
  const geometryName = referencedName(fieldOf(body, "Geometry"));
  if (body === undefined || geometryName === null) {
    throw new Error(`DK Island's voxel NPCs have no shape "${shape}" ("${actorPackGamePath(ISLAND_HOLDER)}").`);
  }
  const preloadLine = `Voxel/Geometry/${geometryName}.alsarc`;
  if (!source.has(`${preloadLine}.zs`)) {
    throw new Error(`the game has no geometry "${preloadLine}" (the shape "${shape}").`);
  }
  const holder = readHolder(source, HOLDER);
  return {
    packPath: actorPackGamePath(HOLDER),
    pack: holder.bodies.entries.has(shape) ? null : holderWithBody(holder, withFields(holder.bodies, [[shape, body]])),
    member: bodiesMember(HOLDER),
    roomTemplate: { pack: actorPackGamePath(ISLAND_HOLDER), member: bodiesMember(ISLAND_HOLDER) },
    preloadLine,
  };
}

function holderWithBody({ files, hashMultiplier, data, root, writeOptions }: Holder, bodies: BymlHash): Uint8Array {
  // Checks first that the file of the game can be written back exactly.
  if (Buffer.compare(writeByml(root, writeOptions), data) !== 0) {
    throw new Error(`"${actorPackGamePath(HOLDER)}" cannot be rewritten without changes; it is not patched.`);
  }
  const changed = writeByml(withFields(root, [[BODIES, bodies]]), writeOptions);
  return writeSarc(new Map(files).set(bodiesMember(HOLDER), changed), hashMultiplier, ACTOR_PACK_ALIGNMENT);
}

/**
 * The names of the lists that need `preloadLine`, such as "ArenaLevelStage_4". A list says what the game loads with a
 * map. A map that has the usual holder must also load the voxels of all its bodies.
 */
export function preloadListsWithoutShape(source: GameFileSource, preloadLine: string): string[] {
  const paths = (source.listPaths?.() ?? []).filter((path) => path.startsWith(PRELOAD_FOLDER));
  if (paths.length === 0) {
    throw new Error(`the game's preload lists ("${PRELOAD_FOLDER}") cannot be listed.`);
  }
  const holderLine = actorPackGamePath(HOLDER).replace(/\.zs$/, "");
  return paths.flatMap((path) => {
    const name = PRELOAD_LIST.exec(path)?.[1];
    const lines = name === undefined ? [] : itemsOf(readByml(source.readFile(path)).root ?? undefined);
    return name !== undefined && lines.includes(holderLine) && !lines.includes(preloadLine) ? [name] : [];
  });
}
