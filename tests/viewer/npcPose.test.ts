/**
 * Checks the pose of a character: the reading of an animation, the bones that it moves, and their picture. The last
 * tests read the miner monkeys of the game.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { curveValueAt } from "../../core/formats/bfres/animationCurves.ts";
import type { BfresBone, BfresSkeleton } from "../../core/formats/bfres/modelTypes.ts";
import { type BfresBonePose, bonePoseAt, readSkeletalAnimations } from "../../core/formats/bfres/skeletalAnimations.ts";
import { nsoDataSegment } from "../../core/formats/nsoProgram.ts";
import { findWaitLists } from "../../core/game/npcWaitLists.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { firstWaitAnimation, npcPose } from "../../editor/viewer/gameModels/npcPose.ts";
import type { NpcPoseData } from "../../editor/viewer/gameModels/npcPoseData.ts";
import { animationMotion, posedBones } from "../../editor/viewer/gameModels/skeletonMotion.ts";
import { projectBones } from "../../editor/viewer/screen/poseProjection.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { present } from "../support/present.ts";

/**
 * A BFRES file with one animation, "Sit", of 60 frames. Its turns are three angles. "Hip" turns and moves, and "Leg" is
 * stretched.
 */
function animationFile(): Uint8Array {
  const bytes = new Uint8Array(0x500);
  const view = new DataView(bytes.buffer);
  const offset = (at: number, value: number): void => view.setBigUint64(at, BigInt(value), true);
  const name = (at: number, value: string): void => {
    view.setUint16(at, value.length, true);
    bytes.set(new TextEncoder().encode(value), at + 2);
  };
  const floats = (at: number, values: number[]): void => values.forEach((value, index) => view.setFloat32(at + 4 * index, value, true));
  bytes.set(new TextEncoder().encode("FRES    "), 0);
  offset(0x58, 0x100);
  view.setUint16(0xe2, 1, true);
  bytes.set(new TextEncoder().encode("FSKA"), 0x100);
  view.setUint32(0x104, 0x1000, true);
  offset(0x108, 0x200);
  offset(0x128, 0x160);
  view.setUint32(0x140, 60, true);
  view.setUint16(0x14c, 2, true);
  name(0x200, "Sit");
  // Bone 1 is "Hip", with a turn then a move. Bone 2 is "Leg", with a stretch.
  offset(0x160, 0x210);
  offset(0x170, 0x300);
  view.setUint32(0x188, 0x10 | 0x20, true);
  offset(0x198, 0x220);
  offset(0x1a8, 0x340);
  view.setUint32(0x1c0, 0x08, true);
  name(0x210, "Hip");
  name(0x220, "Leg");
  floats(0x300, [0, Math.PI / 2, 0, 1, 0, 0.5, 0]);
  floats(0x340, [2, 2, 2]);
  // The curve of the height of "Hip" (target 20). Its keys are whole numbers of 16 bits, which go from 0.5 to 1. Its
  // frames are numbers of 8 bits, times 2: 0 and 60.
  offset(0x168, 0x380);
  bytes[0x160 + 0x2e] = 1;
  offset(0x380, 0x3c0);
  offset(0x388, 0x3d0);
  view.setUint16(0x390, 0x4c06, true);
  view.setUint16(0x392, 2, true);
  view.setUint32(0x394, 20, true);
  floats(0x3a0, [2, 0.001, 0.5]);
  bytes.set([0, 30], 0x3c0);
  floats(0x3d0, [0.0001, 0]);
  view.setUint16(0x3d8, 0, true);
  view.setUint16(0x3da, 0, true);
  view.setUint16(0x3dc, 500, true);
  view.setUint16(0x3de, 0, true);
  // The stretch of "Leg" along X goes from 2 at the frame 0 to 3 at the frame 10, with a slope of 0.1 at first. The
  // next curve is of an unknown kind, so it is left out.
  offset(0x1a0, 0x400);
  bytes[0x198 + 0x2e] = 2;
  offset(0x400, 0x470);
  offset(0x408, 0x480);
  view.setUint16(0x410, 0x4002, true);
  view.setUint16(0x412, 2, true);
  view.setUint32(0x414, 4, true);
  bytes.set([0, 10], 0x470);
  floats(0x480, [2, 0.1, 3, 0]);
  view.setUint16(0x440, 0x401a, true);
  return bytes;
}

test("the first frame of a file's skeletal animations: the values each bone has", () => {
  const [pose] = readSkeletalAnimations(animationFile());
  assert.equal(pose?.name, "Sit");
  assert.equal(pose?.frameCount, 60);
  assert.equal(pose?.rotation, "euler");
  const [hip, leg] = (pose?.bones ?? []).map(({ curves: _, ...firstFrame }) => firstFrame);
  assert.deepEqual(hip, { name: "Hip", scale: null, rotation: [0, Math.fround(Math.PI / 2), 0, 1], translation: [0, 0.5, 0] });
  assert.deepEqual(leg, { name: "Leg", scale: [2, 2, 2], rotation: null, translation: null });
});

