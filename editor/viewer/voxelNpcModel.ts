/**
 * The game's voxel people, whole, for the window: their model ("VoxelNPC") is a skeleton with nothing to draw, and the
 * game dresses it. Read in the game's files on 2026-12-16:
 *
 * - the body is a voxel geometry, centred on itself: "VoxelBody<shape>", the shape its actor's pack names
 *   ("Component/NpcVoxelParam", "VoxelShape": "Sad"); the four arrows share one, and a shape without a geometry of its
 *   own shows the default body. The skeleton has one joint for each shape, "Spine_<shape>", where its centre goes (the
 *   arrows are turned there): every body then stands on the ground, and its eyes come out of its front;
 * - the eyes, the legs and the accessories (a lion's mane, a guard's spear) are small actors of their own, named by the
 *   pack's "SubActor" setting with the joint that holds each one; the eyes have a joint for each shape too, the legs
 *   stand on the ground by themselves. The setting of an actor replaces its parent's: DodgeBoy names his eyes only, and
 *   has no legs;
 * - the parts of these models without a look of their own (the legs, the eyes' rims) take the body's material.
 */

import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { readBfres, type BfresModel } from "../../core/formats/bfres.ts";
import { boneWorldMatrices, type Matrix4 } from "../../core/formats/bfresSkeleton.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { readMaterialList } from "../../core/voxel/voxelMaterials.ts";
import type { NpcBody } from "./gameNpcList.ts";
import { movedBy } from "./modelMesh.ts";
import { buildObjectModel, componentInPack, findInChain, modelNameInPack, modelPath, restHiddenBones } from "./objectModels.ts";
import type { ObjectModelData, ObjectModelPart, PieceMeshData } from "./sceneData.ts";
import { chooseVoxelMaterial } from "./voxelMaterialChoice.ts";

const SHAPE_SETTING = "Component/NpcVoxelParam/";
const DEFAULT_SHAPE = "Default";
/** The shapes whose joints have another name than the pack's. */
const JOINT_SHAPES: ReadonlyMap<string, string> = new Map([
  ["ArrowLeft", "Arrow_L"],
  ["ArrowRight", "Arrow_R"],
]);
/** The accessories the packs give no joint: the skeleton has one by their name (the two guards hold theirs on each side). */
const UNNAMED_JOINTS: Readonly<Record<string, (shape: string) => string>> = {
  VoxelNPCSpear: (shape) => (shape === "GatekeeperR" ? "SpearR_Default" : "SpearL_Default"),
  VoxelNPCConciergeParts: () => "Parts_Concierge",
  VoxelNPCConciergeMoustache: () => "Parts_Moustache",
};
/** An eyelid's bone ("Eyelid00" to "Eyelid04", "Pg_Eyelids01"): one for each look of the eyes, "01" at rest. */
const EYELID = /Eyelids?(\d\d)$/;
const EYELID_AT_REST = "01";
/** The flower of the sunbathing one: its petals are hidden until it blooms ("BloomOff"). */
const CLOSED_FLOWER = "VoxelNPCSunbathFlower";

/** Whether an actor is one of the game's voxel people, from the files of its pack. */
export function isVoxelNpcPack(files: ReadonlyMap<string, Uint8Array>): boolean {
  return [...files.keys()].some((member) => member.startsWith(SHAPE_SETTING));
}

/** The shape an actor's pack names ("VoxelShape"), or "": the default one. */
function shapeInPack(files: ReadonlyMap<string, Uint8Array>): string {
  for (const [member, data] of files) {
    const root = member.startsWith(SHAPE_SETTING) ? readByml(data).root : null;
    const shape = isBymlHash(root ?? undefined) ? getAtPath(root as BymlValue, ["VoxelShape"]) : undefined;
    if (typeof shape === "string" && shape !== "") {
      return shape;
    }
  }
  return "";
}

