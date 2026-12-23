/**
 * A copy of a BFRES model file (bfres.ts) under another name, with some textures of its materials named otherwise.
 *
 * Everything else stays byte for byte. The new names are added at the end of the file, after its relocation table, and
 * the offsets that named the old ones name the new ones: the model's name and the file's (header +0x10, the text
 * itself, and +0x20, the string), the key of the model dictionary, and the texture name slots. These offsets are
 * already in the relocation table; only the file size (header +0x1C) changes. Text render settings of the materials
 * (shader info +0x10, its setting names +0x10 and count +0x48; the material's values +0x40, counts +0x48 and value
 * offsets +0x50) can be changed the same way. Shader params (shader info's +0x20, 0x18 bytes each: name +0x08, offset
 * of its value (16 bits) +0x10, kind (8 bits) +0x12; their count (16 bits) +0x4A; the material's values +0x58) are
 * rewritten in place, with values of the same kind. The old names stay where they are: the
 * skeleton's bones, for one, may share them.
 *
 * Dictionary (0x08 bytes of header, then one node of 0x10 bytes per key after a root node): reference bit (32 bits),
 * left and right node (16 bits each), key string (offset). With one key, its reference bit is the first bit set in it,
 * counted from the end of the key, and the side of that bit leads back to it.
 */

const HEADER_NAME_TEXT = 0x10;
const HEADER_FILE_SIZE = 0x1c;
const HEADER_NAME = 0x20;
const HEADER_MODELS = 0x28;
const HEADER_MODEL_DICTIONARY = 0x30;
const HEADER_MODEL_COUNT = 0xdc;
const MODEL_NAME = 0x08;
const MODEL_MATERIALS = 0x38;
const MODEL_MATERIAL_COUNT = 0x6c;
const MATERIAL_SIZE = 0xb0;
const MATERIAL_NAME = 0x08;
const MATERIAL_TEXTURES = 0x20;
const MATERIAL_SAMPLER_DICTIONARY = 0x38;
const MATERIAL_TEXTURE_COUNT = 0xa3;
const MATERIAL_SHADER_INFO = 0x10;
const MATERIAL_SETTING_VALUES = 0x40;
const MATERIAL_SETTING_COUNTS = 0x48;
const MATERIAL_SETTING_OFFSETS = 0x50;
const SHADER_SETTINGS = 0x10;
const SHADER_SETTING_COUNT = 0x48;
const SETTING_SIZE = 0x10;
const SETTING_KIND = 0x08;
const SETTING_KIND_TEXT = 2;
const SHADER_PARAMS = 0x20;
const SHADER_PARAM_COUNT = 0x4a;
const PARAM_SIZE = 0x18;
const PARAM_NAME = 0x08;
const PARAM_VALUE = 0x10;
const PARAM_KIND = 0x12;
const MATERIAL_PARAM_VALUES = 0x58;
/** Bytes of a shader param's value, by kind: 32-bit numbers (1 to 4), and a texture transform (mode and 5 numbers). */
const PARAM_BYTES: ReadonlyMap<number, number> = new Map([[0x04, 4], [0x0c, 4], [0x0d, 8], [0x0e, 12], [0x0f, 16], [0x1e, 24]]);

/** A shader param's value: its kind and its bytes. */
export interface ShaderParam {
  readonly kind: number;
  readonly value: Uint8Array;
}

/** The shader params of a material of a one-model BFRES file whose kind is known, by name. */
export function readShaderParams(bytes: Uint8Array, materialName: string): Map<string, ShaderParam> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = (at: number): number => Number(view.getBigUint64(at, true));
  const text = (at: number): string => new TextDecoder().decode(bytes.subarray(at + 2, at + 2 + view.getUint16(at, true)));
  const model = offset(HEADER_MODELS);
  const materials = offset(model + MODEL_MATERIALS);
  for (let index = 0; index < view.getUint16(model + MODEL_MATERIAL_COUNT, true); index += 1) {
    const material = materials + MATERIAL_SIZE * index;
    if (text(offset(material + MATERIAL_NAME)) !== materialName) {
      continue;
    }
    const shader = offset(offset(material + MATERIAL_SHADER_INFO));
    const values = offset(material + MATERIAL_PARAM_VALUES);
    const result = new Map<string, ShaderParam>();
    for (let param = 0; param < view.getUint16(shader + SHADER_PARAM_COUNT, true); param += 1) {
      const entry = offset(shader + SHADER_PARAMS) + PARAM_SIZE * param;
      const kind = bytes[entry + PARAM_KIND] ?? 0;
      const size = PARAM_BYTES.get(kind);
      if (size !== undefined) {
        const at = values + view.getUint16(entry + PARAM_VALUE, true);
        result.set(text(offset(entry + PARAM_NAME)), { kind, value: bytes.slice(at, at + size) });
      }
    }
    return result;
  }
  throw new Error(`the model has no material "${materialName}".`);
}
const DICTIONARY_NODES = 0x08;
const DICTIONARY_NODE_SIZE = 0x10;
const NEW_STRING_ALIGNMENT = 8;

