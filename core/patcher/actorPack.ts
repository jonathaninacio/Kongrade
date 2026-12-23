/**
 * Actors of the mod made from the game's, on the player's computer: the actor pack 🔠 of a game actor
 * ("Pack/Actor/<actor>.pack"), copied under a name of the mod with settings of its own. The game's pack stays as it is.
 *
 * An actor's settings ("Actor/<actor>.al__Actor__ActorParam.bgyml") name one file for each of its components
 * ("Components": the model, the sensors, the dialogue…), and take from their parent ("$parent") what they do not say.
 * An actor of the mod keeps the game's files, and names files of its own for the components that change.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { writeByml } from "../formats/byml/bymlWriter.ts";
import { isBymlHash, type BymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc, writeSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { MemberTemplate } from "./resourceSizes.ts";

/** The data alignment of actor packs written by the project and accepted by the game. */
const ACTOR_PACK_ALIGNMENT = 8;
/** How many parents are followed (the game's NPCs have at most two). */
export const MAXIMUM_PARENT_DEPTH = 8;
export const PARENT_KEY = "$parent";
const COMPONENTS_KEY = "Components";
/** The room of each component in an actor's settings, once loaded (the rule fitted on the game's 7 488 settings). */
const ROOM_PER_COMPONENT = 48;

/** A new member of an actor pack of the mod: the component that names it (null: none), and whose room it takes. */
export interface ActorMember {
  readonly component: string | null;
  readonly member: string;
  readonly data: Uint8Array;
  readonly template: MemberTemplate;
}

/** The files of one actor of the mod, or of several. */
export interface ActorPackFiles {
  /** The new actor packs, by game path (with ".zs"), not compressed. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** For the resource size table: each new pack and the game pack whose margin it copies. */
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /** For the resource size table: each new member of the packs and the game member of the same kind. */
  readonly packMemberTemplates: ReadonlyMap<string, MemberTemplate>;
  /** Game paths (without ".zs") that the map's preload lists must hold. */
  readonly preloadPaths: readonly string[];
}

/** An actor of the game, its pack read. */
export interface GameActor {
  readonly name: string;
  readonly packPath: string;
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly hashMultiplier: number;
}

export interface Setting {
  readonly root: BymlHash;
  readonly version: number;
}

export function actorPackGamePath(actor: string): string {
  return `Pack/Actor/${actor}.pack.zs`;
}

export function actorSettingsMember(actor: string): string {
  return `Actor/${actor}.al__Actor__ActorParam.bgyml`;
}

