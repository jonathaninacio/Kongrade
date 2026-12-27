/**
 * The look of the objects that have a 3D model: the textures of the game, or one plain colour for each mode.
 */

import * as THREE from "three";
import { numberOfField, textOfField } from "../../../core/formats/plainFields.ts";
import { type EditMode, isDistantView } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { ObjectModelData, ObjectModelPart } from "../../viewer/gameModels/modelTypes.ts";
import { chooseVoxelMaterial } from "../../viewer/materials/voxelMaterialChoice.ts";
import { mapState } from "../map/mapState.ts";
import { THEME_3D } from "../theme.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";
import { withDither } from "./dither.ts";
import { type ModelFacts, modelFactsOf, type ModelPartLook, setModelFacts } from "./drawingFacts.ts";
import { modeOfObject } from "./drawnElements.ts";
import { MARKER_COLORS } from "./elementColors.ts";
import { ADDED_COLOR } from "./lookOpacity.ts";
import { track } from "./looks.ts";
import { isModded, markerMaterialsBySide, updateVeil } from "./modColors.ts";
import { texturedMaterial, whenDressed } from "./texturedMaterials.ts";
import { blankTexture, loadOpacityTexture, loadTexture } from "./textureLoading.ts";

/** How opaque a translucent part is when no texture says it. */
const TRANSLUCENT_OPACITY = 0.6;
/** A point of an opaque part is left out when its opacity is under this. It cuts the shape of the leaves. */
const CUTOUT_THRESHOLD = 0.5;
const ROUGHNESS = 0.8;
const WHITE = 0xffffff;
const SIDES = { front: THREE.FrontSide, back: THREE.BackSide, both: THREE.DoubleSide } as const;

/** The models drawn for the open map. */
export const modelMeshes: THREE.Mesh[] = [];
/** The materials of the open map, by all that makes them different. */
const materials = new Map<string, THREE.Material>();

/** One of the people of the game made of voxels takes its whole body. Any other object takes its own model. */
export function modelOfObject(object: SceneObject, stage: string): Promise<ObjectModelData> {
  return object.voxelNpc === true ? api.voxelNpcModel(object.unitName, stage) : api.objectModel(object.modelName ?? "", 0);
}

export function partLookOf(part: ObjectModelPart): ModelPartLook {
  const hasCoordinates = part.textureCoordinates !== null;
  return {
    colorTexture: hasCoordinates ? part.colorTexture : null,
    opacityTexture: hasCoordinates ? part.opacityTexture : null,
    isTranslucent: part.renderMode === "translucent",
    side: SIDES[part.faces],
    isOfGround: part.terrainMaterial,
    gameMaterial: part.gameMaterial,
  };
}

/** Gives its look to a part of a model, now and each time that "Render" changes. */
export function dressModel(mesh: THREE.Mesh, facts: ModelFacts): void {
  setModelFacts(mesh, facts);
  refreshModel(mesh);
}

/** Shows the textures of the game or the plain colours, as "Render" says. */
export function refreshModel(mesh: THREE.Mesh): void {
  const facts = modelFactsOf(mesh);
  if (facts !== undefined) {
    mesh.material = modelMaterialOf(facts, modeOfObject.get(facts.object) ?? "scene", windowState.gameRenderShown);
  }
}

export function forgetModels(): void {
  modelMeshes.length = 0;
  materials.clear();
}

function modelMaterialOf({ look, object }: ModelFacts, mode: EditMode, isTextured: boolean): THREE.Material {
  const gameMaterial = isTextured ? groundMaterialOf(look, object) : null;
  if (gameMaterial !== null) {
    return texturedMaterial(gameMaterial, object.addedByPatch, mode, "marker");
  }
  const colorTexture = isTextured ? look.colorTexture : null;
  const color = colorTexture !== null ? WHITE : plainColorOf(object, mode);
  const isSky = isDistantView(object);
  const key = [colorTexture, look.opacityTexture, look.isTranslucent, look.side, mode, isModded(object), color, isSky].join("|");
  const material = materials.get(key) ?? makeMaterial({ ...look, colorTexture }, color, mode, isSky, isModded(object));
  materials.set(key, material);
  return material;
}

/** The same material, once its textures are read. */
export async function texturedModelMaterial(facts: ModelFacts, mode: EditMode): Promise<THREE.Material> {
  const material = modelMaterialOf(facts, mode, true);
  const { colorTexture, opacityTexture } = facts.look;
  await Promise.all([
    whenDressed(material),
    colorTexture === null ? null : loadTexture(colorTexture),
    opacityTexture === null ? null : loadOpacityTexture(opacityTexture),
  ]);
  return material;
}

/** The material of the ground that a part takes. Null when it has a look of its own. */
export function groundMaterialOf({ isOfGround, gameMaterial }: ModelPartLook, object: SceneObject): string | null {
  return isOfGround ? (gameMaterial ?? chosenGroundMaterial(object)) : null;
}

/** An object chooses its material of the ground by a type and a number. */
function chosenGroundMaterial({ fields }: SceneObject): string | null {
  const type = textOfField(fields, "MaterialType");
  if (type === null || type === "" || type === "Invalid") {
    return null;
  }
  const number = String(numberOfField(fields, "MaterialTypeSlotId") ?? 0).padStart(2, "0");
  return chooseVoxelMaterial(mapState.materialPresets, fields, `${type}_Type_${number}`);
}

function plainColorOf(object: SceneObject, mode: EditMode): number {
  if (object.addedByPatch) {
    return ADDED_COLOR;
  }
  return mode === "scene" ? THEME_3D.model : MARKER_COLORS[mode];
}

function makeMaterial(look: ModelPartLook, color: number, mode: EditMode, isSky: boolean, isOfMod: boolean): THREE.Material {
  const { colorTexture, opacityTexture, isTranslucent, side } = look;
  const material = new THREE.MeshStandardMaterial({
    color,
    side,
    roughness: ROUGHNESS,
    transparent: isTranslucent,
    depthWrite: !isTranslucent,
    opacity: isTranslucent && opacityTexture === null ? TRANSLUCENT_OPACITY : 1,
    alphaTest: !isTranslucent && opacityTexture !== null ? CUTOUT_THRESHOLD : 0,
    map: colorTexture === null ? null : blankTexture,
    alphaMap: opacityTexture === null ? null : blankTexture,
  });
  if (colorTexture !== null) {
    void putTexture(material, "map", loadTexture(colorTexture));
  }
  if (opacityTexture !== null) {
    void putTexture(material, "alphaMap", loadOpacityTexture(opacityTexture));
  }
  track(withDither(material), "marker", mode, { isSky });
  markerMaterialsBySide[isOfMod ? "mod" : "original"].add(material);
  updateVeil();
  return material;
}

async function putTexture(material: THREE.MeshStandardMaterial, place: "map" | "alphaMap", loading: Promise<THREE.Texture | null>): Promise<void> {
  const texture = await loading;
  // Without its texture, the material stays plain.
  if (texture !== null) {
    material[place] = texture;
    material.needsUpdate = true;
  }
}