/** The material slots of a piece's geometry, in its order. */
function pieceSlots(source: GameFileSource, geometry: string): string[] {
  const names: string[] = [];
  for (const data of readSarc(source.readFile(`Voxel/Geometry/${geometry}.alsarc.zs`)).files.values()) {
    let root: BymlValue | undefined;
    try {
      root = readByml(data).root ?? undefined;
    } catch {
      // Its other members (the voxels themselves) are not BYML.
      continue;
    }
    const materials = isBymlHash(root) ? root.entries.get("MaterialList") : undefined;
    for (const material of isBymlArray(materials) ? materials.items : []) {
      const name = isBymlHash(material) ? material.entries.get("Name") : undefined;
      if (typeof name === "string" && name !== "") {
        names.push(name);
      }
    }
  }
  return names;
}

/**
 * The game's material a body takes in a map: the one its geometry names ("VoxelNPC002"), or the one its slot picks
 * ("VoxelNpc_Type_07") in the game's list for its voxel people: DK Island has its own.
 */
function bodyMaterial(source: GameFileSource, stage: string, geometry: string): string | null {
  const slot = pieceSlots(source, geometry)[0];
  if (slot === undefined) {
    return null;
  }
  if (!slot.includes("_Type_")) {
    return slot;
  }
  const list = readMaterialList(source, stage.startsWith("IslandLevel") ? "VoxelNpcIslandLevel00" : "VoxelNpcDefault");
  return chooseVoxelMaterial({ Default: { VoxelNpc: list } }, {}, slot);
}

/** A voxel NPC's body in a map, from its actor's pack; null: the game has no geometry for it. */
export function voxelNpcBody(source: GameFileSource, files: ReadonlyMap<string, Uint8Array>, stage: string): NpcBody | null {
  const shape = shapeInPack(files);
  // The amiibo's body has a name of its own.
  const named = shape === "Amiibo" ? "AmiiboNPCBody" : shape.startsWith("Arrow") ? "VoxelBodyArrow" : `VoxelBody${shape}`;
  const geometry = [named, `VoxelBody${DEFAULT_SHAPE}`].find((name) => source.has(`Voxel/Geometry/${name}.alsarc.zs`));
  return geometry === undefined ? null : { geometry, material: bodyMaterial(source, stage, geometry) };
}

/** The small actors a voxel NPC wears, each with the joint its pack gives it (null: none said). */
function wornActors(files: ReadonlyMap<string, Uint8Array>, actor: string): { readonly actor: string; readonly joint: string | null }[] {
  return (
    findInChain(files, componentInPack(files, actor, "SubActor") ?? undefined, (setting) => {
      const list = getAtPath(setting, ["CreatorList"]);
      if (!isBymlArray(list)) {
        return null;
      }
      return list.items.flatMap((item) => {
        const name = getAtPath(item, ["ArchiveName"]);
        const joint = getAtPath(item, ["FixInfo", "JointName"]);
        return typeof name === "string" && name !== "" ? [{ actor: name, joint: typeof joint === "string" && joint !== "" ? joint : null }] : [];
      });
    }) ?? []
  );
}

/** The joints where a small actor may be, the best first. */
function jointsOf(worn: { readonly actor: string; readonly joint: string | null }, shape: string): string[] {
  const own = JOINT_SHAPES.get(shape) ?? shape;
  if (worn.actor.endsWith("EyeCenter")) {
    return [...(worn.joint === null || worn.joint === "EyeCenter" ? [] : [worn.joint]), `EyeCenter_${own}`, `EyeCenter_${DEFAULT_SHAPE}`, "EyeCenter"];
  }
  if (worn.actor.endsWith("LegCenter")) {
    // The legs' model stands at its own height already, its feet at 0: it goes where the NPC stands, not on a joint.
    return ["Root"];
  }
  const unnamed = UNNAMED_JOINTS[worn.actor];
  return worn.joint !== null ? [worn.joint] : unnamed === undefined ? [] : [unnamed(shape)];
}