/** The pack member that a "Work/<path>.gyml" reference names. */
export function memberOfReference(reference: string): string {
  return reference.replace(/^Work\//, "").replace(/\.gyml$/, ".bgyml");
}

/** The "Work/<path>.gyml" reference that names a pack member. */
function referenceOfMember(member: string): string {
  return `Work/${member.replace(/\.bgyml$/, ".gyml")}`;
}

export function readSetting(data: Uint8Array | undefined, where: string): Setting {
  if (data === undefined) {
    throw new Error(`${where} is missing.`);
  }
  const document = readByml(data);
  if (document.root === null || !isBymlHash(document.root)) {
    throw new Error(`${where} is not an object.`);
  }
  return { root: document.root, version: document.version };
}

/** A setting over its parent's: objects are joined key by key, anything else replaces the parent's. */
function over(parent: BymlHash, child: BymlHash): BymlHash {
  const entries = new Map(parent.entries);
  for (const [key, value] of child.entries) {
    const inherited = entries.get(key);
    entries.set(key, isBymlHash(value) && isBymlHash(inherited) ? over(inherited, value) : value);
  }
  return { kind: "hash", entries };
}

/** A setting of a pack with all it takes from its parents, which it then no longer names. */
export function wholeSetting(files: ReadonlyMap<string, Uint8Array>, member: string, depth = 0): Setting {
  const { root, version } = readSetting(files.get(member), `the setting "${member}"`);
  const parent = root.entries.get(PARENT_KEY);
  if (typeof parent !== "string") {
    return { root, version };
  }
  if (depth > MAXIMUM_PARENT_DEPTH) {
    throw new Error(`the setting "${member}" has too many parents.`);
  }
  const entries = new Map(over(wholeSetting(files, memberOfReference(parent), depth + 1).root, root).entries);
  entries.delete(PARENT_KEY);
  return { root: { kind: "hash", entries }, version };
}

export function openGameActor(source: GameFileSource, actor: string): GameActor {
  const packPath = actorPackGamePath(actor);
  if (!source.has(packPath)) {
    throw new Error(`the game has no actor "${actor}" to copy.`);
  }
  const { files, hashMultiplier } = readSarc(source.readFile(packPath));
  return { name: actor, packPath, files, hashMultiplier };
}

/** The pack member that a component of a game actor's settings names, its own or a parent's, or null. */
export function componentMemberOf({ name, files }: GameActor, component: string): string | null {
  let where = actorSettingsMember(name);
  for (let depth = 0; depth <= MAXIMUM_PARENT_DEPTH; depth++) {
    const settings = readSetting(files.get(where), `the actor settings "${where}"`).root;
    const components = settings.entries.get(COMPONENTS_KEY);
    const named = components !== undefined && isBymlHash(components) ? components.entries.get(component) : undefined;
    if (typeof named === "string") {
      return memberOfReference(named);
    }
    const parent = settings.entries.get(PARENT_KEY);
    if (typeof parent !== "string") {
      break;
    }
    where = memberOfReference(parent);
  }
  return null;
}

/** A component's setting of a game actor, with all it takes from its parents; null when the actor has no such component. */
export function componentSettingOf(game: GameActor, component: string): (Setting & { readonly member: string }) | null {
  const member = componentMemberOf(game, component);
  return member === null ? null : { ...wholeSetting(game.files, member), member };
}

function componentsOf(root: BymlHash, actor: string): ReadonlyMap<string, BymlValue> {
  const components = root.entries.get(COMPONENTS_KEY);
  if (components !== undefined && !isBymlHash(components)) {
    throw new Error(`the components of the actor "${actor}" are not an object.`);
  }
  return components?.entries ?? new Map();
}

/**
 * The new actor's settings: the game actor's, the components given naming the new actor's own members. Without some
 * components, they no longer have a parent (it would give the components back): they hold all they took from it.
 */
function actorSettings(game: GameActor, actorName: string, members: readonly ActorMember[], without: readonly string[], references: ReadonlyMap<string, string>): ActorMember {
  const gameMember = actorSettingsMember(game.name);
  const own = readSetting(game.files.get(gameMember), `the settings of the actor "${game.name}"`);
  const { root, version } = without.length === 0 ? own : wholeSetting(game.files, gameMember);
  const components = new Map(componentsOf(root, game.name));
  for (const component of without) {
    components.delete(component);
  }
  for (const { component, member } of members) {
    if (component !== null) {
      components.set(component, referenceOfMember(member));
    }
  }
  for (const [component, reference] of references) {
    components.set(component, reference);
  }
  const entries = new Map(root.entries);
  entries.set(COMPONENTS_KEY, { kind: "hash", entries: components });
  const added = without.length === 0 ? 0 : components.size - componentsOf(own.root, game.name).size;
  return {
    component: null,
    member: actorSettingsMember(actorName),
    data: writeByml({ kind: "hash", entries }, { version }),
    template: { pack: game.packPath, member: gameMember, ...(added > 0 ? { extraRoom: ROOM_PER_COMPONENT * added } : {}) },
  };
}

/**
 * The actor pack of an actor of the mod made from a game actor's: every member of the game's pack, then the new
 * actor's own (its settings, and the members given), without the components named in `without`.
 */
export function makeActorPack(
  source: GameFileSource,
  game: GameActor,
  actorName: string,
  members: readonly ActorMember[],
  without: readonly string[] = [],
  /** Components that name a file outside the pack (an animation graph, "Work/AS/Root/<name>.root.as"). */
  references: ReadonlyMap<string, string> = new Map(),
): ActorPackFiles {
  const packPath = actorPackGamePath(actorName);
  if (source.has(packPath)) {
    throw new Error(`the game already has an actor "${actorName}": the mod's actor needs a name of its own.`);
  }
  const newMembers = [actorSettings(game, actorName, members, without, references), ...members];
  const packFiles = new Map(game.files);
  for (const { member, data } of newMembers) {
    packFiles.set(member, data);
  }
  return {
    files: new Map([[packPath, writeSarc(packFiles, game.hashMultiplier, ACTOR_PACK_ALIGNMENT)]]),
    sizeTemplates: new Map([[packPath, game.packPath]]),
    packMemberTemplates: new Map(newMembers.map(({ member, template }) => [member, template])),
    preloadPaths: [packPath.replace(/\.zs$/, "")],
  };
}