function bone(name: string, parentIndex: number, translation: Vector3): BfresBone {
  return { name, parentIndex, smoothMatrixIndex: -1, rigidMatrixIndex: -1, scale: [1, 1, 1], rotation: [0, 0, 0, 1], translation };
}

const SKELETON: BfresSkeleton = {
  rotation: "euler",
  bones: [bone("Hip", -1, [0, 1, 0]), bone("Leg", 0, [0, 0, 1])],
  matrixToBone: [],
  smoothMatrixCount: 0,
};

const round = (values: readonly number[]): number[] => values.map((value) => Math.round(value * 1000) / 1000 + 0);

test("the curves: quantized keys with their slopes' scale, frames scaled, floats, and a kind not understood left out", () => {
  const [animation] = readSkeletalAnimations(animationFile());
  assert.equal(animation?.skippedCurves, 1);
  const hip = animation?.bones[0]?.curves[0];
  assert.deepEqual([...(hip?.frames ?? [])], [0, 60]);
  assert.deepEqual(round([...(hip?.values ?? [])]), [0.5, 1]);
  assert.equal(hip?.target, 20);
  // The curve is flat at its two ends. Halfway in time, it is halfway up.
  assert.equal(round([curveValueAt(present(hip), 30)])[0], 0.75);
  assert.equal(curveValueAt(present(hip), -5), hip?.values[0]);
  assert.equal(round([curveValueAt(present(hip), 99)])[0], 1);
  const leg = animation?.bones[1]?.curves[0];
  // The formula of Hermite: 0.5·2 + 0.125·10·0.1 + 0.5·3 − 0.125·10·0 = 2.625.
  assert.equal(round([curveValueAt(present(leg), 5)])[0], 2.625);
  const posed = bonePoseAt(present(present(animation).bones[0]), 30);
  assert.deepEqual(round(posed.translation ?? []), [0, 0.75, 0]);
  assert.deepEqual(posed.rotation, animation?.bones[0]?.rotation);
});

test("two keys at one frame make a jump", () => {
  const curve = { target: 16, frames: new Float32Array([0, 10, 10, 20]), values: new Float32Array([0, 0, 5, 5]), slopes: new Float32Array(4) };
  assert.equal(curveValueAt(curve, 9.99), 0);
  assert.equal(curveValueAt(curve, 10), 5);
  assert.equal(curveValueAt(curve, 15), 5);
});

test("the motion: one sample per frame, the first one the first frame", () => {
  const [animation] = readSkeletalAnimations(animationFile());
  const { motion, sampleCount, framesPerSample } = animationMotion(SKELETON, animation ?? null);
  assert.equal(sampleCount, 60);
  assert.equal(framesPerSample, 1);
  assert.equal(motion.length, 60 * 2 * 3);
  assert.deepEqual(round([...motion.subarray(0, 6)]), [0, 0.5, 0, 1, 0.5, 0]);
  // At frame 30, the hip is halfway up.
  assert.equal(round([motion[30 * 6 + 1] ?? 0])[0], 0.75);
  const still = animationMotion(SKELETON, null);
  assert.equal(still.sampleCount, 1);
});

test("the bones posed by an animation's first frame; the rest where it says nothing", () => {
  const rest = posedBones(SKELETON, null);
  assert.deepEqual(rest.map((posed) => round(posed.position)), [[0, 1, 0], [0, 1, 1]]);
  assert.deepEqual(rest.map((posed) => posed.parent), [-1, 0]);
  const [pose] = readSkeletalAnimations(animationFile());
  // The hip goes down to 0.5 and turns by a quarter around Y. The leg, which is 1 ahead of it, is then 1 along X.
  const sitting = posedBones(SKELETON, pose ?? null);
  assert.deepEqual(sitting.map((posed) => round(posed.position)), [[0, 0.5, 0], [1, 0.5, 0]]);
  assert.throws(() => posedBones({ ...SKELETON, rotation: "quaternion" }, pose ?? null), /euler angles/);
});

test("the wait shown first: neither a face's nor a start", () => {
  const known = new Set(["WaitTalkStart", "WaitTalk", "Facial_Talk"]);
  assert.equal(firstWaitAnimation(["Facial_Talk", "WaitTalkStart", "WaitTalk"], known), "WaitTalk");
  assert.equal(firstWaitAnimation(["WaitTalkStart"], known), "WaitTalkStart");
  assert.equal(firstWaitAnimation(["Missing"], known), null);
});

