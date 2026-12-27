/**
 * Makes a copy of a model of the game with another name. Some textures and some settings of its materials can change
 * too.
 *
 * The other bytes of the file stay the same. The new texts are added at the end of the file, and the fields that led to
 * the old texts lead to the new ones. The old texts stay, because other parts of the file can use them.
 */

import { alignUp, type BfresBytes, openBfres, PLACE_SIZE, placesOf } from "./bfresFile.ts";
import { DICTIONARY, DICTIONARY_NODE, HEADER, MATERIAL, MODEL } from "./bfresLayout.ts";
import { materialParams, materialSettings, type ShaderParam } from "./materialSettings.ts";

const TEXT_ALIGNMENT = 8;
/** The size of a text comes before its letters, on 2 bytes. */
const TEXT_SIZE_BYTES = 2;

/** Values by name, for each material. */
type ByMaterial<Value> = ReadonlyMap<string, ReadonlyMap<string, Value>>;

export interface ModelChanges {
  readonly modelName: string;
  /** The new textures. The key says what the texture is for, such as "_va0". */
  readonly textures: ByMaterial<string>;
  /** The new texts of the settings, such as "use_replace_texture". */
  readonly settings?: ByMaterial<string>;
  /** The new values of the params of the shader. A value keeps its kind. */
  readonly params?: ByMaterial<ShaderParam>;
}

/** The params of the shader of a material, by name. */
export function readShaderParams(bytes: Uint8Array, materialName: string): Map<string, ShaderParam> {
  const file = openBfres(bytes);
  const params = materialParams(file, requireMaterial(file, materialName));
  return new Map(params.map(({ name, kind, value }) => [name, { kind, value }]));
}

/** Where a material is in the file. */
function requireMaterial(file: BfresBytes, name: string): number {
  const model = file.placeAt(HEADER.models);
  const materials = placesOf(file.placeAt(model + MODEL.materials), file.u16(model + MODEL.materialCount), MATERIAL.size);
  const found = materials.find((material) => file.textAt(material + MATERIAL.name) === name);
  if (found === undefined) {
    throw new Error(`the model has no material "${name}".`);
  }
  return found;
}

/** A field that must lead to another text. */
interface TextChange {
  readonly field: number;
  readonly text: string;
}

export function renameBfresModel(bytes: Uint8Array, changes: ModelChanges): Uint8Array {
  const file = openBfres(bytes);
  const { modelName } = changes;
  checkRename(file, modelName);
  // A file has its model twice in its name: "<name>.<name>".
  const fileName = `${modelName}.${modelName}`;
  const nameNode = file.placeAt(HEADER.modelNames) + DICTIONARY.nodes + DICTIONARY_NODE.size;
  const texts: TextChange[] = [
    { field: file.placeAt(HEADER.models) + MODEL.name, text: modelName },
    { field: nameNode + DICTIONARY_NODE.name, text: modelName },
    { field: HEADER.name, text: fileName },
    ...textureChanges(file, changes.textures),
    ...settingChanges(file, changes.settings ?? new Map()),
  ];
  const { copy, places } = withTexts(bytes, texts);
  const view = new DataView(copy.buffer);
  view.setUint32(HEADER.nameLetters, (places.get(fileName) ?? 0) + TEXT_SIZE_BYTES, true);
  view.setUint32(HEADER.fileSize, copy.length, true);
  writeNameNode(view, nameNode, modelName);
  writeParams(copy, file, changes.params ?? new Map());
  return copy;
}

function checkRename(file: BfresBytes, modelName: string): void {
  if (file.u16(HEADER.modelCount) !== 1 || file.u32(file.placeAt(HEADER.modelNames) + DICTIONARY.count) !== 1) {
    throw new Error("only a BFRES file of one model can be renamed.");
  }
  if (!/^[A-Za-z0-9_]+$/.test(modelName)) {
    throw new Error(`"${modelName}" cannot name a model: letters, digits and "_" only.`);
  }
}

