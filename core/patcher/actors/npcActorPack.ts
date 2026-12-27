/**
 * Makes the actor of a character of the mod, from the one of a character of the game. It can change three things:
 *
 *   - its dialogue settings, for a character that gives a banana or shows a scene;
 *   - the parts that come with it, such as the flying pod of a character;
 *   - its silhouette, for a character made of voxels (see core/patcher/silhouette/).
 *
 * ⚠️ The game only reads a file of dialogue settings when the actor lists it. Without this, the dialogue plays, but the
 * character has no banana to give.
 */

import { fieldOf, itemsOf, listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { type BymlHash, type BymlValue, isBymlArray } from "../../formats/byml/bymlTypes.ts";
import { memberOfReference } from "../../formats/byml/gameReferences.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { PARAMETER_FILE_PACK, parameterFileGamePath, parameterFileListedPath } from "../dialogues/parameterFiles.ts";
import { makeSilhouetteActors } from "../silhouette/silhouetteActors.ts";
import { CREATOR_LIST, type SilhouetteRequest, SUB_ACTOR } from "../silhouette/silhouetteTypes.ts";
import { type ActorMember, type ActorPackFiles, componentMember, joinedPacks, makeActorPack, memberLike } from "./actorPack.ts";
import { componentMemberOf, type GameActor, openGameActor, PARENT, PARENT_LIMIT, readSetting } from "./gameActor.ts";

/** The component of the dialogue, and its list of files of settings. */
const EVENT = "Event";
const PARAMETER_FILES = "EvfcParams";

/** The settings of a dialogue of the mod. */
export interface NpcParameterFile {
  readonly name: string;
  /** The file. It is not compressed. */
  readonly data: Uint8Array;
  /** The file of the game that needs the same room in the memory. */
  readonly model: string;
}

export interface NpcActorRequest {
  /** The actor of the game, such as "Npc2KongTalkerCrankyKong". */
  readonly gameActor: string;
  /** The name of the new one. The game must not have it. */
  readonly actorName: string;
  /** Null: the character keeps the dialogue settings that it has in the game. */
  readonly parameterFile: NpcParameterFile | null;
  /**
   * The parts that the character does not have, by the name of their archive. It is empty when there is a silhouette.
   */
  readonly withoutSubActors: readonly string[];
  /** Absent: the character keeps the body that it has in the game. */
  readonly silhouette?: SilhouetteRequest | undefined;
}

/** Makes the actor of a character, and the actors that come with it. */
export function makeNpcActorFiles(source: GameFileSource, request: NpcActorRequest): ActorPackFiles {
  const { actorName, parameterFile, withoutSubActors, silhouette } = request;
  const game = openGameActor(source, request.gameActor);
  if (parameterFile === null && withoutSubActors.length === 0 && silhouette === undefined) {
    throw new Error(`an actor made from "${game.name}" with nothing changed: the game actor itself will do.`);
  }
  if (withoutSubActors.length > 0 && silhouette !== undefined) {
    throw new Error(`an actor with a silhouette of the mod makes its own sub-actors: none of "${game.name}" can be left out.`);
  }
  const members = [
    ...(parameterFile === null ? [] : dialogueMembers(game, actorName, parameterFile)),
    ...(withoutSubActors.length === 0 ? [] : [subActorMember(game, actorName, withoutSubActors)]),
  ];
  if (silhouette === undefined) {
    return makeActorPack(source, game, actorName, { members });
  }
  const { carrier, others } = makeSilhouetteActors(source, game, actorName, silhouette);
  return joinedPacks([makeActorPack(source, game, actorName, { ...carrier, members: [...members, ...carrier.members] }), ...others]);
}

/** The dialogue settings, and the list of the actor with them at its end. */
function dialogueMembers(game: GameActor, actorName: string, { name, data, model }: NpcParameterFile): ActorMember[] {
  const member = componentMemberOf(game, EVENT);
  if (member === null) {
    throw new Error(`the actor "${game.name}" has no EventFlow settings: it does not talk.`);
  }
  const settings = readSetting(game.files.get(member), `the EventFlow settings "${member}" of "${game.name}"`);
  const files = listedFiles(game, settings.root, member);
  const listed = parameterFileListedPath(name);
  if (files.includes(listed)) {
    throw new Error(`the actor "${game.name}" already lists the parameter file "${name}".`);
  }
  const root = withFields(settings.root, [[PARAMETER_FILES, listValue([...files, listed])]]);
  const path = parameterFileGamePath(name);
  return [
    memberLike(EVENT, componentMember("EventFlow", actorName, "EventFlowParam"), root, { ...settings, member }, game.packPath),
    { component: null, member: path, data, template: { pack: PARAMETER_FILE_PACK, member: parameterFileGamePath(model) } },
  ];
}

/** The files of dialogue settings that an actor lists. An actor without a list has the one of its nearest parent. */
function listedFiles({ files }: GameActor, settings: BymlHash, member: string): string[] {
  let current = settings;
  let where = member;
  for (let depth = 0; depth <= PARENT_LIMIT; depth++) {
    const list = current.entries.get(PARAMETER_FILES);
    if (list !== undefined) {
      return requireNames(list, where);
    }
    const parent = current.entries.get(PARENT);
    if (typeof parent !== "string") {
      break;
    }
    where = memberOfReference(parent);
    current = readSetting(files.get(where), `the parent EventFlow settings "${where}"`).root;
  }
  throw new Error(`${member} has no ${PARAMETER_FILES} list, neither its own nor a parent's.`);
}

function requireNames(list: BymlValue, where: string): string[] {
  const names = itemsOf(list).filter((item) => typeof item === "string");
  if (!isBymlArray(list) || names.length !== list.items.length) {
    throw new Error(`the ${PARAMETER_FILES} list of ${where} is not a list of names.`);
  }
  return names;
}

/**
 * The parts that come with the character, without some of them. A part that comes from the parent of the actor cannot
 * be left out.
 */
function subActorMember(game: GameActor, actorName: string, withoutSubActors: readonly string[]): ActorMember {
  const member = componentMemberOf(game, SUB_ACTOR);
  if (member === null) {
    throw new Error(`the actor "${game.name}" has no sub-actors to leave out.`);
  }
  const settings = readSetting(game.files.get(member), `the sub-actor settings "${member}" of "${game.name}"`);
  const list = settings.root.entries.get(CREATOR_LIST);
  if (!isBymlArray(list)) {
    throw new Error(`the sub-actor settings "${member}" of "${game.name}" have no ${CREATOR_LIST} list of their own.`);
  }
  const names = list.items.map(archiveNameOf);
  const unknown = withoutSubActors.find((name) => !names.includes(name));
  if (unknown !== undefined) {
    const own = names.filter((name) => name !== null).join(", ") || "none";
    throw new Error(`the actor "${game.name}" makes no sub-actor "${unknown}" of its own (its own: ${own}).`);
  }
  const kept = list.items.filter((item) => !withoutSubActors.includes(archiveNameOf(item) ?? ""));
  const root = withFields(settings.root, [[CREATOR_LIST, listValue(kept)]]);
  return memberLike(SUB_ACTOR, componentMember("SubActor", actorName, "SubActorParam"), root, { ...settings, member }, game.packPath);
}

function archiveNameOf(item: BymlValue): string | null {
  const name = fieldOf(item, "ArchiveName");
  return typeof name === "string" ? name : null;
}
