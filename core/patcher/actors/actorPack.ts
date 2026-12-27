/**
 * Makes an actor of the mod from an actor of the game, on the player's computer.
 *
 * All the objects that have the same actor change together. So the mod never changes an actor of the game: it makes a
 * copy with a name of its own. The copy keeps the files of the game, and has its own files for the components that
 * change.
 */

import { withFields } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { writeByml } from "../../formats/byml/bymlWriter.ts";
import { writeSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { MemberTemplate } from "../resourceSizes.ts";
import { actorPackGamePath, actorSettingsMember, COMPONENTS, type ComponentSetting, type GameActor, readSetting, wholeSetting } from "./gameActor.ts";

/** In the packs of the actors, a file starts at a multiple of this number. */
export const ACTOR_PACK_ALIGNMENT = 8;
/**
 * The room that each component takes in the memory, once the settings of an actor are loaded. This rule was found by
 * comparing all the actors of the game.
 */
const ROOM_PER_COMPONENT = 48;

/** A new file in the pack of an actor. */
export interface ActorMember {
  /** The component that it is for. Null: the settings of the actor do not name this file. */
  readonly component: string | null;
  readonly member: string;
  readonly data: Uint8Array;
  /** The file of the game that needs the same room in the memory. */
  readonly template: MemberTemplate;
}

/** The files of one or several actors of the mod. */
export interface ActorPackFiles {
  /** The new files, by their path in the game. They are not compressed. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** The file of the game that needs the same room as each new file. */
  readonly sizeTemplates: ReadonlyMap<string, string>;
  /** The same for each new file inside a pack. */
  readonly packMemberTemplates: ReadonlyMap<string, MemberTemplate>;
  /** The files that the game must load with the map, without ".zs". */
  readonly preloadPaths: readonly string[];
}

/** The usual name of the file of a component. */
export function componentMember(folder: string, actor: string, kind: string): string {
  return `Component/${folder}/${actor}.al__Actor__${kind}.bgyml`;
}

/**
 * The settings of a component, written as the ones of the game that they come from. `extraRoom` is what they need more.
 */
export function memberLike(component: string, member: string, root: BymlHash, like: ComponentSetting, pack: string, extraRoom = 0): ActorMember {
  const data = writeByml(root, { version: like.version });
  return { component, member, data, template: { pack, member: like.member, ...(extraRoom > 0 ? { extraRoom } : {}) } };
}

/** What an actor of the mod has that the one of the game has not. */
export interface ActorEdits {
  readonly members: readonly ActorMember[];
  /** The components that it does not have. */
  readonly without?: readonly string[];
  /** The components whose file is not in the pack, such as an animation graph. */
  readonly references?: ReadonlyMap<string, string>;
}

export function makeActorPack(source: GameFileSource, game: GameActor, actorName: string, edits: ActorEdits): ActorPackFiles {
  const packPath = actorPackGamePath(actorName);
  if (source.has(packPath)) {
    throw new Error(`the game already has an actor "${actorName}": the mod's actor needs a name of its own.`);
  }
  const members = [actorSettings(game, actorName, edits), ...edits.members];
  const files = new Map([...game.files, ...members.map(({ member, data }) => [member, data] as const)]);
  return {
    files: new Map([[packPath, writeSarc(files, game.hashMultiplier, ACTOR_PACK_ALIGNMENT)]]),
    sizeTemplates: new Map([[packPath, game.packPath]]),
    packMemberTemplates: new Map(members.map(({ member, template }) => [member, template])),
    preloadPaths: [packPath.replace(/\.zs$/, "")],
  };
}

/** The files of several actors together. */
export function joinedPacks(packs: readonly ActorPackFiles[]): ActorPackFiles {
  return {
    files: new Map(packs.flatMap((pack) => [...pack.files])),
    sizeTemplates: new Map(packs.flatMap((pack) => [...pack.sizeTemplates])),
    packMemberTemplates: new Map(packs.flatMap((pack) => [...pack.packMemberTemplates])),
    preloadPaths: packs.flatMap((pack) => pack.preloadPaths),
  };
}

/**
 * The settings of the new actor. They are the ones of the game, with the files of the changed components.
 *
 * An actor without some components no longer has a parent, because the parent would give them back. Its settings then
 * have all that they took from the parent, and need more room.
 */
function actorSettings(game: GameActor, actorName: string, { members, without = [], references = new Map() }: ActorEdits): ActorMember {
  const gameMember = actorSettingsMember(game.name);
  const own = readSetting(game.files.get(gameMember), `the settings of the actor "${game.name}"`);
  const { root, version } = without.length === 0 ? own : wholeSetting(game.files, gameMember);
  const kept = [...componentsOf(root, game.name)].filter(([component]) => !without.includes(component));
  const changed = members.flatMap(({ component, member }): (readonly [string, string])[] =>
    (component === null ? [] : [[component, `Work/${member.replace(/\.bgyml$/, ".gyml")}`]]));
  const components = new Map<string, BymlValue>([...kept, ...changed, ...references]);
  const added = without.length === 0 ? 0 : components.size - componentsOf(own.root, game.name).size;
  return {
    component: null,
    member: actorSettingsMember(actorName),
    data: writeByml(withFields(root, [[COMPONENTS, { kind: "hash", entries: components }]]), { version }),
    template: { pack: game.packPath, member: gameMember, ...(added > 0 ? { extraRoom: ROOM_PER_COMPONENT * added } : {}) },
  };
}

function componentsOf(root: BymlHash, actor: string): ReadonlyMap<string, BymlValue> {
  const components = root.entries.get(COMPONENTS);
  if (components !== undefined && !isBymlHash(components)) {
    throw new Error(`the components of the actor "${actor}" are not an object.`);
  }
  return components?.entries ?? new Map();
}
