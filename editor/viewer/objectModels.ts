/**
 * The 3D model of a game object, for the viewer.
 *
 * Which model an object shows: its actor pack ("Pack/Actor/<unit name>.pack.zs") holds the actor's setting, whose
 * "Components.Model" names a model setting ("Component/Model/<name>.al__Actor__ModelParam"); that setting's
 * "ModelArcName" is the model, in "Model/<name>.<name>.bfres.zs". When the actor's setting has no model component, its
 * parent's has ("$parent"), and the same for a model setting without "ModelArcName".
 *
 * Some models hold several states of an object (whole, broken…) on separate bones. The state at rest is the bone
 * visibility animation "Wait" of the model's animation file ("Model/<name>.anim.bfres.zs"): the shapes of the bones it
 * hides are left out.
 *
 * A material's colour texture is the one of its sampler "_a0", its opacity texture the one of "_o0", in "Tex/". A
 * material with the samplers "_va0" (and no "_a0") takes the look of a terrain material instead: the game fills it
 * from the object's "MaterialType" and "MaterialTypeSlotId" (the textures it names are dummies). Its render settings
 * say whether it is opaque or translucent, and which faces it draws.
 */

import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { readBfres, readBoneVisibilityAnimations, type BfresMaterial } from "../../core/formats/bfres.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import type { BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { modelRestPose, visibleShapes } from "./modelMesh.ts";
import type { ObjectModelData, ObjectModelPart } from "./sceneData.ts";
import { TEXTURE_NAME_PATTERN } from "./gameTextures.ts";

/** The name of the bone visibility animation that gives the state at rest. */
const REST_ANIMATION = "Wait";
/**
 * The animation that completes it: a bone that "Wait" does not name takes its state from "WaitDefault" (BananamondSub:
 * its "Hang" support, shown only by "WaitHang", for the gems that hang).
 */
const DEFAULT_REST_ANIMATION = "WaitDefault";
const COLOR_SAMPLER = "_a0";
const OPACITY_SAMPLER = "_o0";
const TERRAIN_COLOR_SAMPLER = "_va0";
const WORK_PATH = /^Work\/(.+)\.gyml$/;
/** Enough steps to follow a setting's parents; the game's chains are short. */
const MAX_PARENT_STEPS = 8;

function rootOf(data: Uint8Array | undefined): BymlValue | undefined {
  return data === undefined ? undefined : (readByml(data).root ?? undefined);
}

/** The pack member named by a "Work/….gyml" path, or undefined. */
function memberOf(path: BymlValue | undefined): string | undefined {
  const match = typeof path === "string" ? WORK_PATH.exec(path) : null;
  return match?.[1] === undefined ? undefined : `${match[1]}.bgyml`;
}

/** Follows a setting and its parents until `read` finds something in one of them. */
export function findInChain<T>(files: ReadonlyMap<string, Uint8Array>, first: string | undefined, read: (setting: BymlValue) => T | null): T | null {
  let member = first;
  for (let step = 0; step < MAX_PARENT_STEPS && member !== undefined; step++) {
    const setting = rootOf(files.get(member));
    if (setting === undefined) {
      return null;
    }
    const found = read(setting);
    if (found !== null) {
      return found;
    }
    member = memberOf(getAtPath(setting, ["$parent"]));
  }
  return null;
}

/** The member of an actor's pack that holds one of its components ("Model", "SubActor"), its own or its parents'; null: none. */
export function componentInPack(files: ReadonlyMap<string, Uint8Array>, actor: string, component: string): string | null {
  return findInChain(files, `Actor/${actor}.al__Actor__ActorParam.bgyml`, (setting) => memberOf(getAtPath(setting, ["Components", component])) ?? null);
}

/** The model an actor shows ("ModelArcName"), from the files of its pack; null when it has none. */
export function modelNameInPack(files: ReadonlyMap<string, Uint8Array>, actor: string): string | null {
  const modelSetting = componentInPack(files, actor, "Model");
  if (modelSetting === null) {
    return null;
  }
  return findInChain(files, modelSetting, (setting) => {
    const name = getAtPath(setting, ["ModelArcName"]);
    return typeof name === "string" && name !== "" ? name : null;
  });
}

