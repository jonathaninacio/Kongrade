/**
 * An NPC's pose: the first frame of the skeletal animations of a BFRES file (core/formats/bfres.ts) on a file made by
 * hand, the bones moved by it (editor/viewer/npcPose.ts), the picture's projection, and,
 * with the user's game, the miner monkeys' waits.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bonePoseAt, curveValueAt, readSkeletalAnimationPoses, readSkeletalAnimations, type BfresBone, type BfresSkeleton } from "../../core/formats/bfres.ts";
import { findGameInstallFolder } from "../../core/game/gameInstallation.ts";
import { findWaitLists, nsoDataSegment } from "../../core/game/npcWaitLists.ts";
import { animationMotion, firstWaitAnimation, npcPose, posedBones } from "../../editor/viewer/npcPose.ts";
import { projectBones } from "../../editor/viewer/poseProjection.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

/** A BFRES file with one euler animation "Sit" (60 frames): "Hip" turned and moved, "Leg" scaled. */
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
  // Bone 1: "Hip", a rotation then a translation; bone 2: "Leg", a scale.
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
  // Curves. "Hip": its height (target 20), quantized: 16-bit keys, 8-bit frames times 2 (0, 60), from 0.5 to 1.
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
  // "Leg": its scale X (target 4) in floats, frames 0 and 10, 2 then 3, a slope of 0.1 at first; then a curve of a
  // kind not understood (bits 4-6), left out.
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
  const [pose] = readSkeletalAnimationPoses(animationFile());
  assert.equal(pose?.name, "Sit");
  assert.equal(pose?.frameCount, 60);
  assert.equal(pose?.rotation, "euler");
  assert.deepEqual(pose?.bones[0], { name: "Hip", scale: null, rotation: [0, Math.fround(Math.PI / 2), 0, 1], translation: [0, 0.5, 0] });
  assert.deepEqual(pose?.bones[1], { name: "Leg", scale: [2, 2, 2], rotation: null, translation: null });
});

function bone(name: string, parentIndex: number, translation: [number, number, number]): BfresBone {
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
  // Flat at both ends: half way, half way up.
  assert.equal(round([curveValueAt(hip!, 30)])[0], 0.75);
  assert.equal(curveValueAt(hip!, -5), hip?.values[0]);
  assert.equal(round([curveValueAt(hip!, 99)])[0], 1);
  const leg = animation?.bones[1]?.curves[0];
  // Hermite: 0.5·2 + 0.125·10·0.1 + 0.5·3 − 0.125·10·0 = 2.625.
  assert.equal(round([curveValueAt(leg!, 5)])[0], 2.625);
  const posed = bonePoseAt(animation!.bones[0]!, 30);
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
  // Frame 30: the hip half way up.
  assert.equal(round([motion[30 * 6 + 1] ?? 0])[0], 0.75);
  const still = animationMotion(SKELETON, null);
  assert.equal(still.sampleCount, 1);
});

test("the bones posed by an animation's first frame; the rest where it says nothing", () => {
  const rest = posedBones(SKELETON, null);
  assert.deepEqual(rest.map((posed) => round(posed.position)), [[0, 1, 0], [0, 1, 1]]);
  assert.deepEqual(rest.map((posed) => posed.parent), [-1, 0]);
  const [pose] = readSkeletalAnimationPoses(animationFile());
  // The hip comes down to 0.5 and turns a quarter around Y: the leg, 1 forward, goes 1 along X.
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
  // Turned a quarter, a bone on X comes to the front (nearer).
  const [side] = projectBones([{ name: "Hand", parent: -1, position: [1, 0, 0] }], Math.PI / 2);
  assert.ok((side?.depth ?? 0) > 0.9);
});

