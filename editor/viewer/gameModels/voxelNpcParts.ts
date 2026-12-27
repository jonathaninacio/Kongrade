/**
 * Finds what a character made of voxels has on its body: its eyes, its legs, and what it wears or holds, such as a mane
 * or a spear.
 *
 * Each of these parts is an actor of its own. The pack of the character names them, and can say the joint of the
 * skeleton that holds each one.
 */

import { fieldOf } from "../../../core/formats/byml/bymlEdits.ts";
import { isBymlArray } from "../../../core/formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import type { ArchiveFiles } from "../../../core/voxel/materials/materialFiles.ts";
import { componentFile, findInParents } from "./actorSettings.ts";
import { readGameModel } from "./buildObjectModel.ts";
import { hiddenBonesAtRest } from "./hiddenBones.ts";
import { DEFAULT_SHAPE } from "./voxelNpcBody.ts";

export interface NpcPart {
  readonly actor: string;
  /** Null: the pack does not say it. */
  readonly joint: string | null;
}

/** The skeleton gives other names than the packs to these shapes. */
const SHAPES_IN_SKELETON: ReadonlyMap<string, string> = new Map([
  ["ArrowLeft", "Arrow_L"],
  ["ArrowRight", "Arrow_R"],
]);
/** The joints of the parts that have none in the packs. The two guards hold their spear on a different side. */
const JOINTS_WITHOUT_SETTING: ReadonlyMap<string, (shape: string) => string> = new Map<string, (shape: string) => string>([
  ["VoxelNPCSpear", (shape) => (shape === "GatekeeperR" ? "SpearR_Default" : "SpearL_Default")],
  ["VoxelNPCConciergeParts", () => "Parts_Concierge"],
  ["VoxelNPCConciergeMoustache", () => "Parts_Moustache"],
]);
const EYES = "EyeCenter";
const LEGS = "LegCenter";

/**
 * The bones of the eyelids have a number, such as "Eyelid03". Each one is another look of the eyes, and "01" is the one
 * at rest.
 */
const EYELID = /Eyelids?(\d\d)$/;
const EYELID_AT_REST = "01";
/** A flower with eyes. It is closed at rest, so its petals and its eyes are hidden. */
const CLOSED_FLOWER = { model: "VoxelNPCSunbathFlower", hidden: ["Flower", "Pg_Eyelids01"] } as const;

export function partsOfNpc(files: ArchiveFiles, actor: string): NpcPart[] {
  const parts = findInParents(files, componentFile(files, actor, "SubActor"), (settings) => {
    const list = fieldOf(settings, "CreatorList");
    return isBymlArray(list) ? list.items : null;
  });
  return (parts ?? []).flatMap((part) => {
    const name = fieldOf(part, "ArchiveName");
    const joint = fieldOf(fieldOf(part, "FixInfo"), "JointName");
    return typeof name === "string" && name !== "" ? [{ actor: name, joint: typeof joint === "string" && joint !== "" ? joint : null }] : [];
  });
}

/** The joints where the body of a shape can be, the best one first. */
export function jointsOfBody(shape: string): string[] {
  return [`Spine_${shapeInSkeleton(shape)}`, `Spine_${DEFAULT_SHAPE}`, "Spine_1"];
}

/** The joints where a part can be, the best one first. */
export function jointsOfPart({ actor, joint }: NpcPart, shape: string): string[] {
  if (actor.endsWith(EYES)) {
    // The skeleton has a joint for the eyes of each shape. A pack that only says "EyeCenter" means the one of its own
    // shape.
    return [...(joint === null || joint === EYES ? [] : [joint]), `${EYES}_${shapeInSkeleton(shape)}`, `${EYES}_${DEFAULT_SHAPE}`, EYES];
  }
  if (actor.endsWith(LEGS)) {
    // The model of the legs already has its feet on the ground, so it goes where the character stands.
    return ["Root"];
  }
  const usual = joint ?? JOINTS_WITHOUT_SETTING.get(actor)?.(shape);
  return usual === undefined ? [] : [usual];
}

function shapeInSkeleton(shape: string): string {
  return SHAPES_IN_SKELETON.get(shape) ?? shape;
}

/**
 * The bones of a part that are hidden at rest. When its animations do not say them, they are all its eyelids but the
 * one at rest.
 */
export function hiddenBonesOfPart(source: GameFileSource, model: string): ReadonlySet<string> {
  const hidden = hiddenBonesAtRest(source, model);
  if (hidden.size > 0) {
    return hidden;
  }
  const bones = readGameModel(source, model)?.skeleton.bones.map(({ name }) => name) ?? [];
  const eyelids = bones.filter((bone) => (EYELID.exec(bone)?.[1] ?? EYELID_AT_REST) !== EYELID_AT_REST);
  return new Set(model === CLOSED_FLOWER.model ? [...eyelids, ...CLOSED_FLOWER.hidden] : eyelids);
}
