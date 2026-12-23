/**
 * An NPC's skeleton, posed as one of its animations starts, for the Properties of a selected NPC.
 *
 * Where it comes from (read in the game's files, 2026-12-04):
 * - the skeleton: the model the actor shows ("Model/<model>.<model>.bfres.zs", see objectModels.ts);
 * - the animations: the model setting's "AnimArc3" names archives ("Work/ActorData/Model/Npc/MonkeyAnimation/
 *   workspace.pp__ModelProject.gyml"): the folder before "workspace" is a file "Model/<name>.anim.bfres.zs" holding
 *   the skeletal animations shared by a kind of NPC (the monkeys': 116); the model's own "Model/<model>.anim.bfres.zs"
 *   comes too when it has some;
 * - the wait it plays: its row's "WaitAnim", a place in the game's list of waits for its kind (core/game/npcWaitLists.ts),
 *   a command of its animation graph (core/formats/asb.ts), which leads to animations (WaitTalk: WaitTalkMinerStart,
 *   WaitTalkMiner…); the actor setting's "Components.AS" names the graph ("Work/AS/Root/ZebraA.root.as": the file
 *   "AS/ZebraA.root.asb.zs"; the zebra's model is ZebraIce).
 *
 * Only the first frame of an animation is known (core/formats/bfres.ts, `readSkeletalAnimationPoses`): the pose is
 * that frame, the animation is not played.
 */

import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { readAsb } from "../../core/formats/asb.ts";
import { bonePoseAt, readBfres, readSkeletalAnimations, type BfresAnimationPose, type BfresSkeletalAnimation, type BfresSkeleton } from "../../core/formats/bfres.ts";
import { boneWorldMatrices } from "../../core/formats/bfresSkeleton.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import type { BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { waitListFor } from "../../core/game/npcWaitLists.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import type { NpcPoseBone, NpcPoseData } from "./npcPoseData.ts";
import { modelNameInPack, modelPath } from "./objectModels.ts";

const WORK_PATH = /^Work\/(.+)\.gyml$/;
const ARCHIVE_FOLDER = /\/([0-9A-Za-z_]+)\/[^/]+$/;
const GRAPH_PATH = /^Work\/AS\/(?:.+\/)?([0-9A-Za-z_]+)\.root\.as$/;
const MAX_PARENT_STEPS = 8;
/** The most samples of an animation sent to the window (a longer one is sampled less often). */
const MAX_SAMPLES = 1200;

export type { NpcPoseBone, NpcPoseData } from "./npcPoseData.ts";

/** A value inside a setting (undefined when the setting or the value is missing). */
function valueAt(setting: BymlValue | null | undefined, path: readonly string[]): BymlValue | undefined {
  return setting === null || setting === undefined ? undefined : getAtPath(setting, path);
}

function memberOf(path: BymlValue | undefined): string | undefined {
  const match = typeof path === "string" ? WORK_PATH.exec(path) : null;
  return match?.[1] === undefined ? undefined : `${match[1]}.bgyml`;
}

/** The animation archives ("AnimArc3") the model setting of an actor names, as file names; from its pack's files. */
export function animationArchivesInPack(files: ReadonlyMap<string, Uint8Array>, actor: string): string[] {
  let member: string | undefined = `Actor/${actor}.al__Actor__ActorParam.bgyml`;
  let modelSetting: string | undefined;
  for (let step = 0; step < MAX_PARENT_STEPS && member !== undefined && modelSetting === undefined; step++) {
    const data = files.get(member);
    const setting = data === undefined ? undefined : readByml(data).root;
    modelSetting = memberOf(valueAt(setting, ["Components", "Model"]));
    member = modelSetting === undefined ? memberOf(valueAt(setting, ["$parent"])) : undefined;
  }
  const names: string[] = [];
  for (let step = 0; step < MAX_PARENT_STEPS && modelSetting !== undefined; step++) {
    const data = files.get(modelSetting);
    const setting = data === undefined ? undefined : readByml(data).root;
    const archives = valueAt(setting, ["AnimArc3"]);
    if (typeof archives === "object" && archives !== null && "kind" in archives && archives.kind === "array") {
      for (const archive of archives.items) {
        const path = getAtPath(archive, ["ArchivePath"]);
        const folder = typeof path === "string" ? ARCHIVE_FOLDER.exec(path)?.[1] : undefined;
        if (folder !== undefined && !names.includes(folder)) {
          names.push(folder);
        }
      }
      return names;
    }
    modelSetting = memberOf(valueAt(setting, ["$parent"]));
  }
  return names;
}

/** The animation graph an actor's setting names ("Components.AS"), as a game path, or null; from its pack's files. */
export function animationGraphInPack(files: ReadonlyMap<string, Uint8Array>, actor: string): string | null {
  let member: string | undefined = `Actor/${actor}.al__Actor__ActorParam.bgyml`;
  for (let step = 0; step < MAX_PARENT_STEPS && member !== undefined; step++) {
    const data = files.get(member);
    const setting = data === undefined ? undefined : readByml(data).root;
    const graph = valueAt(setting, ["Components", "AS"]);
    const name = typeof graph === "string" ? GRAPH_PATH.exec(graph)?.[1] : undefined;
    if (name !== undefined) {
      return `AS/${name}.root.asb.zs`;
    }
    member = memberOf(valueAt(setting, ["$parent"]));
  }
  return null;
}

/** The animation to show at first: the wait's first that is neither a face's nor a start, else its first. */
export function firstWaitAnimation(waitAnimations: readonly string[], known: ReadonlySet<string>): string | null {
  const body = waitAnimations.filter((name) => known.has(name) && !name.startsWith("Facial_"));
  return body.find((name) => !name.endsWith("Start")) ?? body[0] ?? null;
}