export interface BfresRenames {
  /** The model's new name; the file's becomes "<name>.<name>", as the game names its models' files. */
  readonly modelName: string;
  /** By material name: by sampler name ("_va0"), the texture it takes. */
  readonly textures: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** By material name: by render setting name ("use_replace_texture"), its new text value (one value). */
  readonly settings?: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** By material name: by shader param name, its new value, of the same kind as the param's. */
  readonly params?: ReadonlyMap<string, ReadonlyMap<string, ShaderParam>>;
}

/** The first bit set in a dictionary key, counted from its end (the game's dictionaries), and that bit's side. */
function firstSetBit(key: Uint8Array): number {
  for (let bit = 0; bit < key.length * 8; bit += 1) {
    if (((key[key.length - 1 - (bit >> 3)] ?? 0) >> (bit & 7)) & 1) {
      return bit;
    }
  }
  throw new Error("a dictionary key needs at least one bit set.");
}

export function renameBfresModel(bytes: Uint8Array, renames: BfresRenames): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = (at: number): number => Number(view.getBigUint64(at, true));
  const text = (at: number): string => new TextDecoder().decode(bytes.subarray(at + 2, at + 2 + view.getUint16(at, true)));
  if (String.fromCharCode(...bytes.subarray(0, 8)) !== "FRES    ") {
    throw new Error("this is not a BFRES file.");
  }
  if (view.getUint16(HEADER_MODEL_COUNT, true) !== 1 || view.getInt32(offset(HEADER_MODEL_DICTIONARY) + 4, true) !== 1) {
    throw new Error("only a BFRES file of one model can be renamed.");
  }
  if (!/^[A-Za-z0-9_]+$/.test(renames.modelName)) {
    throw new Error(`"${renames.modelName}" cannot name a model: letters, digits and "_" only.`);
  }

  // The new strings, after the end of the file.
  const encoder = new TextEncoder();
  const added: Uint8Array[] = [];
  let end = Math.ceil(bytes.length / NEW_STRING_ALIGNMENT) * NEW_STRING_ALIGNMENT;
  const known = new Map<string, number>();
  const stringAt = (value: string): number => {
    const already = known.get(value);
    if (already !== undefined) {
      return already;
    }
    const encoded = encoder.encode(value);
    const entry = new Uint8Array(Math.ceil((2 + encoded.length + 1) / NEW_STRING_ALIGNMENT) * NEW_STRING_ALIGNMENT);
    new DataView(entry.buffer).setUint16(0, encoded.length, true);
    entry.set(encoded, 2);
    const at = end;
    added.push(entry);
    known.set(value, at);
    end += entry.length;
    return at;
  };
  const changes: [number, number][] = [];
  const point = (slot: number, target: number): void => void changes.push([slot, target]);

  const modelName = stringAt(renames.modelName);
  const fileName = stringAt(`${renames.modelName}.${renames.modelName}`);
  const model = offset(HEADER_MODELS);
  point(HEADER_NAME, fileName);
  point(model + MODEL_NAME, modelName);
  const dictionary = offset(HEADER_MODEL_DICTIONARY);
  const node = dictionary + DICTIONARY_NODES + DICTIONARY_NODE_SIZE;
  point(node + 8, modelName);

  const pending = new Map([...renames.textures].map(([material, samplers]) => [material, new Map(samplers)]));
  const materials = offset(model + MODEL_MATERIALS);
  for (let index = 0; index < view.getUint16(model + MODEL_MATERIAL_COUNT, true); index += 1) {
    const material = materials + MATERIAL_SIZE * index;
    const samplers = pending.get(text(offset(material + MATERIAL_NAME)));
    if (samplers === undefined) {
      continue;
    }
    for (let texture = 0; texture < (bytes[material + MATERIAL_TEXTURE_COUNT] ?? 0); texture += 1) {
      // The sampler dictionary has the samplers in the order of the textures, after its root node.
      const sampler = text(offset(offset(material + MATERIAL_SAMPLER_DICTIONARY) + DICTIONARY_NODES + DICTIONARY_NODE_SIZE * (texture + 1) + 8));
      const name = samplers.get(sampler);
      if (name !== undefined) {
        point(offset(material + MATERIAL_TEXTURES) + 8 * texture, stringAt(name));
        samplers.delete(sampler);
      }
    }
    for (const sampler of samplers.keys()) {
      throw new Error(`the material "${text(offset(material + MATERIAL_NAME))}" has no sampler "${sampler}".`);
    }
    pending.delete(text(offset(material + MATERIAL_NAME)));
  }
  for (const material of pending.keys()) {
    throw new Error(`the model has no material "${material}".`);
  }

  const settings = new Map([...(renames.settings ?? [])].map(([material, values]) => [material, new Map(values)]));
  for (let index = 0; index < view.getUint16(model + MODEL_MATERIAL_COUNT, true); index += 1) {
    const material = materials + MATERIAL_SIZE * index;
    const name = text(offset(material + MATERIAL_NAME));
    const values = settings.get(name);
    if (values === undefined) {
      continue;
    }
    const shader = offset(offset(material + MATERIAL_SHADER_INFO));
    for (let setting = 0; setting < view.getUint16(shader + SHADER_SETTING_COUNT, true); setting += 1) {
      const description = offset(shader + SHADER_SETTINGS) + SETTING_SIZE * setting;
      const value = values.get(text(offset(description)));
      if (value === undefined) {
        continue;
      }
      if (bytes[description + SETTING_KIND] !== SETTING_KIND_TEXT || view.getUint16(offset(material + MATERIAL_SETTING_COUNTS) + 2 * setting, true) !== 1) {
        throw new Error(`the setting "${text(offset(description))}" of "${name}" is not one text.`);
      }
      point(offset(material + MATERIAL_SETTING_VALUES) + view.getUint16(offset(material + MATERIAL_SETTING_OFFSETS) + 2 * setting, true), stringAt(value));
      values.delete(text(offset(description)));
    }
    for (const setting of values.keys()) {
      throw new Error(`the material "${name}" has no render setting "${setting}".`);
    }
    settings.delete(name);
  }
  for (const material of settings.keys()) {
    throw new Error(`the model has no material "${material}".`);
  }

  const copy = new Uint8Array(end);
  copy.set(bytes);
  let at = Math.ceil(bytes.length / NEW_STRING_ALIGNMENT) * NEW_STRING_ALIGNMENT;
  for (const entry of added) {
    copy.set(entry, at);
    at += entry.length;
  }
  for (const [materialName, values] of renames.params ?? []) {
    const current = readShaderParams(bytes, materialName);
    const material = Array.from({ length: view.getUint16(model + MODEL_MATERIAL_COUNT, true) }, (_, index) => materials + MATERIAL_SIZE * index).find(
      (at) => text(offset(at + MATERIAL_NAME)) === materialName,
    );
    const shader = material === undefined ? 0 : offset(offset(material + MATERIAL_SHADER_INFO));
    for (const [name, wanted] of values) {
      const param = current.get(name);
      if (param === undefined || param.kind !== wanted.kind || param.value.length !== wanted.value.length || material === undefined) {
        throw new Error(`the material "${materialName}" has no shader param "${name}" of that kind.`);
      }
      for (let index = 0; index < view.getUint16(shader + SHADER_PARAM_COUNT, true); index += 1) {
        const entry = offset(shader + SHADER_PARAMS) + PARAM_SIZE * index;
        if (text(offset(entry + PARAM_NAME)) === name) {
          copy.set(wanted.value, offset(material + MATERIAL_PARAM_VALUES) + view.getUint16(entry + PARAM_VALUE, true));
        }
      }
    }
  }
  const out = new DataView(copy.buffer);
  for (const [slot, target] of changes) {
    out.setBigUint64(slot, BigInt(target), true);
  }
  out.setUint32(HEADER_NAME_TEXT, fileName + 2, true);
  out.setUint32(HEADER_FILE_SIZE, copy.length, true);
  const bit = firstSetBit(encoder.encode(renames.modelName));
  const leadsBack = (((encoder.encode(renames.modelName).at(-1 - (bit >> 3)) ?? 0) >> (bit & 7)) & 1) === 1;
  out.setInt32(node, bit, true);
  out.setUint16(node + 4, leadsBack ? 0 : 1, true);
  out.setUint16(node + 6, leadsBack ? 1 : 0, true);
  return copy;
}
