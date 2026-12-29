/**
 * Makes an actor of the mod. It is a copy of an actor of the game, with some changes.
 *
 * An actor says what a character is: its model, its movements, its dialogue. All the characters that have the same
 * actor change together, so the mod never changes one of the game.
 */

import { makeNpcActorFiles } from "../../patcher/actors/npcActorPack.ts";
import type { SilhouetteRequest } from "../../patcher/silhouette/silhouetteTypes.ts";
import { makeWithFreeName } from "./freeNames.ts";
import { describeSilhouette, nameMark } from "./modActorNames.ts";
import type { OwnDialogue } from "./ownDialogues.ts";
import type { PatchRun } from "./patchRun.ts";
import { silhouetteGeometry } from "./silhouetteGeometry.ts";
import type { PlacedSilhouette } from "./silhouettes.ts";

/** What the actor of the mod has that the one of the game has not. */
export interface ActorChanges {
  /** The parts of the character that it does not have, by the name of their archive. */
  readonly withoutSubActors: readonly string[];
  readonly silhouette: PlacedSilhouette | null;
  readonly dialogue: OwnDialogue | null;
}

function hasChanges({ withoutSubActors, silhouette, dialogue }: ActorChanges): boolean {
  return withoutSubActors.length > 0 || silhouette !== null || dialogue !== null;
}

/**
 * Makes an actor of the mod from `gameActor`, and gives its name. Null: nothing changes, and the character keeps the
 * actor of the game.
 *
 * The characters of a patch that need the same actor share it.
 */
export function makeModActor(run: PatchRun, gameActor: string, changes: ActorChanges): string | null {
  if (!hasChanges(changes)) {
    return null;
  }
  const firstName = modActorName(run, gameActor, changes);
  const actorName = run.modActors.get(firstName) ?? addActorFiles(run, gameActor, firstName, changes);
  run.modActors.set(firstName, actorName);
  return actorName;
}

function modActorName(run: PatchRun, gameActor: string, { withoutSubActors, silhouette, dialogue }: ActorChanges): string {
  const leftOut = [...new Set(withoutSubActors)].sort();
  const changes = [
    ...(dialogue === null ? [] : [dialogue.mark]),
    ...(leftOut.length === 0 ? [] : [`without/${leftOut.join("+")}`]),
    ...(silhouette === null ? [] : [describeSilhouette(silhouette)]),
  ];
  return `${gameActor}Kg${nameMark(run, changes.join("/"))}`;
}

/** Gives the name of the actor. It is `firstName`, unless one of its files would take the number of another file. */
function addActorFiles(run: PatchRun, gameActor: string, firstName: string, { withoutSubActors, silhouette, dialogue }: ActorChanges): string {
  const geometry = silhouette === null ? null : silhouetteGeometry(run, gameActor, silhouette);
  const request = {
    gameActor,
    parameterFile: dialogue?.parameterFile ?? null,
    withoutSubActors: [...new Set(withoutSubActors)],
    silhouette: silhouette === null || geometry === null ? undefined : silhouetteRequest(silhouette, geometry),
  };
  const { actorName, actor } = makeWithFreeName(
    run,
    firstName,
    (name) => ({ actorName: name, actor: makeNpcActorFiles(run.source, { ...request, actorName: name }) }),
    ({ actor: { files, packMemberTemplates } }) => [...files.keys(), ...packMemberTemplates.keys()],
  );
  actor.files.forEach((data, path) => run.newFiles.set(path, data));
  actor.sizeTemplates.forEach((template, path) => run.sizeTemplates.set(path, template));
  actor.packMemberTemplates.forEach((template, member) => run.packMemberTemplates.set(member, template));
  run.actorPreloads.set(actorName, [...actor.preloadPaths, ...(geometry === null ? [] : [geometry.preloadLine])]);
  return actorName;
}

function silhouetteRequest(silhouette: PlacedSilhouette, geometry: ReturnType<typeof silhouetteGeometry>): SilhouetteRequest {
  const { follow = "place", materialId, eyes, animations, eyesAt, bodyLook, materials, models } = silhouette;
  const [firstModel = ""] = models;
  return {
    geometry: geometry.name,
    aabbMin: geometry.aabbMin,
    aabbMax: geometry.aabbMax,
    follow,
    materialId,
    eyes,
    animations,
    eyesAt,
    colour: materials?.[firstModel],
    bodyLook,
  };
}
