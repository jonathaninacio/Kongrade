/**
 * Reads the skeleton of a character of the game during one of its animations. The Properties of a character show it.
 */

import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { modelNameOf, readActorPack } from "./actorSettings.ts";
import { modelPath, readGameModel } from "./buildObjectModel.ts";
import { animationFilesOf, type NpcWait, readAnimations, readNpcWait, type WaitLists } from "./npcAnimations.ts";
import type { NpcPoseData } from "./npcPoseData.ts";
import { animationMotion, posedBones } from "./skeletonMotion.ts";

export interface PoseRequest {
  readonly actor: string;
  /** What the map says that the character does while it waits. Null: the map says nothing. */
  readonly waitAnim: number | null;
  /** The animation to show. Null: the one that the character has while it waits, or its rest. */
  readonly animation: string | null;
}

/** The animation of a character that has nothing to do. */
const USUAL_ANIMATION = "Wait";

/** `waitLists` gives the lists of the program of the game. It gives null when they cannot be read. */
export function npcPose(source: GameFileSource, { actor, waitAnim, animation }: PoseRequest, waitLists: () => WaitLists | null): NpcPoseData {
  const nothingToShow = (model: string | null, note: string): NpcPoseData => ({ ...NO_POSE, actor, waitAnim, model, note });
  const files = readActorPack(source, actor);
  if (files === null) {
    return nothingToShow(null, `The game has no actor "${actor}".`);
  }
  const model = modelNameOf(files, actor);
  if (model === null || !source.has(modelPath(model))) {
    return nothingToShow(model, "This actor shows no model with a skeleton.");
  }
  const skeleton = readGameModel(source, model)?.skeleton;
  if (skeleton === undefined) {
    return nothingToShow(model, "Its model has no skeleton.");
  }
  const animationFiles = animationFilesOf(source, files, actor, model);
  const animations = readAnimations(source, animationFiles);
  const known = new Set(animations.keys());
  const wait = readNpcWait(source, files, actor, waitAnim, waitLists);
  const wanted = animation ?? firstWaitAnimation(wait.waitAnimations, known) ?? USUAL_ANIMATION;
  const shown = animations.get(wanted) ?? null;
  return {
    actor,
    model,
    animationFiles,
    waitAnim,
    ...wait,
    waitAnimations: wait.waitAnimations.filter((name) => known.has(name)),
    animations: [...known].sort((a, b) => a.localeCompare(b)),
    shown: shown?.name ?? null,
    frameCount: shown?.frameCount ?? null,
    bones: posedBones(skeleton, shown),
    ...animationMotion(skeleton, shown),
    note: noteOf(wait, known),
  };
}

const NO_POSE = {
  animationFiles: [],
  waitList: null,
  waitCommand: null,
  waitAnimations: [],
  animations: [],
  shown: null,
  frameCount: null,
  bones: [],
  motion: new Float32Array(0),
  sampleCount: 0,
  framesPerSample: 1,
} as const;

function noteOf({ note }: NpcWait, animations: ReadonlySet<string>): string | null {
  const notes = [note, animations.size === 0 ? "No skeletal animation was found for it: its skeleton at rest." : null].filter((text) => text !== null);
  return notes.length > 0 ? notes.join(" ") : null;
}

/**
 * The animation that shows best what a character does while it waits. It is not one of its face, and it is not the
 * start of a movement when there is another one. `known` has the animations that the character has.
 */
export function firstWaitAnimation(waitAnimations: readonly string[], known: ReadonlySet<string>): string | null {
  const ofBody = waitAnimations.filter((name) => known.has(name) && !name.startsWith("Facial_"));
  return ofBody.find((name) => !name.endsWith("Start")) ?? ofBody[0] ?? null;
}