/** The bones of a skeleton, each where `animation` puts it at its first frame (the skeleton's rest where it says nothing). */
export function posedBones(skeleton: BfresSkeleton, animation: BfresAnimationPose | null): NpcPoseBone[] {
  const byName = new Map((animation?.bones ?? []).map((bone) => [bone.name, bone]));
  if (animation !== null && animation.rotation !== skeleton.rotation) {
    throw new Error(`The animation "${animation.name}" turns its bones with ${animation.rotation} angles, its skeleton with ${skeleton.rotation} ones.`);
  }
  const bones = skeleton.bones.map((bone) => {
    const posed = byName.get(bone.name);
    return posed === undefined
      ? bone
      : { ...bone, scale: posed.scale ?? bone.scale, rotation: posed.rotation ?? bone.rotation, translation: posed.translation ?? bone.translation };
  });
  const worlds = boneWorldMatrices({ ...skeleton, bones });
  return bones.map((bone, index) => {
    const world = worlds[index];
    return { name: bone.name, parent: bone.parentIndex, position: [world?.[12] ?? 0, world?.[13] ?? 0, world?.[14] ?? 0] };
  });
}

/** The bones' positions over an animation (see `NpcPoseData.motion`). */
export function animationMotion(skeleton: BfresSkeleton, animation: BfresSkeletalAnimation | null): { motion: Float32Array; sampleCount: number; framesPerSample: number } {
  const frames = animation === null ? 1 : Math.max(1, animation.frameCount);
  const sampleCount = Math.min(frames, MAX_SAMPLES);
  const framesPerSample = frames / sampleCount;
  const count = skeleton.bones.length;
  const motion = new Float32Array(sampleCount * count * 3);
  for (let sample = 0; sample < sampleCount; sample++) {
    const frame = sample * framesPerSample;
    const pose = animation === null ? null : { ...animation, bones: animation.bones.map((bone) => bonePoseAt(bone, frame)) };
    posedBones(skeleton, pose).forEach((bone, index) => motion.set(bone.position, (sample * count + index) * 3));
  }
  return { motion, sampleCount, framesPerSample };
}

/**
 * An NPC's skeleton posed as `animation` starts (null: the wait its row gives, else its rest). `waitLists` gives the
 * game's lists of waits (read once from its program), or null when they cannot be read.
 */
export function npcPose(
  source: GameFileSource,
  actor: string,
  waitAnim: number | null,
  animation: string | null,
  waitLists: (() => readonly (readonly string[])[]) | null,
): NpcPoseData {
  const empty = {
    actor,
    animationFiles: [],
    waitAnim,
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
  };
  const packPath = `Pack/Actor/${actor}.pack.zs`;
  if (!source.has(packPath)) {
    return { ...empty, model: null, note: `The game has no actor "${actor}".` };
  }
  const files = readSarc(source.readFile(packPath)).files;
  const model = modelNameInPack(files, actor);
  if (model === null || !source.has(modelPath(model))) {
    return { ...empty, model, note: "This actor shows no model with a skeleton." };
  }
  const skeleton = readBfres(source.readFile(modelPath(model))).models[0]?.skeleton;
  if (skeleton === undefined) {
    return { ...empty, model, note: "Its model has no skeleton." };
  }
  const animationFiles = [...animationArchivesInPack(files, actor), model]
    .map((name) => `Model/${name}.anim.bfres.zs`)
    .filter((path, index, all) => all.indexOf(path) === index && source.has(path));
  const poses = new Map<string, BfresSkeletalAnimation>();
  for (const path of animationFiles) {
    for (const pose of readSkeletalAnimations(source.readFile(path))) {
      if (!poses.has(pose.name)) {
        poses.set(pose.name, pose);
      }
    }
  }
  const notes: string[] = [];
  let waitCommand: string | null = null;
  let waitList: readonly string[] | null = null;
  let waitAnimations: string[] = [];
  const graphPath = animationGraphInPack(files, actor);
  if (waitAnim !== null && (graphPath === null || !source.has(graphPath))) {
    notes.push("Its animation graph was not found: the wait its row gives is not known.");
  } else if (waitAnim !== null && graphPath !== null) {
    const graph = readAsb(source.readFile(graphPath));
    const lists = waitLists?.() ?? null;
    const list = lists === null ? null : waitListFor(lists, graph.commands);
    waitList = list;
    waitCommand = list?.[waitAnim] ?? null;
    if (lists === null) {
      notes.push("The game's lists of waits could not be read.");
    } else if (list === null) {
      notes.push("No list of waits of the game fits this NPC.");
    } else if (waitCommand === null) {
      notes.push(`Its list of waits has no place ${waitAnim}.`);
    }
    waitAnimations = waitCommand === null ? [] : graph.animationsOf(waitCommand);
  }
  const known = new Set(poses.keys());
  const wanted = animation ?? firstWaitAnimation(waitAnimations, known) ?? (known.has("Wait") ? "Wait" : null);
  const shown = wanted !== null && known.has(wanted) ? wanted : null;
  if (poses.size === 0) {
    notes.push("No skeletal animation was found for it: its skeleton at rest.");
  }
  const pose = shown === null ? null : (poses.get(shown) ?? null);
  return {
    actor,
    model,
    animationFiles,
    waitAnim,
    waitList,
    waitCommand,
    waitAnimations: waitAnimations.filter((name) => known.has(name)),
    animations: [...known].sort((a, b) => a.localeCompare(b)),
    shown,
    frameCount: pose?.frameCount ?? null,
    bones: posedBones(skeleton, pose),
    ...animationMotion(skeleton, pose),
    note: notes.length > 0 ? notes.join(" ") : null,
  };
}