test("the picture: a bone seen from the front is drawn above another one higher up", () => {
  const bones = [
    { name: "Foot", parent: -1, position: [0, 0, 0] as const },
    { name: "Head", parent: 0, position: [0, 2, 0] as const },
  ];
  const [foot, head] = projectBones(bones, 0);
  assert.ok((head?.y ?? 0) < (foot?.y ?? 0));
  // After a quarter turn, a bone that was on X is in front, so it is nearer.
  const [side] = projectBones([{ name: "Hand", parent: -1, position: [1, 0, 0] }], Math.PI / 2);
  assert.ok((side?.depth ?? 0) > 0.9);
});

testsOnGame("the poses of the characters of the game", ({ romfs, installFolder }) => {
  const lists = findWaitLists(nsoDataSegment(readFileSync(join(installFolder, "exefs", "main"))));

  /** The miner monkey of the game, in one of its waits. */
  const minerIn = (waitAnim: number, animation: string | null = null): NpcPoseData =>
    npcPose(romfs, { actor: "Npc2AnimalTalkerMonkeyMiner", waitAnim, animation }, () => lists);

  test("the waits of the miner monkey: its list, its commands and the pose shown", () => {
    const talking = minerIn(4);
    assert.deepEqual([talking.model, talking.waitCommand, talking.waitList?.[4], talking.shown], ["MonkeyMiner", "WaitTalk", "WaitTalk", "WaitTalkMiner"]);
    assert.ok(talking.waitAnimations.includes("WaitTalkMiner"), talking.waitAnimations.join(", "));
    assert.equal(talking.bones.length, 149);
    assert.ok(talking.animations.length >= 100, `${talking.animations.length} animations`);
    const sitting = minerIn(7);
    assert.deepEqual([sitting.waitCommand, sitting.shown], ["WaitSitting", "WaitSitting"]);
    const heightOfRoot = (pose: NpcPoseData): number => present(pose.bones.find(({ name }) => name === "Skl_Root")).position[1];
    assert.ok(heightOfRoot(sitting) < heightOfRoot(talking) - 0.3, "seated, its root is lower");
    assert.equal(minerIn(7, "WaitDig").shown, "WaitDig");
  });

  test("a wait is played: it starts with the pose shown, and the bones move", () => {
    const { sampleCount, motion, bones } = minerIn(7);
    assert.equal(sampleCount, 480);
    const frameAt = (sample: number): number[] => [...motion.subarray(sample * bones.length * 3, (sample + 1) * bones.length * 3)];
    const [first, middle] = [frameAt(0), frameAt(240)];
    assert.deepEqual(round(first.slice(0, 3)), round(present(bones[0]).position));
    const moved = Math.max(...first.map((value, index) => Math.abs((middle[index] ?? 0) - value)));
    assert.ok(moved > 0.01 && moved < 3, `the bones moved by ${moved} m`);
  });

  test("the monkeys' animation file: its curves start where their bones do, and almost none is left out", () => {
    const animations = readSkeletalAnimations(romfs.readFile("Model/MonkeyAnimation.anim.bfres.zs"));
    assert.equal(animations.reduce((sum, { skippedCurves }) => sum + skippedCurves, 0), 0);
    const gaps = animations.flatMap(({ bones }) => bones.flatMap((bone) =>
      bone.curves.map((curve) => Math.abs(curveValueAt(curve, 0) - baseOfCurve(bone, curve.target)))));
    assert.ok(gaps.length > 25000, `${gaps.length} curves`);
    // A full turn more or less is the same angle.
    const atBase = gaps.filter((gap) => gap < 2e-3 || Math.abs(gap - 2 * Math.PI) < 2e-3).length;
    assert.ok(atBase / gaps.length > 0.98, `${atBase} of ${gaps.length} start at the base of their bone`);
  });

  test("the zebra's graph is the one its actor names, not its model's", () => {
    const zebra = npcPose(romfs, { actor: "Npc2AnimalTalkerZebra", waitAnim: 3, animation: null }, () => lists);
    assert.equal(zebra.waitCommand, "WaitSitting");
    assert.equal(zebra.note, null);
  });

  test("an NPC no list fits, and an actor the game lacks, say why", () => {
    const voxel = npcPose(romfs, { actor: "Npc2VoxelTalkerDefault", waitAnim: 0, animation: null }, () => lists);
    assert.match(voxel.note ?? "", /No list of waits/);
    assert.match(npcPose(romfs, { actor: "NoSuchActor", waitAnim: null, animation: null }, () => null).note ?? "", /no actor/);
  });
});

/**
 * Where a curve starts from: the number of the bone that it moves. The file writes the place of this number, in bytes.
 */
function baseOfCurve({ scale, translation, rotation }: BfresBonePose, target: number): number {
  const [numbers, start] = target < 16 ? [scale, 4] : target < 32 ? [translation, 16] : [rotation, 32];
  return numbers?.[(target - start) / 4] ?? NaN;
}
