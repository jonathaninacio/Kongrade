/**
 * Reads an actor of the game. An actor says what an object is: its model, its movements, what it bumps into, its
 * dialogue.
 *
 * The files of an actor are together in "Pack/Actor/<actor>.pack". One of them has its settings, and gives the file of
 * each of its components, such as "Model" or "Clipping". A setting can have a parent, and then takes from it all that
 * it does not say.
 */

import { fieldOf } from "../../formats/byml/bymlEdits.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlHash, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { memberOfReference } from "../../formats/byml/gameReferences.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";

export interface GameActor {
  readonly name: string;
  /** The path of its pack in the game. */
  readonly packPath: string;
  /** The files of its pack, by name. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly hashMultiplier: number;
}

/** A file of settings. */
export interface Setting {
  readonly root: BymlHash;
  readonly version: number;
}

/** The settings of a component of an actor. */
export interface ComponentSetting extends Setting {
  /** The file that has them, in the pack of the actor. */
  readonly member: string;
}

/** No actor of the game has as many parents. The limit protects from a broken file. */
export const PARENT_LIMIT = 8;
export const PARENT = "$parent";
export const COMPONENTS = "Components";

export function actorPackGamePath(actor: string): string {
  return `Pack/Actor/${actor}.pack.zs`;
}

/** The file of the settings of an actor, in its pack. */
export function actorSettingsMember(actor: string): string {
  return `Actor/${actor}.al__Actor__ActorParam.bgyml`;
}

export function openGameActor(source: GameFileSource, actor: string): GameActor {
  const packPath = actorPackGamePath(actor);
  if (!source.has(packPath)) {
    throw new Error(`the game has no actor "${actor}" to copy.`);
  }
  const { files, hashMultiplier } = readSarc(source.readFile(packPath));
  return { name: actor, packPath, files, hashMultiplier };
}

/** Reads a file of settings. `where` names it in the refusals. */
export function readSetting(data: Uint8Array | undefined, where: string): Setting {
  if (data === undefined) {
    throw new Error(`${where} is missing.`);
  }
  const { root, version } = readByml(data);
  if (root === null || !isBymlHash(root)) {
    throw new Error(`${where} is not an object.`);
  }
  return { root, version };
}

/** A setting with all that it takes from its parents. The result has no parent. */
export function wholeSetting(files: ReadonlyMap<string, Uint8Array>, member: string, depth = 0): Setting {
  const { root, version } = readSetting(files.get(member), `the setting "${member}"`);
  const parent = root.entries.get(PARENT);
  if (typeof parent !== "string") {
    return { root, version };
  }
  if (depth > PARENT_LIMIT) {
    throw new Error(`the setting "${member}" has too many parents.`);
  }
  const entries = new Map(joined(wholeSetting(files, memberOfReference(parent), depth + 1).root, root).entries);
  entries.delete(PARENT);
  return { root: { kind: "hash", entries }, version };
}

/** The values of a parent, replaced by the ones of its child. The objects inside are joined in the same way. */
function joined(parent: BymlHash, child: BymlHash): BymlHash {
  const entries = new Map(parent.entries);
  for (const [key, value] of child.entries) {
    const inherited = entries.get(key);
    entries.set(key, isBymlHash(value) && isBymlHash(inherited) ? joined(inherited, value) : value);
  }
  return { kind: "hash", entries };
}

/** The file of a component, in the pack of the actor. Null: neither the actor nor its parents have this component. */
export function componentMemberOf({ name, files }: GameActor, component: string): string | null {
  let member = actorSettingsMember(name);
  for (let depth = 0; depth <= PARENT_LIMIT; depth++) {
    const { root } = readSetting(files.get(member), `the actor settings "${member}"`);
    const named = fieldOf(root.entries.get(COMPONENTS), component);
    if (typeof named === "string") {
      return memberOfReference(named);
    }
    const parent = root.entries.get(PARENT);
    if (typeof parent !== "string") {
      return null;
    }
    member = memberOfReference(parent);
  }
  return null;
}

/** The settings of a component, with all that they take from their parents. Null: the actor does not have it. */
export function componentSettingOf(game: GameActor, component: string): ComponentSetting | null {
  const member = componentMemberOf(game, component);
  return member === null ? null : { ...wholeSetting(game.files, member), member };
}

/** The settings of a component that the actor must have. */
export function requireComponent(game: GameActor, component: string): ComponentSetting {
  const setting = componentSettingOf(game, component);
  if (setting === null) {
    throw new Error(`the actor "${game.name}" of the game has no "${component}" setting.`);
  }
  return setting;
}
