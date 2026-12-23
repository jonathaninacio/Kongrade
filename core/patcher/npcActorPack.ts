/**
 * An actor of the mod for an NPC: a copy of a game NPC's actor pack 🔠 that also knows a parameter file of the mod.
 *
 * Why: the game reads the settings of an NPC's parameter file (for example "this NPC gives a banana") only when the file
 * is in the `EvfcParams` list of the NPC's actor, in its actor pack (found in the game: with the file outside the list,
 * the dialogue plays, but the NPC has no banana to give). Changing a game actor's list would change every NPC of that
 * kind in the game, so the mod gets an actor of its own, made on the player's computer from the player's game:
 *
 *   - `Pack/Actor/<actor>.pack`: every member of the game actor's pack, plus three new members:
 *   - `Component/EventFlow/<actor>.al__Actor__EventFlowParam.bgyml`: the game actor's EventFlow settings, with the
 *     parameter file added at the end of its `EvfcParams` list. The game actor's settings name them in their "Event"
 *     component, their own or their parent's; several actors share the same ones (the monkeys share
 *     "Npc2AnimalTalkerMonkey"). EventFlow settings without a list of their own (the zebra's) use their parent's: the
 *     new actor gets a list of its own, the parent's names then ours, so that the parent's files are still known
 *     whether the game adds a child's list to its parent's or uses it instead;
 *   - `Actor/<actor>.al__Actor__ActorParam.bgyml`: the game actor's settings, its "Event" component naming the new
 *     EventFlow settings. Its other components stay as they are, their own or their parent's: the game's own actors
 *     often name only a few components and take the others from their parent;
 *   - the parameter file itself, as the game's packs hold a copy of each file of their list.
 *
 * The NPC's placement then names the new actor (`UnitConfigName`, `ObjectName`) and keeps the class of the game actor
 * (`UnitConfig.ParameterConfigName`, with the same name in `ParameterClassName`): the class is code of the game, the
 * actor is data. Tested in the game on a copy of Cranky and on a copy of a zebra: both gave their banana.
 *
 * The same way, an actor of the mod can leave out some of the game actor's sub-actors: the actors its settings make
 * with it (`SubActor` component, `CreatorList` of archive names), such as the plain Void's flying pod
 * (`Npc2KongTalkerVoidPod`). Its pack then holds one more member, `Component/SubActor/<actor>.al__Actor__SubActorParam.bgyml`:
 * the game actor's sub-actor settings without them, named by its settings' "SubActor" component. Only the sub-actors
 * of its own list can be left out, not a parent's. Tested in the game.
 *
 * The same way again, an actor of the mod made from a voxel NPC can have a silhouette of the author's own in place of
 * the game's body (core/patcher/npcSilhouette.ts): it then carries two more actors of the mod, made with it.
 */

import { writeByml } from "../formats/byml/bymlWriter.ts";
import { isBymlArray, isBymlHash, type BymlValue } from "../formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import { componentMemberOf, makeActorPack, MAXIMUM_PARENT_DEPTH, memberOfReference, openGameActor, PARENT_KEY, readSetting, type ActorMember, type ActorPackFiles, type GameActor, type Setting } from "./actorPack.ts";
import { PARAMETER_FILE_PACK, parameterFileGamePath, parameterFileListedPath } from "./bananaParameterFile.ts";
import { makeSilhouetteActors, type SilhouetteRequest } from "./npcSilhouette.ts";

export { actorPackGamePath } from "./actorPack.ts";

const LIST_KEY = "EvfcParams";
/** The component of an actor's settings that names its EventFlow settings. */
const EVENT_COMPONENT = "Event";
/** The component of an actor's settings that names its sub-actor settings. */
const SUB_ACTOR_COMPONENT = "SubActor";
const CREATOR_LIST_KEY = "CreatorList";
const ARCHIVE_NAME_KEY = "ArchiveName";

/** A parameter file of the mod that the new actor lists (a banana giver's). */
export interface NpcParameterFile {
  readonly name: string;
  /** Its content, not compressed. */
  readonly data: Uint8Array;
  /** A game parameter file of the same kind, whose margin in the resource size table the new one copies. */
  readonly model: string;
}

export interface NpcActorRequest {
  /** The game actor copied, such as "Npc2KongTalkerCrankyKong". */
  readonly gameActor: string;
  /** The new actor's name: it must not exist in the game. */
  readonly actorName: string;
  /** The parameter file the new actor lists, or null: its EventFlow settings stay the game actor's. */
  readonly parameterFile: NpcParameterFile | null;
  /**
   * The game actor's sub-actors that the new actor does not make, by archive name (the plain Void's flying pod:
   * "Npc2KongTalkerVoidPod"). Empty: it makes them all. Not with a silhouette, which makes its own list.
   */
  readonly withoutSubActors: readonly string[];
  /** The author's own silhouette, for a voxel NPC; absent: the game's body. */
  readonly silhouette?: SilhouetteRequest | undefined;
}

/** The names of a list of parameter files, checked to be texts. */
function listNames(value: BymlValue, where: string): string[] {
  if (!isBymlArray(value) || !value.items.every((item): item is string => typeof item === "string")) {
    throw new Error(`the ${LIST_KEY} list of ${where} is not a list of names.`);
  }
  return value.items.filter((item): item is string => typeof item === "string");
}

