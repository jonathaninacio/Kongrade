/**
 * Adds a character that talks. It is a copy of a character of the game, with lines of its own.
 *
 * The copy may need more than its lines. A character that gives a banana, or that shows a scene, needs a dialogue of
 * the mod, and an actor of the mod that has this dialogue. A character with a silhouette also needs an actor of the
 * mod.
 */

import { booleanValue } from "../../formats/byml/bymlNumbers.ts";
import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import { addSceneCameraTicket } from "../../patcher/cameras/sceneCamera.ts";
import { SILHOUETTE_CLASS } from "../../patcher/silhouette/silhouetteTypes.ts";
import type { FieldChange } from "../bnzonTypes.ts";
import type { AddTalkingNpcOperation } from "../characterTypes.ts";
import { copyObject } from "./copiedObject.ts";
import { findObject } from "./mapObjects.ts";
import { makeModActor } from "./modActor.ts";
import { gameActorOf } from "./modActorNames.ts";
import { addLines, linesOf } from "./npcLines.ts";
import { makeOwnDialogue, type OwnDialogue, preloadDialogue } from "./ownDialogues.ts";
import type { PatchRun } from "./patchRun.ts";
import { addPreloadLinesWith } from "./preloads.ts";
import { silhouetteGeometry } from "./silhouetteGeometry.ts";
import { type PlacedSilhouette, silhouetteOf } from "./silhouettes.ts";

/** A field of a character: true when it says its lines under the camera "Look1" of its own. */
const OWN_TALK_CAMERA = "IsUseCameraLook1";

/** What the mod makes for a character. */
interface CharacterParts {
  readonly gameActor: string;
  /** Null: the character keeps the actor of the game. */
  readonly actorName: string | null;
  readonly dialogue: OwnDialogue | null;
  readonly silhouette: PlacedSilhouette | null;
}

export function addTalkingNpc(run: PatchRun, operation: AddTalkingNpcOperation): void {
  const { map, copyOf, scene = null } = operation;
  const lines = linesOf(run, operation);
  const model = findObject(run, operation.fromMap ?? map, null, "ObjectList", copyOf);
  const parts = makeParts(run, operation, model);
  copyCharacter(run, operation, [...partFields(parts), ...sceneFields(operation, model)]);
  const objectId = computeUuid5(run.idNamespace, `${operation.idSeed}/id`);
  if (parts.dialogue !== null) {
    preloadDialogue(run, map, objectId, parts.dialogue);
  }
  if (operation.givesBanana) {
    run.bananaGivers.add(operation.idSeed);
  }
  if (scene !== null) {
    addSceneCameraTicket(run.dataFiles, map, objectId, scene.camera);
  }
  if (parts.actorName !== null) {
    addPreloadLinesWith(run, map, objectId, run.actorPreloads.get(parts.actorName) ?? []);
  }
  const languageCount = addLines(run, lines, objectId);
  run.report.push(describeCharacter(run, operation, parts, { objectId, languageCount, lineCount: lines.lines.length }));
}

function makeParts(run: PatchRun, operation: AddTalkingNpcOperation, model: BymlHash): CharacterParts {
  const gameActor = gameActorOf(model);
  const silhouette = silhouetteOf(run, operation, model);
  const dialogue = makeOwnDialogue(run, operation, model);
  const actorName = makeModActor(run, gameActor, { withoutSubActors: operation.withoutSubActors, silhouette, dialogue });
  return { gameActor, actorName, dialogue, silhouette };
}

/** The fields that give the character its parts. */
function partFields({ actorName, dialogue, silhouette }: CharacterParts): FieldChange[] {
  const actor = actorName === null ? [] : [["UnitConfigName"], ["ObjectName"]].map((field) => ({ field, value: actorName }));
  // The game reads the class of an object in the second field. Its maps write it in both.
  const classFields = [["ParameterClassName"], ["UnitConfig", "ParameterConfigName"]];
  const actorClass = silhouette === null ? [] : classFields.map((field) => ({ field, value: SILHOUETTE_CLASS }));
  const parameterFile = dialogue === null ? [] : [{ field: ["EventFileParamPath"], value: dialogue.parameterFile.name }];
  return [...actor, ...actorClass, ...parameterFile];
}

/** In a scene, the character says its lines under the ordinary camera. Only the scene has a camera of its own. */
function sceneFields({ scene = null }: AddTalkingNpcOperation, model: BymlHash): FieldChange[] {
  return scene !== null && model.entries.has(OWN_TALK_CAMERA) ? [{ field: [OWN_TALK_CAMERA], value: booleanValue(false) }] : [];
}

function copyCharacter(run: PatchRun, operation: AddTalkingNpcOperation, partChanges: readonly FieldChange[]): void {
  const { map, copyOf, scenarios, idSeed, remove, moveTo, set } = operation;
  copyObject(run, {
    operation: "copyObject",
    fromMap: operation.fromMap ?? map,
    fromScenario: null,
    fromList: "ObjectList",
    objectId: copyOf,
    toMap: map,
    scenarios,
    toList: "ObjectList",
    idSeed,
    remove,
    linkIdSeeds: new Map(),
    moveTo,
    set: [{ field: ["comment"], value: "MOD: talking character" }, ...set, ...partChanges],
  });
}

interface AddedCharacter {
  readonly objectId: string;
  readonly languageCount: number;
  readonly lineCount: number;
}

/** The line of the report. */
function describeCharacter(
  run: PatchRun,
  { map, fromMap, withoutSubActors }: AddTalkingNpcOperation,
  { gameActor, actorName, dialogue, silhouette }: CharacterParts,
  { objectId, languageCount, lineCount }: AddedCharacter,
): string {
  const actor = actorName ?? "";
  const origin = fromMap === null || fromMap === map ? "" : ` (from ${fromMap})`;
  const lines = lineCount === 1 ? "line" : `${lineCount} lines`;
  const details = [`${map}: talking character ${objectId} added${origin}, its ${lines} in ${languageCount} languages`];
  if (dialogue !== null) {
    details.push(`it ${dialogue.what} (actor ${actor}, dialogue ${dialogue.name})`);
  }
  if (withoutSubActors.length > 0) {
    details.push(`${dialogue === null ? `actor ${actor}, ` : ""}without ${withoutSubActors.join(", ")}`);
  }
  if (silhouette !== null) {
    const { name, made } = silhouetteGeometry(run, gameActor, silhouette);
    details.push(`actor ${actor} with the two it carries, class ${SILHOUETTE_CLASS}, silhouette ${name} (${made})`);
  }
  return `${details.join("; ")}.`;
}
