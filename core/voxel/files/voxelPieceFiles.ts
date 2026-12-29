/**
 * The game files of a new voxel piece: its two voxel archives (core/voxel/files/pieceArchives.ts) and its actor.
 *
 * An actor is what the game places in a map. The actor of a new piece is a copy of the actor of a piece of the game,
 * read from the player's own game. Only a few of its settings change: which voxels it has, its box, and its decor.
 */

import { asHash } from "../../bnzon/apply/bymlFields.ts";
import { setAtPath } from "../../bnzon/fieldPath.ts";
import { hashValue } from "../../formats/byml/bymlNumbers.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { writeByml } from "../../formats/byml/bymlWriter.ts";
import { readSarc, writeSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { chooseClippingSource } from "./clippingBox.ts";
import type { PieceVoxelArchives } from "./pieceArchives.ts";

/** The start of the names of these actors. No actor of the game has it. */
const ACTOR_PREFIX = "PieceMod_";
/**
 * The start of the labels of these actors. A label is a note that nobody sees in the game. It means "workshop, mod".
 */
const LABEL_PREFIX = "アトリエ[MOD] ";
/** How the files of an actor's archive are placed in it. The game accepts it. */
const ACTOR_ARCHIVE_ALIGNMENT = 8;
/** The piece whose files give their room in memory to the files of a new piece. */
const ROOM_MODEL = "CoreLevelParts00";
/** The actor that is only made of a parent and some components, as the actors made here. */
const CHILD_ACTOR = "DoorBonusStageIsland";

export interface NewPiece {
  readonly name: string;
  readonly archives: PieceVoxelArchives;
  /** Its type in the game (core/voxel/files/partsTypes.ts). */
  readonly partsType: string;
  /** The piece of the game whose actor it copies. */
  readonly baseActor: string;
  /** Whether its voxels come from `baseActor` too. It then keeps the box of that piece. */
  readonly isDerived: boolean;
  /** Whether it loses the decor that the game puts on `baseActor`, such as tufts of grass. */
  readonly removeActorDecor: boolean;
}

export interface PieceGameFiles {
  /** The new files of the game, by path. They are not compressed yet. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly actorName: string;
  /** The game gives each file some room in memory. Each new file takes the same room as a file of the game. */
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /** The same for the new files inside the actor's archive. */
  readonly packMemberTemplates: ReadonlyMap<string, PackMember>;
  /** The files that the map must load. */
  readonly preloadPaths: readonly string[];
}

/** A file inside an actor's archive. */
interface PackMember {
  readonly pack: string;
  readonly member: string;
}

/** A setting of the new actor. */
interface ActorComponent {
  readonly kind: "VoxelParts" | "Clipping" | "ModelClusterUser";
  /** Its file in the actor's archive. */
  readonly member: string;
  readonly data: Uint8Array;
  /** The file of the game that it is a changed copy of. Absent when it is the same file. */
  readonly changedFrom?: PackMember;
}

/** A setting that is a changed copy of one of the game. */
interface ChangedComponent extends ActorComponent {
  readonly changedFrom: PackMember;
  /** The version of the format of its file. */
  readonly version: number;
}

/** A field of a setting, and its new value. */
type SettingChange = readonly [path: readonly string[], value: BymlValue];

/** The archive of the actor of the game. */
interface BaseActor {
  readonly name: string;
  readonly pack: string;
  readonly files: ReadonlyMap<string, Uint8Array>;
}

function packOf(actor: string): string {
  return `Pack/Actor/${actor}.pack.zs`;
}

function actorMemberOf(actor: string): string {
  return `Actor/${actor}.al__Actor__ActorParam.bgyml`;
}

/** The path of a file of an archive, as the other files name it. */
function workPathOf(member: string): string {
  return `Work/${member.replace(/\.bgyml$/, ".gyml")}`;
}

export function buildPieceGameFiles(source: GameFileSource, piece: NewPiece): PieceGameFiles {
  const actorName = actorNameOf(piece.name);
  const basePack = readSarc(source.readFile(packOf(piece.baseActor)));
  const base: BaseActor = { name: piece.baseActor, pack: packOf(piece.baseActor), files: basePack.files };
  const voxelParts = voxelPartsOf(base, piece, actorName);
  const components = [voxelParts, clippingOf(source, base, piece), piece.removeActorDecor ? noDecorOf(base, actorName) : null].filter(
    (component) => component !== null,
  );
  const actorMember = actorMemberOf(actorName);
  const actorData = writeByml(actorSettings(piece, components), { version: voxelParts.version });
  const packFiles = new Map([...base.files, ...components.map(({ member, data }) => [member, data] as const), [actorMember, actorData]]);
  const [geometryPath, voxelDataPath, packPath] = [geometryPathOf(piece.name), voxelDataPathOf(piece.name), packOf(actorName)];
  const roomModel = piece.isDerived ? piece.baseActor : ROOM_MODEL;
  return {
    files: new Map([
      [geometryPath, piece.archives.geometryArchive],
      [voxelDataPath, piece.archives.voxelDataArchive],
      [packPath, writeSarc(packFiles, basePack.hashMultiplier, ACTOR_ARCHIVE_ALIGNMENT)],
    ]),
    actorName,
    sizeTemplates: new Map([
      [geometryPath, geometryPathOf(roomModel)],
      [voxelDataPath, voxelDataPathOf(roomModel)],
      [packPath, base.pack],
    ]),
    packMemberTemplates: new Map([
      [actorMember, { pack: packOf(CHILD_ACTOR), member: actorMemberOf(CHILD_ACTOR) }],
      ...components.flatMap(({ member, changedFrom }) => (changedFrom === undefined ? [] : [[member, changedFrom] as const])),
    ]),
    preloadPaths: [packPath, geometryPath].map((path) => path.replace(/\.zs$/, "")),
  };
}

function actorNameOf(piece: string): string {
  return `${ACTOR_PREFIX}${piece}`;
}

/** The paths of all the files that a new piece can have, with the ones inside its actor's archive. */
export function newPathsOfPiece(piece: string): string[] {
  const actor = actorNameOf(piece);
  const members = [actorMemberOf(actor), componentFile("VoxelParts", actor), componentFile("ModelClusterUser", actor)];
  return [geometryPathOf(piece), voxelDataPathOf(piece), packOf(actor), ...members];
}

export function geometryPathOf(piece: string): string {
  return `Voxel/Geometry/${piece}.alsarc.zs`;
}

export function voxelDataPathOf(piece: string): string {
  return `ObjectData/Voxel/${piece}.alsarc.zs`;
}

/** The new actor says what it takes from its parent, and which settings of its own it has. */
function actorSettings({ name, baseActor }: NewPiece, components: readonly ActorComponent[]): BymlHash {
  return hashValue([
    ["$parent", workPathOf(actorMemberOf(baseActor))],
    ["Components", hashValue(components.map(({ kind, member }) => [kind, workPathOf(member)] as const))],
    ["Label", `${LABEL_PREFIX}${name}`],
  ]);
}

/** The file of a setting of an actor, in the actor's archive. */
function componentFile(kind: ActorComponent["kind"], actor: string): string {
  return `Component/${kind}/${actor}.al__Actor__${COMPONENT_TYPES[kind]}.bgyml`;
}

const COMPONENT_TYPES = { VoxelParts: "VoxelPartsParam", Clipping: "ClippingParam", ModelClusterUser: "ModelClusterUser" } as const;

/** Copies a setting of the actor of the game, with some of its fields changed. */
function changedComponent(kind: ActorComponent["kind"], base: BaseActor, actorName: string, changes: readonly SettingChange[]): ChangedComponent {
  const file = componentFile(kind, base.name);
  const data = base.files.get(file);
  if (data === undefined) {
    throw new Error(`"${file}" is missing.`);
  }
  const { root, version } = readByml(data);
  if (root === null || !isBymlHash(root)) {
    throw new Error(`"${file}" is not an object.`);
  }
  const changed = asHash(changes.reduce<BymlValue>((settings, [path, value]) => setAtPath(settings, path, value), root));
  return { kind, member: componentFile(kind, actorName), data: writeByml(changed, { version }), changedFrom: { pack: base.pack, member: file }, version };
}

/** The setting that says which voxels the actor has, and their type. */
function voxelPartsOf(base: BaseActor, { name, partsType }: NewPiece, actorName: string): ChangedComponent {
  return changedComponent("VoxelParts", base, actorName, [
    [["VoxelPartsMap", "Default", "Geometry"], `Work/Voxel/Geometry/${name}.al__gen__VoxelGeometry.gyml`],
    [["VoxelPartsMap", "Default", "Type"], `Work/Voxel/VoxelPartsType/${partsType}.al__Actor__VoxelPartsTypeParam.gyml`],
  ]);
}

/** The list of the decor of the actor, made empty. Null when the actor has no decor. */
function noDecorOf(base: BaseActor, actorName: string): ActorComponent | null {
  return base.files.has(componentFile("ModelClusterUser", base.name))
    ? changedComponent("ModelClusterUser", base, actorName, [[["ModelClusterModelSettingsList"], { kind: "array", items: [] }]])
    : null;
}

/**
 * The box that hides the piece when it is out of view. It comes from a piece of the game
 * (core/voxel/files/clippingBox.ts).
 *
 * Null for a derived piece whose game piece has no box of its own: the new actor then takes the box of its parent.
 */
function clippingOf(source: GameFileSource, base: BaseActor, { archives, isDerived }: NewPiece): ActorComponent | null {
  const from = isDerived ? base.name : chooseClippingSource(archives.aabbMin, archives.aabbMax);
  const member = componentFile("Clipping", from);
  const files = isDerived ? base.files : readSarc(source.readFile(packOf(from))).files;
  const data = files.get(member);
  if (data === undefined && !isDerived) {
    throw new Error(`The game pack of ${from} has no "${member}".`);
  }
  return data === undefined ? null : { kind: "Clipping", member, data };
}
