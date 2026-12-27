/**
 * Reads how a material of the game looks: its pictures, its colours, and how it shines.
 */

import { fieldOf } from "../../formats/byml/bymlEdits.ts";
import { booleanOf, float32Of } from "../../formats/byml/bymlNumbers.ts";
import { type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { referencedName } from "../../formats/byml/gameReferences.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { openMaterial, type Settings, settingsOf } from "./materialFiles.ts";
import type { MaterialColour, VoxelMaterialLook, VoxelMaterialShine } from "./materialTypes.ts";

/**
 * What the game draws its glass with. The other settings of a glass material say that it is not see-through, so only
 * this name tells.
 */
const GLASS = "GlassVoxelMaterial00";
/** "Work/…/textures/Rock189_Alb.ftxb" names the picture "Rock189_Alb". */
const TEXTURE_NAME = /([^/]+)\.ftxb$/;
const NO_SHINE: VoxelMaterialShine = { metalness: 0, roughness: null, rim: null };

export function readVoxelMaterialLook(source: GameFileSource, material: string): VoxelMaterialLook {
  const opened = openMaterial(source, material);
  if (opened === null) {
    return { material, texture: null, packedTexture: null, average: null, uvScale: [1, 1], shine: NO_SHINE, glass: false, tint: null };
  }
  // Two materials can look the same: one of them then names the look of the other. Without a name, the look has the
  // name of the material.
  const look = settingsOf(opened.files, referencedName(opened.settings.get("ShaderType")) ?? material, "al__VoxelMaterialShaderType");
  return {
    material,
    texture: readTextureName(source, look.get("BaseColorTextureName")),
    packedTexture: readTextureName(source, look.get("PackNRMTextureName")),
    average: readColour(look.get("AverageTextureValues")),
    uvScale: [readRepeat(look, "X"), readRepeat(look, "Y")],
    shine: readShine(look),
    glass: opened.settings.get("ModelMaterialResourceName") === GLASS,
    tint: readColour(look.get("BaseColorMulColor")),
  };
}

/** Null: the value names no picture, or the game does not have it. */
function readTextureName(source: GameFileSource, value: BymlValue | undefined): string | null {
  const name = typeof value === "string" ? TEXTURE_NAME.exec(value)?.[1] : undefined;
  return name !== undefined && source.has(`Tex/${name}.bntx.zs`) ? name : null;
}

function readColour(value: BymlValue | undefined): MaterialColour | null {
  const [red, green, blue] = ["R", "G", "B"].map((channel) => float32Of(fieldOf(value, channel)));
  return red === undefined || green === undefined || blue === undefined ? null : [red, green, blue];
}

function readRepeat(look: Settings, axis: "X" | "Y"): number {
  return float32Of(fieldOf(look.get("UvScale"), axis)) ?? 1;
}

function readShine(look: Settings): VoxelMaterialShine {
  return {
    metalness: float32Of(look.get("MetalnessConst")) ?? 0,
    roughness: float32Of(look.get("RoughnessConst")) ?? null,
    rim: readRim(look),
  };
}

/** The light on the edges. The scene can have one for all its materials: such a material has none of its own. */
function readRim(look: Settings): VoxelMaterialShine["rim"] {
  const rim = look.get("Rim");
  if (!isBymlHash(rim) || booleanOf(look.get("UseSceneRim")) === true) {
    return null;
  }
  const read = (channel: string): number => float32Of(rim.entries.get(channel)) ?? 0;
  return { color: [read("R"), read("G"), read("B")], strength: read("A"), power: float32Of(look.get("RimPower")) ?? 1 };
}
