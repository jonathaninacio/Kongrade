/**
 * Reads a 3D model of the game for the window: its shapes as they are at rest, and what each one looks like.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import type { BfresMaterial, BfresModel } from "../../../core/formats/bfres/modelTypes.ts";
import { readBfres } from "../../../core/formats/bfres/readBfres.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import { TEXTURE_NAME_PATTERN } from "../materials/gameTextures.ts";
import { hiddenBonesAtRest } from "./hiddenBones.ts";
import { modelRestPose, type ModelShapeMesh, visibleShapes } from "./modelRestPose.ts";
import type { ObjectModelData, ObjectModelPart } from "./modelTypes.ts";

/** The names that a material gives to its textures. */
const SAMPLERS = {
  color: "_a0",
  opacity: "_o0",
  /**
   * A texture of the ground. The object says which material of the ground it is, so the texture that the file names is
   * never used.
   */
  terrainColor: "_va0",
} as const;

/** How a part is drawn. */
type PartDrawing = Pick<ObjectModelPart, "renderMode" | "faces" | "terrainMaterial">;

/** The first model of a file of the game. Undefined: the game does not have the file, or the file has no model. */
export function readGameModel(source: GameFileSource, name: string): BfresModel | undefined {
  const path = modelPath(name);
  return source.has(path) ? readBfres(source.readFile(path)).models[0] : undefined;
}

export function modelPath(name: string): string {
  return `Model/${name}.${name}.bfres.zs`;
}

/**
 * Builds a model with one level of detail. A model that cannot be read has no parts, and says why. `hiddenBones` has
 * the bones that are not shown. Without it, the animations of the model say them.
 */
export function buildObjectModel(source: GameFileSource, name: string, level: number, hiddenBones?: ReadonlySet<string>): ObjectModelData {
  try {
    const model = readGameModel(source, name);
    if (model === undefined) {
      return { name, parts: [], problem: `The game has no model "${name}".` };
    }
    const isShown = visibleShapes(model, hiddenBones ?? hiddenBonesAtRest(source, name));
    const shown = modelRestPose(model, level).filter((_, index) => isShown[index] !== false);
    return { name, parts: modelParts(source, model, shown), problem: null };
  } catch (error: unknown) {
    return { name, parts: [], problem: errorMessage(error) };
  }
}

/** The shapes of a model with what their materials look like. */
export function modelParts(source: GameFileSource, { materials }: BfresModel, shapes: readonly ModelShapeMesh[]): ObjectModelPart[] {
  return shapes.map(({ shapeName, materialIndex, ...mesh }) => {
    const material = materials[materialIndex];
    return {
      ...mesh,
      shape: shapeName,
      material: material?.name ?? "",
      colorTexture: textureOf(material, SAMPLERS.color, source),
      opacityTexture: textureOf(material, SAMPLERS.opacity, source),
      ...drawingOf(material),
      gameMaterial: null,
    };
  });
}

/** The texture that a material uses for something. Null: it has none, or the game does not have the file. */
function textureOf(material: BfresMaterial | undefined, sampler: string, source: GameFileSource): string | null {
  const texture = material?.textureNames[material.samplerNames.indexOf(sampler)];
  return texture !== undefined && TEXTURE_NAME_PATTERN.test(texture) && source.has(`Tex/${texture}.bntx.zs`) ? texture : null;
}

function drawingOf(material: BfresMaterial | undefined): PartDrawing {
  const settingOf = (name: string): string | number | undefined => material?.renderInfo.get(name)?.[0];
  const mode = settingOf("gsys_render_state_mode");
  const faces = settingOf("gsys_render_state_display_face");
  const samplers = material?.samplerNames ?? [];
  return {
    renderMode: mode === "translucent" || mode === "custom" ? mode : "opaque",
    faces: faces === "both" || faces === "back" ? faces : "front",
    terrainMaterial: samplers.includes(SAMPLERS.terrainColor) && !samplers.includes(SAMPLERS.color),
  };
}
