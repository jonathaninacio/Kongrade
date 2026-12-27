/**
 * The settings of a material of a model. The shader of the material gives their names, and the material gives their
 * values.
 *
 * There are two sorts. The settings of the drawing have texts or numbers, such as "gsys_alpha_test_enable". The params
 * are the numbers that the shader computes with, such as a colour.
 */

import { type BfresBytes, PLACE_SIZE, placesOf } from "./bfresFile.ts";
import { MATERIAL, PARAM, SETTING, SHADER } from "./bfresLayout.ts";
import type { SettingValues } from "./modelTypes.ts";

/** The kinds of values of a setting. The others are whole numbers. */
const KIND_FLOAT = 1;
const KIND_TEXT = 2;

/** A setting in the file. */
export interface MaterialSetting {
  readonly name: string;
  readonly isText: boolean;
  readonly kind: number;
  readonly count: number;
  /** Where its values are. */
  readonly values: number;
}

/** The settings of the drawing of a material. */
export function materialSettings(file: BfresBytes, material: number): MaterialSetting[] {
  const shader = shaderOf(file, material);
  const values = file.placeAt(material + MATERIAL.settingValues);
  const counts = file.placeAt(material + MATERIAL.settingCounts);
  const starts = file.placeAt(material + MATERIAL.settingStarts);
  if ([shader, values, counts, starts].includes(0)) {
    return [];
  }
  return placesOf(file.placeAt(shader + SHADER.settings), file.u16(shader + SHADER.settingCount), SETTING.size).map((setting, index) => {
    const kind = file.u8(setting + SETTING.kind);
    return {
      name: file.textAt(setting + SETTING.name),
      isText: kind === KIND_TEXT,
      kind,
      count: file.u16(counts + 2 * index),
      values: values + file.u16(starts + 2 * index),
    };
  });
}

/** The description of the shader of a material. It is 0 when the material has none. */
function shaderOf(file: BfresBytes, material: number): number {
  const shader = file.placeAt(material + MATERIAL.shader);
  return shader === 0 ? 0 : file.placeAt(shader);
}

export function readMaterialSettings(file: BfresBytes, material: number): Map<string, SettingValues> {
  return new Map(materialSettings(file, material).map((setting) => [setting.name, settingValues(file, setting)]));
}

function settingValues(file: BfresBytes, { isText, kind, count, values }: MaterialSetting): SettingValues {
  if (isText) {
    return placesOf(values, count, PLACE_SIZE).map((at) => file.textAt(at));
  }
  return placesOf(values, count, 4).map((at) => (kind === KIND_FLOAT ? file.f32(at) : file.u32(at)));
}

/** The size in bytes of the value of a param, by its kind: one to four numbers, or the move of a texture. */
const PARAM_SIZES: ReadonlyMap<number, number> = new Map([[0x04, 4], [0x0c, 4], [0x0d, 8], [0x0e, 12], [0x0f, 16], [0x1e, 24]]);

/** The value of a param of a shader, as the file has it. */
export interface ShaderParam {
  readonly kind: number;
  readonly value: Uint8Array;
}

/** A param in the file. */
export interface PlacedParam extends ShaderParam {
  readonly name: string;
  /** Where its value is. */
  readonly place: number;
}

/** The params of a material whose kind is known. */
export function materialParams(file: BfresBytes, material: number): PlacedParam[] {
  const shader = shaderOf(file, material);
  if (shader === 0) {
    return [];
  }
  const values = file.placeAt(material + MATERIAL.paramValues);
  return placesOf(file.placeAt(shader + SHADER.params), file.u16(shader + SHADER.paramCount), PARAM.size).flatMap((param) => {
    const kind = file.u8(param + PARAM.kind);
    const size = PARAM_SIZES.get(kind);
    const place = values + file.u16(param + PARAM.valueStart);
    return size === undefined ? [] : [{ name: file.textAt(param + PARAM.name), kind, place, value: file.slice(place, size).slice() }];
  });
}
