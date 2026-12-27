/**
 * Finds the animations of a character of the game, and the ones that it plays while it waits.
 *
 * The characters of a same kind share their animations. The settings of the model name the archives of these
 * animations, in "AnimArc3". A model can also have animations of its own.
 *
 * The game does not ask for an animation by its name. It asks for a command, such as "WaitTalk", and the animation
 * graph of the character (`core/formats/asb.ts`)
 * says which animations to play.
 */

import { type AsbGraph, readAsb } from "../../../core/formats/asb.ts";
import { type BfresSkeletalAnimation, readSkeletalAnimations } from "../../../core/formats/bfres/skeletalAnimations.ts";
import { fieldOf, itemsOf } from "../../../core/formats/byml/bymlEdits.ts";
import { isBymlArray } from "../../../core/formats/byml/bymlTypes.ts";
import { waitListFor } from "../../../core/game/npcWaitLists.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import type { ArchiveFiles } from "../../../core/voxel/materials/materialFiles.ts";
import { componentFile, findComponent, findInParents } from "./actorSettings.ts";
import { animationPath } from "./hiddenBones.ts";
import type { NpcPoseData } from "./npcPoseData.ts";

/** "Work/ActorData/Model/Npc/MonkeyAnimation/workspace.pp__ModelProject.gyml" is the archive "MonkeyAnimation". */
const ARCHIVE_FOLDER = /\/([0-9A-Za-z_]+)\/[^/]+$/;
/** "Work/AS/Root/ZebraA.root.as" is the graph "ZebraA". */
const GRAPH_NAME = /^Work\/AS\/(?:.+\/)?([0-9A-Za-z_]+)\.root\.as$/;

/** The lists of what the characters do while they wait (`core/game/npcWaitLists.ts`). */
export type WaitLists = readonly (readonly string[])[];

/** The files of the game that have the animations of a character. */
export function animationFilesOf(source: GameFileSource, files: ArchiveFiles, actor: string, model: string): string[] {
  const paths = [...sharedArchives(files, actor), model].map(animationPath);
  return [...new Set(paths)].filter((path) => source.has(path));
}

function sharedArchives(files: ArchiveFiles, actor: string): string[] {
  const archives = findInParents(files, componentFile(files, actor, "Model"), (settings) => {
    const list = fieldOf(settings, "AnimArc3");
    return isBymlArray(list) ? list : null;
  });
  return itemsOf(archives ?? undefined).flatMap((archive) => {
    const path = fieldOf(archive, "ArchivePath");
    return typeof path === "string" ? (ARCHIVE_FOLDER.exec(path)?.[1] ?? []) : [];
  });
}

/** The animations of these files, by name. When two files have the same name, it is the one of the first file. */
export function readAnimations(source: GameFileSource, paths: readonly string[]): Map<string, BfresSkeletalAnimation> {
  const animations = paths.flatMap((path) => readSkeletalAnimations(source.readFile(path)));
  return new Map(animations.reverse().map((animation) => [animation.name, animation]));
}

/** What a character does while it waits. `note` says what could not be found. */
export type NpcWait = Pick<NpcPoseData, "waitList" | "waitCommand" | "waitAnimations" | "note">;

const UNKNOWN_WAIT: NpcWait = { waitList: null, waitCommand: null, waitAnimations: [], note: null };

/**
 * `waitAnim` is what the map says, and null when it says nothing. `waitLists` is null when the program of the game
 * could not be read.
 */
export function readNpcWait(source: GameFileSource, files: ArchiveFiles, actor: string, waitAnim: number | null, waitLists: () => WaitLists | null): NpcWait {
  if (waitAnim === null) {
    return UNKNOWN_WAIT;
  }
  const graph = readAnimationGraph(source, files, actor);
  if (graph === null) {
    return { ...UNKNOWN_WAIT, note: "Its animation graph was not found: the wait its row gives is not known." };
  }
  const lists = waitLists();
  if (lists === null) {
    return { ...UNKNOWN_WAIT, note: "The game's lists of waits could not be read." };
  }
  const waitList = waitListFor(lists, graph.commands);
  if (waitList === null) {
    return { ...UNKNOWN_WAIT, note: "No list of waits of the game fits this NPC." };
  }
  const waitCommand = waitList[waitAnim];
  return waitCommand === undefined
    ? { ...UNKNOWN_WAIT, waitList, note: `Its list of waits has no place ${waitAnim}.` }
    : { waitList, waitCommand, waitAnimations: graph.animationsOf(waitCommand), note: null };
}

/** Null: the settings of the actor name no graph, or the game does not have it. */
function readAnimationGraph(source: GameFileSource, files: ArchiveFiles, actor: string): AsbGraph | null {
  const name = findComponent(files, actor, "AS", (graph) => (typeof graph === "string" ? (GRAPH_NAME.exec(graph)?.[1] ?? null) : null));
  const path = `AS/${name}.root.asb.zs`;
  return name !== null && source.has(path) ? readAsb(source.readFile(path)) : null;
}