/** The texture of one sampler of a material, or null when it has none or the game lacks the file. */
export function samplerTexture(material: BfresMaterial | undefined, sampler: string, source: GameFileSource): string | null {
  const index = material?.samplerNames.indexOf(sampler) ?? -1;
  const texture = index < 0 ? undefined : material?.textureNames[index];
  return texture !== undefined && TEXTURE_NAME_PATTERN.test(texture) && source.has(`Tex/${texture}.bntx.zs`) ? texture : null;
}

/** The first value of a render setting of a material, as text ("" when it has none). */
function renderSetting(material: BfresMaterial | undefined, name: string): string {
  return String(material?.renderInfo.get(name)?.[0] ?? "");
}

/** How a material draws: its render mode, its faces, and whether it takes a terrain material's look. */
export function materialDrawing(material: BfresMaterial | undefined): Pick<ObjectModelPart, "renderMode" | "faces" | "terrainMaterial"> {
  const mode = renderSetting(material, "gsys_render_state_mode");
  const faces = renderSetting(material, "gsys_render_state_display_face");
  const samplers = material?.samplerNames ?? [];
  return {
    renderMode: mode === "translucent" || mode === "custom" ? mode : "opaque",
    faces: faces === "both" || faces === "back" ? faces : "front",
    terrainMaterial: samplers.includes(TERRAIN_COLOR_SAMPLER) && !samplers.includes(COLOR_SAMPLER),
  };
}

export function modelPath(name: string): string {
  return `Model/${name}.${name}.bfres.zs`;
}

/**
 * The bones that the rest state hides (by name): those "Wait" hides, and those it does not name that "WaitDefault"
 * hides. Empty when the model has no animation file or neither animation.
 */
export function restHiddenBones(source: GameFileSource, name: string): Set<string> {
  const path = `Model/${name}.anim.bfres.zs`;
  if (!source.has(path)) {
    return new Set();
  }
  const animations = readBoneVisibilityAnimations(source.readFile(path));
  const rest = animations.find((animation) => animation.name === REST_ANIMATION);
  const fallback = animations.find((animation) => animation.name === DEFAULT_REST_ANIMATION);
  const named = new Set(rest?.boneNames ?? []);
  const hidden = new Set(rest?.boneNames.filter((_, index) => rest.initiallyVisible[index] === false) ?? []);
  fallback?.boneNames.forEach((bone, index) => {
    if (!named.has(bone) && fallback.initiallyVisible[index] === false) {
      hidden.add(bone);
    }
  });
  return hidden;
}

/**
 * The shapes of a model in its rest pose, at one level of detail (0: the most detailed; a shape with fewer levels
 * uses its last one). A model that cannot be read gives no parts and says why. `hiddenBones`: the bones the rest state
 * hides, when the model's own animations do not say them.
 */
export function buildObjectModel(source: GameFileSource, name: string, level: number, hiddenBones?: ReadonlySet<string>): ObjectModelData {
  const path = modelPath(name);
  if (!source.has(path)) {
    return { name, parts: [], problem: `The game has no file "${path}".` };
  }
  try {
    const model = readBfres(source.readFile(path)).models[0];
    if (model === undefined) {
      return { name, parts: [], problem: `"${path}" holds no model.` };
    }
    const shown = visibleShapes(model, hiddenBones ?? restHiddenBones(source, name));
    const parts = modelRestPose(model, level)
      .filter((_, index) => shown[index] !== false)
      .map((mesh): ObjectModelPart => {
        const material = model.materials[mesh.materialIndex];
        return {
          shape: mesh.shapeName,
          material: material?.name ?? "",
          positions: mesh.positions,
          normals: mesh.normals,
          textureCoordinates: mesh.textureCoordinates,
          colorTexture: samplerTexture(material, COLOR_SAMPLER, source),
          opacityTexture: samplerTexture(material, OPACITY_SAMPLER, source),
          ...materialDrawing(material),
          gameMaterial: null,
          indices: mesh.indices,
        };
      });
    return { name, parts, problem: null };
  } catch (error) {
    return { name, parts: [], problem: error instanceof Error ? error.message : String(error) };
  }
}