const configured = openConfiguredRomfs();
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
if ("skipReason" in configured) {
  test("the miner monkeys' waits in the game", { skip: configured.skipReason }, () => {});
} else {
  const folder = findGameInstallFolder(projectRoot, process.env) ?? "";
  const lists = findWaitLists(nsoDataSegment(readFileSync(join(folder, "exefs", "main"))));

  test("the miner monkeys' waits in the game: their list, its commands and the pose shown", () => {
    const actor = "Npc2AnimalTalkerMonkeyMiner";
    const talking = npcPose(configured.romfs, actor, 4, null, () => lists);
    assert.equal(talking.model, "MonkeyMiner");
    assert.equal(talking.waitCommand, "WaitTalk");
    assert.ok(talking.waitAnimations.includes("WaitTalkMiner"), talking.waitAnimations.join(", "));
    assert.equal(talking.shown, "WaitTalkMiner");
    assert.equal(talking.bones.length, 149);
    assert.ok(talking.animations.length >= 100, `${talking.animations.length} animations`);
    const sitting = npcPose(configured.romfs, actor, 7, null, () => lists);
    assert.equal(sitting.waitCommand, "WaitSitting");
    assert.equal(sitting.shown, "WaitSitting");
    // Seated, its root is lower than standing.
    const root = (pose: typeof talking): number => pose.bones.find((posed) => posed.name === "Skl_Root")?.position[1] ?? 0;
    assert.ok(root(sitting) < root(talking) - 0.3, `${root(sitting)} / ${root(talking)}`);
    const chosen = npcPose(configured.romfs, actor, 7, "WaitDig", () => lists);
    assert.equal(chosen.shown, "WaitDig");
    assert.equal(talking.waitList?.[4], "WaitTalk");
    // Played: its 480 frames, the first one its first pose, and the bones move.
    assert.equal(sitting.sampleCount, 480);
    assert.deepEqual(round([...sitting.motion.subarray(0, 3)]), round(sitting.bones[0]?.position ?? []));
    let moved = 0;
    for (let at = 0; at < 149 * 3; at++) {
      moved = Math.max(moved, Math.abs((sitting.motion[240 * 149 * 3 + at] ?? 0) - (sitting.motion[at] ?? 0)));
    }
    assert.ok(moved > 0.01 && moved < 3, `the bones moved by ${moved} m`);
  });

  test("the monkeys' animation file: its curves start where their bones do, and almost none is left out", () => {
    let curves = 0;
    let atBase = 0;
    let skipped = 0;
    for (const animation of readSkeletalAnimations(configured.romfs.readFile("Model/MonkeyAnimation.anim.bfres.zs"))) {
      skipped += animation.skippedCurves;
      for (const bone of animation.bones) {
        for (const curve of bone.curves) {
          const part = curve.target < 16 ? bone.scale : curve.target < 32 ? bone.translation : bone.rotation;
          const index = (curve.target - (curve.target < 16 ? 4 : curve.target < 32 ? 16 : 32)) / 4;
          const gap = Math.abs(curveValueAt(curve, 0) - (part?.[index] ?? NaN));
          curves++;
          atBase += gap < 2e-3 || Math.abs(gap - 2 * Math.PI) < 2e-3 ? 1 : 0;
        }
      }
    }
    assert.ok(curves > 25000, `${curves} curves`);
    assert.equal(skipped, 0);
    assert.ok(atBase / curves > 0.98, `${atBase} of ${curves} start at their bone's base`);
  });

  test("the zebra's graph is the one its actor names, not its model's", () => {
    const zebra = npcPose(configured.romfs, "Npc2AnimalTalkerZebra", 3, null, () => lists);
    assert.equal(zebra.waitCommand, "WaitSitting");
    assert.equal(zebra.note, null);
  });

  test("an NPC no list fits, and an actor the game lacks, say why", () => {
    const voxel = npcPose(configured.romfs, "Npc2VoxelTalkerDefault", 0, null, () => lists);
    assert.match(voxel.note ?? "", /No list of waits/);
    assert.match(npcPose(configured.romfs, "NoSuchActor", null, null, null).note ?? "", /no actor/);
  });
}