function textureChanges(file: BfresBytes, textures: ByMaterial<string>): TextChange[] {
  return [...textures].flatMap(([materialName, bySampler]) => {
    const material = requireMaterial(file, materialName);
    const samplers = file.namesAt(material + MATERIAL.samplers).slice(0, file.u8(material + MATERIAL.textureCount));
    return [...bySampler].map(([sampler, text]) => {
      const index = samplers.indexOf(sampler);
      if (index < 0) {
        throw new Error(`the material "${materialName}" has no sampler "${sampler}".`);
      }
      return { field: file.placeAt(material + MATERIAL.textures) + PLACE_SIZE * index, text };
    });
  });
}

function settingChanges(file: BfresBytes, settings: ByMaterial<string>): TextChange[] {
  return [...settings].flatMap(([materialName, byName]) => {
    const own = materialSettings(file, requireMaterial(file, materialName));
    return [...byName].map(([name, text]) => {
      const setting = own.find((candidate) => candidate.name === name);
      if (setting === undefined) {
        throw new Error(`the material "${materialName}" has no render setting "${name}".`);
      }
      if (!setting.isText || setting.count !== 1) {
        throw new Error(`the setting "${name}" of "${materialName}" is not one text.`);
      }
      return { field: setting.values, text };
    });
  });
}

/**
 * Copies the file with the new texts at its end, and makes the fields lead to them. `places` says where each text is.
 */
function withTexts(bytes: Uint8Array, changes: readonly TextChange[]): { readonly copy: Uint8Array; readonly places: ReadonlyMap<string, number> } {
  const letters = new Map(changes.map(({ text }) => [text, new TextEncoder().encode(text)]));
  const places = new Map<string, number>();
  let end = alignUp(bytes.length, TEXT_ALIGNMENT);
  for (const [text, encoded] of letters) {
    places.set(text, end);
    // A text ends with a zero, which its size does not count.
    end += alignUp(TEXT_SIZE_BYTES + encoded.length + 1, TEXT_ALIGNMENT);
  }
  const copy = new Uint8Array(end);
  copy.set(bytes);
  const view = new DataView(copy.buffer);
  for (const [text, encoded] of letters) {
    const place = places.get(text) ?? 0;
    view.setUint16(place, encoded.length, true);
    copy.set(encoded, place + TEXT_SIZE_BYTES);
  }
  for (const { field, text } of changes) {
    view.setBigUint64(field, BigInt(places.get(text) ?? 0), true);
  }
  return { copy, places };
}

/**
 * Writes how the game finds the name in the list of the models. The list is a tree that compares one bit of the name.
 * With one name, this is its first bit that is 1, from the end of the name, and the side of that bit leads back to the
 * name.
 */
function writeNameNode(view: DataView, node: number, name: string): void {
  const letters = new TextEncoder().encode(name).toReversed();
  const byte = letters.findIndex((letter) => letter !== 0);
  const bit = 31 - Math.clz32((letters[byte] ?? 0) & -(letters[byte] ?? 0));
  view.setInt32(node + DICTIONARY_NODE.bit, 8 * byte + bit, true);
  view.setUint16(node + DICTIONARY_NODE.left, 0, true);
  view.setUint16(node + DICTIONARY_NODE.right, 1, true);
}

function writeParams(copy: Uint8Array, file: BfresBytes, params: ByMaterial<ShaderParam>): void {
  for (const [materialName, byName] of params) {
    const own = materialParams(file, requireMaterial(file, materialName));
    for (const [name, wanted] of byName) {
      const param = own.find((candidate) => candidate.name === name);
      if (param === undefined || param.kind !== wanted.kind || param.value.length !== wanted.value.length) {
        throw new Error(`the material "${materialName}" has no shader param "${name}" of that kind.`);
      }
      copy.set(wanted.value, param.place);
    }
  }
}
