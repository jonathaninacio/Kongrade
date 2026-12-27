/**
 * Finds what an actor of the game shows, in the settings of its pack.
 *
 * The settings of an actor name the files of its components, such as "Model". A file of settings can have a parent, and
 * then takes from it all that it does not say. A pack can also have the settings of other actors, so the search always
 * starts from the settings of the actor itself.
 *
 * `core/patcher/actors/gameActor.ts` reads the same files to install a mod, and refuses a pack where something is
 * wrong. Here, what is missing is only not shown.
 */

import { fieldOf } from "../../../core/formats/byml/bymlEdits.ts";
import type { BymlValue } from "../../../core/formats/byml/bymlTypes.ts";
import { referencedMember } from "../../../core/formats/byml/gameReferences.ts";
import { readSarc } from "../../../core/formats/sarc.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { actorPackGamePath, actorSettingsMember, COMPONENTS, PARENT, PARENT_LIMIT } from "../../../core/patcher/actors/gameActor.ts";
import { type ArchiveFiles, rootOf } from "../../../core/voxel/materials/materialFiles.ts";

/** The files of the pack of an actor. Null: the game has no such actor. */
export function readActorPack(source: GameFileSource, actor: string): ArchiveFiles | null {
  const path = actorPackGamePath(actor);
  return source.has(path) ? readSarc(source.readFile(path)).files : null;
}

/**
 * What `read` finds in a file of settings, or in the nearest of its parents where it finds something. Null: it finds
 * nothing.
 */
export function findInParents<Found>(files: ArchiveFiles, member: string | null, read: (settings: BymlValue) => Found | null): Found | null {
  let next = member;
  for (let step = 0; step < PARENT_LIMIT && next !== null; step++) {
    const settings = rootOf(files.get(next));
    if (settings === undefined) {
      return null;
    }
    const found = read(settings);
    if (found !== null) {
      return found;
    }
    next = referencedMember(fieldOf(settings, PARENT));
  }
  return null;
}

/** What the settings of an actor say of a component. `read` turns it into what the caller needs. */
export function findComponent<Found>(
  files: ArchiveFiles,
  actor: string,
  component: string,
  read: (reference: BymlValue | undefined) => Found | null,
): Found | null {
  return findInParents(files, actorSettingsMember(actor), (settings) => read(fieldOf(fieldOf(settings, COMPONENTS), component)));
}

/** The file that has the settings of a component of an actor. Null: the actor does not have this component. */
export function componentFile(files: ArchiveFiles, actor: string, component: string): string | null {
  return findComponent(files, actor, component, referencedMember);
}

/** The name of the 3D model of an actor. Null: it has none. */
export function modelNameOf(files: ArchiveFiles, actor: string): string | null {
  return findInParents(files, componentFile(files, actor, "Model"), (settings) => {
    const name = fieldOf(settings, "ModelArcName");
    return typeof name === "string" && name !== "" ? name : null;
  });
}
