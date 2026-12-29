/**
 * The dialogues that the patcher makes for a character: one that gives a banana, and one that shows a scene.
 *
 * A dialogue is a file. A second file has its settings, such as its cameras, and the actor of the character lists that
 * second file. All of them are made from the player's game.
 *
 * The characters of a patch share a dialogue when they need the same. The names of the files come from the patch, so
 * two mods never write the same file.
 */

import type { BymlHash } from "../../formats/byml/bymlTypes.ts";
import type { NpcParameterFile } from "../../patcher/actors/npcActorPack.ts";
import { makeBananaDialogueFile } from "../../patcher/dialogues/bananaDialogue.ts";
import { BANANA_PARAMETER_MODEL, makeBananaParameterFile, parameterFileGamePath, readBananaParameterModel } from "../../patcher/dialogues/parameterFiles.ts";
import { makeSceneDialogueFile, makeSceneParameterFile, SCENE_PARAMETER_MODEL, type SceneTiming } from "../../patcher/dialogues/sceneDialogue.ts";
import { dialogueGamePath, USUAL_TALK } from "../../patcher/dialogues/usualTalk.ts";
import { OWN_DIALOGUE_ACTOR } from "../bananaGivers.ts";
import type { AddTalkingNpcOperation } from "../characterTypes.ts";
import { freeName } from "./freeNames.ts";
import { gameActorOf, nameMark } from "./modActorNames.ts";
import type { PatchRun } from "./patchRun.ts";
import { addPreloadLinesWith } from "./preloads.ts";

export interface OwnDialogue {
  /** What it does, for the report. */
  readonly what: "gives a banana" | "shows a scene";
  /** What the names of its files, and of its actors, are made from. */
  readonly mark: string;
  readonly name: string;
  readonly parameterFile: NpcParameterFile;
}

/** Makes the dialogue that a character needs. Null: it keeps the one that it has in the game. */
export function makeOwnDialogue(run: PatchRun, { givesBanana, scene = null }: AddTalkingNpcOperation, model: BymlHash): OwnDialogue | null {
  if (givesBanana) {
    return makeBananaDialogue(run, model);
  }
  return scene === null ? null : makeSceneDialogue(run, model, scene);
}

function makeBananaDialogue(run: PatchRun, model: BymlHash): OwnDialogue {
  refuseOwnDialogueActor(model, "it cannot give a banana this way");
  const mark = "banana-giver";
  const name = dialogueName(run, `KongradeGiveBanana${nameMark(run, mark)}`);
  const parameterName = parameterFileName(run, `KongradeBananaGiver${nameMark(run, mark)}`);
  addDialogueFile(run, {
    name,
    parameterName,
    refusal: "the banana givers' files need names of their own",
    gameModel: USUAL_TALK,
    make: () => makeBananaDialogueFile(run.source, name),
  });
  const data = makeBananaParameterFile(readBananaParameterModel(run.source), name);
  return addParameterFile(run, { what: "gives a banana", mark, name, parameterFile: { name: parameterName, data, model: BANANA_PARAMETER_MODEL } });
}

/** Each length of scene has its own dialogue, and so has a scene that plays once. */
function makeSceneDialogue(run: PatchRun, model: BymlHash, scene: SceneTiming): OwnDialogue {
  refuseOwnDialogueActor(model, "it cannot show a scene this way");
  const mark = `scene/${scene.waitFrames}${scene.playsOnce ? "/once" : ""}`;
  const name = dialogueName(run, `KongradeScene${nameMark(run, mark)}`);
  const parameterName = parameterFileName(run, `KongradeSceneNpc${nameMark(run, mark)}`);
  addDialogueFile(run, {
    name,
    parameterName,
    refusal: "a scene's files need names of their own",
    gameModel: USUAL_TALK,
    make: () => makeSceneDialogueFile(run.source, name, scene),
  });
  const data = makeSceneParameterFile(run.source, name);
  return addParameterFile(run, { what: "shows a scene", mark, name, parameterFile: { name: parameterName, data, model: SCENE_PARAMETER_MODEL } });
}

function dialogueName(run: PatchRun, name: string): string {
  return freeName(run, name, (tried) => [dialogueGamePath(tried)]);
}

function parameterFileName(run: PatchRun, name: string): string {
  return freeName(run, name, (tried) => [parameterFileGamePath(tried)]);
}

/** Some actors play their own dialogue, whatever their settings say: Grumpy is one. */
function refuseOwnDialogueActor(model: BymlHash, consequence: string): void {
  const gameActor = gameActorOf(model);
  const gameClass = model.entries.get("ParameterClassName");
  if (OWN_DIALOGUE_ACTOR.test(gameActor) || (typeof gameClass === "string" && OWN_DIALOGUE_ACTOR.test(gameClass))) {
    throw new Error(`"${gameActor}" plays its own dialogue whatever it is given (Grumpy): ${consequence}.`);
  }
}

interface DialogueToAdd {
  readonly name: string;
  readonly parameterName: string;
  /** The end of the refusal, when the game has a file of the same name. */
  readonly refusal: string;
  /**
   * The dialogue of the game that it is made from. Its room in the memory is computed from the one of this dialogue.
   */
  readonly gameModel: string;
  readonly make: () => Uint8Array;
}

function addDialogueFile(run: PatchRun, { name, parameterName, refusal, gameModel, make }: DialogueToAdd): void {
  const path = dialogueGamePath(name);
  const taken = [path, parameterFileGamePath(parameterName)].find((candidate) => run.source.has(candidate));
  if (taken !== undefined) {
    throw new Error(`the file "${taken}" already exists; ${refusal}.`);
  }
  if (!run.newFiles.has(path)) {
    run.newFiles.set(path, make());
    run.sizeTemplates.set(path, dialogueGamePath(gameModel));
  }
}

/** Adds the settings of the dialogue as a file. The game reads the copy that is in the pack of the actor. */
function addParameterFile(run: PatchRun, dialogue: OwnDialogue): OwnDialogue {
  run.newFiles.set(parameterFileGamePath(dialogue.parameterFile.name), dialogue.parameterFile.data);
  return dialogue;
}

/** Makes the game load the files of the dialogue in the scenarios that have the character. */
export function preloadDialogue(run: PatchRun, map: string, objectId: string, { name, parameterFile }: OwnDialogue): void {
  addPreloadLinesWith(run, map, objectId, [`Event/EventFlow/${name}.dev.bfevfl`, parameterFileGamePath(parameterFile.name)]);
}