/** The bones a small actor's model hides at rest: what its own "Wait" says, else all its eyelids but the open one's. */
function hiddenAtRest(source: GameFileSource, model: string): ReadonlySet<string> {
  const hidden = restHiddenBones(source, model);
  if (hidden.size > 0) {
    return hidden;
  }
  const bones = modelOfFile(source, model)?.skeleton.bones.map((bone) => bone.name) ?? [];
  const lids = bones.filter((bone) => (EYELID.exec(bone)?.[1] ?? EYELID_AT_REST) !== EYELID_AT_REST);
  return new Set(model === CLOSED_FLOWER ? [...lids, "Flower", "Pg_Eyelids01"] : lids);
}

function modelOfFile(source: GameFileSource, model: string): BfresModel | undefined {
  const path = modelPath(model);
  return source.has(path) ? readBfres(source.readFile(path)).models[0] : undefined;
}

/**
 * A voxel NPC as the game shows it in a map, in its rest pose, as one model: its body, its eyes, its legs and its
 * accessories. `pieceMesh` gives the mesh of a voxel geometry. An actor that is not one, or that cannot be read, gives
 * no parts and says why.
 */
export function buildVoxelNpcModel(source: GameFileSource, actor: string, stage: string, pieceMesh: (geometry: string) => PieceMeshData): ObjectModelData {
  const none = (problem: string): ObjectModelData => ({ name: actor, parts: [], problem });
  const packPath = `Pack/Actor/${actor}.pack.zs`;
  if (!source.has(packPath)) {
    return none(`The game has no actor "${actor}".`);
  }
  try {
    const files = readSarc(source.readFile(packPath)).files;
    const body = isVoxelNpcPack(files) ? voxelNpcBody(source, files, stage) : null;
    if (body === null) {
      return none(`"${actor}" has no voxel body.`);
    }
    const skeletonModel = modelNameInPack(files, actor);
    const skeleton = skeletonModel === null ? undefined : modelOfFile(source, skeletonModel)?.skeleton;
    if (skeleton === undefined) {
      return none(`"${actor}" has no skeleton.`);
    }
    const worlds = boneWorldMatrices(skeleton);
    const jointAt = (names: readonly string[]): Matrix4 | undefined => {
      const name = names.find((candidate) => skeleton.bones.some((bone) => bone.name === candidate));
      return name === undefined ? undefined : worlds[skeleton.bones.findIndex((bone) => bone.name === name)];
    };
    const shape = shapeInPack(files);
    const spine = jointAt([`Spine_${JOINT_SHAPES.get(shape) ?? shape}`, `Spine_${DEFAULT_SHAPE}`, "Spine_1"]);
    const mesh = pieceMesh(body.geometry);
    if (spine === undefined || mesh.problem !== null) {
      return none(mesh.problem ?? `The skeleton of "${actor}" has no place for a body.`);
    }
    const parts = mesh.materials.map((material): ObjectModelPart => ({
      shape: body.geometry,
      material: material.name,
      ...movedBy(spine, material.positions, null),
      textureCoordinates: null,
      colorTexture: null,
      opacityTexture: null,
      renderMode: "opaque",
      faces: "front",
      terrainMaterial: true,
      gameMaterial: body.material,
      indices: material.indices,
    }));
    for (const worn of wornActors(files, actor)) {
      const path = `Pack/Actor/${worn.actor}.pack.zs`;
      const place = jointAt(jointsOf(worn, shape));
      const model = source.has(path) ? modelNameInPack(readSarc(source.readFile(path)).files, worn.actor) : null;
      if (place === undefined || model === null) {
        continue;
      }
      // One that cannot be read is left out: the rest of the NPC is still worth showing.
      for (const part of buildObjectModel(source, model, 0, hiddenAtRest(source, model)).parts) {
        parts.push({ ...part, ...movedBy(place, part.positions, part.normals), gameMaterial: part.terrainMaterial ? body.material : null });
      }
    }
    return { name: actor, parts, problem: null };
  } catch (error) {
    return none(error instanceof Error ? error.message : String(error));
  }
}