/** The list of an EventFlow setting: its own, or else the nearest parent's in the same pack. */
function listOrInherited({ files }: GameActor, settings: Setting, where: string): string[] {
  let current = settings.root;
  let currentWhere = where;
  for (let depth = 0; depth <= MAXIMUM_PARENT_DEPTH; depth++) {
    const own = current.entries.get(LIST_KEY);
    if (own !== undefined) {
      return listNames(own, currentWhere);
    }
    const parent = current.entries.get(PARENT_KEY);
    if (typeof parent !== "string") {
      break;
    }
    currentWhere = memberOfReference(parent);
    current = readSetting(files.get(currentWhere), `the parent EventFlow settings "${currentWhere}"`).root;
  }
  throw new Error(`${where} has no ${LIST_KEY} list, neither its own nor a parent's.`);
}

/** The new actor's EventFlow settings: the game actor's, with the parameter file at the end of its own list. */
function eventFlowMember(game: GameActor, actorName: string, parameterFileName: string): ActorMember {
  const where = componentMemberOf(game, EVENT_COMPONENT);
  if (where === null) {
    throw new Error(`the actor "${game.name}" has no EventFlow settings: it does not talk.`);
  }
  const settings = readSetting(game.files.get(where), `the EventFlow settings "${where}" of "${game.name}"`);
  const names = listOrInherited(game, settings, where);
  const listed = parameterFileListedPath(parameterFileName);
  if (names.includes(listed)) {
    throw new Error(`the actor "${game.name}" already lists the parameter file "${parameterFileName}".`);
  }
  const entries = new Map(settings.root.entries);
  entries.set(LIST_KEY, { kind: "array", items: [...names, listed] });
  return {
    component: EVENT_COMPONENT,
    member: `Component/EventFlow/${actorName}.al__Actor__EventFlowParam.bgyml`,
    data: writeByml({ kind: "hash", entries }, { version: settings.version }),
    template: { pack: game.packPath, member: where },
  };
}

/** The archive name of an entry of a `CreatorList`, or null. */
function archiveNameOf(entry: BymlValue): string | null {
  const name = isBymlHash(entry) ? entry.entries.get(ARCHIVE_NAME_KEY) : undefined;
  return typeof name === "string" ? name : null;
}

/** The new actor's sub-actor settings: the game actor's, without the sub-actors left out (only from its own list). */
function subActorMember(game: GameActor, actorName: string, withoutSubActors: readonly string[]): ActorMember {
  const where = componentMemberOf(game, SUB_ACTOR_COMPONENT);
  if (where === null) {
    throw new Error(`the actor "${game.name}" has no sub-actors to leave out.`);
  }
  const { root, version } = readSetting(game.files.get(where), `the sub-actor settings "${where}" of "${game.name}"`);
  const list = root.entries.get(CREATOR_LIST_KEY);
  if (list === undefined || !isBymlArray(list)) {
    throw new Error(`the sub-actor settings "${where}" of "${game.name}" have no ${CREATOR_LIST_KEY} list of their own.`);
  }
  const own = list.items.map(archiveNameOf);
  for (const name of withoutSubActors) {
    if (!own.includes(name)) {
      throw new Error(`the actor "${game.name}" makes no sub-actor "${name}" of its own (its own: ${own.filter((item) => item !== null).join(", ") || "none"}).`);
    }
  }
  const entries = new Map(root.entries);
  entries.set(CREATOR_LIST_KEY, { kind: "array", items: list.items.filter((item) => !withoutSubActors.includes(archiveNameOf(item) ?? "")) });
  return {
    component: SUB_ACTOR_COMPONENT,
    member: `Component/SubActor/${actorName}.al__Actor__SubActorParam.bgyml`,
    data: writeByml({ kind: "hash", entries }, { version }),
    template: { pack: game.packPath, member: where },
  };
}

/** The actor pack of an NPC of the mod, made from a game NPC's (see the file's header), and those it carries. */
export function makeNpcActorFiles(source: GameFileSource, request: NpcActorRequest): ActorPackFiles {
  const { actorName, parameterFile, withoutSubActors, silhouette } = request;
  const game = openGameActor(source, request.gameActor);
  if (parameterFile === null && withoutSubActors.length === 0 && silhouette === undefined) {
    throw new Error(`an actor made from "${game.name}" with nothing changed: the game actor itself will do.`);
  }
  if (withoutSubActors.length > 0 && silhouette !== undefined) {
    throw new Error(`an actor with a silhouette of the mod makes its own sub-actors: none of "${game.name}" can be left out.`);
  }
  const members: ActorMember[] = [];
  if (parameterFile !== null) {
    members.push(eventFlowMember(game, actorName, parameterFile.name), {
      component: null,
      member: parameterFileGamePath(parameterFile.name),
      data: parameterFile.data,
      template: { pack: PARAMETER_FILE_PACK, member: parameterFileGamePath(parameterFile.model) },
    });
  }
  if (withoutSubActors.length > 0) {
    members.push(subActorMember(game, actorName, withoutSubActors));
  }
  if (silhouette === undefined) {
    return makeActorPack(source, game, actorName, members);
  }
  const { carrierMembers, carrierWithout, carrierReferences, carried, files, sizeTemplates, preloadPaths } = makeSilhouetteActors(source, game, actorName, silhouette);
  const packs = [makeActorPack(source, game, actorName, [...members, ...carrierMembers], carrierWithout, carrierReferences), ...carried];
  return {
    files: new Map([...packs.flatMap((pack) => [...pack.files]), ...files]),
    sizeTemplates: new Map([...packs.flatMap((pack) => [...pack.sizeTemplates]), ...sizeTemplates]),
    packMemberTemplates: new Map(packs.flatMap((pack) => [...pack.packMemberTemplates])),
    preloadPaths: [...packs.flatMap((pack) => pack.preloadPaths), ...preloadPaths],
  };
}
