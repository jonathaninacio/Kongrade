/**
 * Makes the eyes and the legs of a character with a silhouette. They are the ones of the game, with the colours of the
 * body.
 *
 * Their skin has a material without textures. In the game, the code of the voxel characters gives it the textures of
 * the body when the character starts. The carrier has another class, so this code does not run for it. The copies then
 * name the textures themselves, and take the numbers that the shader of the body computes with.
 */

import type { ShaderParam } from "../../formats/bfres/materialSettings.ts";
import { readShaderParams, renameBfresModel } from "../../formats/bfres/renamedModel.ts";
import { fieldOf, objectsOf, withFields } from "../../formats/byml/bymlEdits.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import type { BymlHash, BymlValue } from "../../formats/byml/bymlTypes.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { type ActorPackFiles, componentMember, joinedPacks, makeActorPack, memberLike } from "../actors/actorPack.ts";
import { type GameActor, openGameActor, requireComponent } from "../actors/gameActor.ts";
import { CREATOR_LIST, EYES_CLASS, type FaceNames, type Hold, holdField, LEGS_CLASS, SUB_ACTOR } from "./silhouetteTypes.ts";
import type { SilhouetteNpc } from "./voxelNpc.ts";

/** The material of the skin, and the names of its colour and of its relief. */
const SKIN = "Mt_Replace";
const SKIN_COLOUR = "_va0";
const SKIN_RELIEF = "_vn0";
/** With these settings at "1", the skin waits for textures that the code gives. */
const WAITS_FOR_TEXTURES = ["use_replace_texture", "use_auto_replace_texture"];
/** In the params of the skin, the number of the material of the body. */
const MATERIAL_ID = "material_id";

/** The class of eyes that do not need a voxel character to hold them. */
const FREE_EYES_CLASS = "LiveActor";

/** The parts that the game makes with a character, such as its eyes, its legs or its ears. */
function partsOf(game: GameActor): readonly BymlHash[] {
  return objectsOf(requireComponent(game, SUB_ACTOR).root.entries.get(CREATOR_LIST));
}

function hasClass(part: BymlHash, className: string): boolean {
  return part.entries.get("ClassName") === className;
}

/** The names of the eyes and of the legs of the mod. "VoxelNPCEyeCenter" becomes "<actor>EyeCenter". */
export function faceNames(game: GameActor, actorName: string): FaceNames {
  const archives = partsOf(game)
    .filter((part) => hasClass(part, EYES_CLASS) || hasClass(part, LEGS_CLASS))
    .map((part) => part.entries.get("ArchiveName"))
    .filter((archive) => typeof archive === "string");
  return new Map(archives.map((archive) => [archive, `${actorName}${archive.replace(/^VoxelNPC/, "")}`]));
}

/** A part of the game, with the name that it has in the mod. */
function renamedPart(part: BymlHash, face: FaceNames): BymlHash | undefined {
  const archive = part.entries.get("ArchiveName");
  const name = typeof archive === "string" ? face.get(archive) : undefined;
  return name === undefined ? undefined : withFields(part, [["ArchiveName", name], ["ObjectName", name]]);
}

/** The eyes and the legs, as the list of the carrier has them. Without `eyesHold`, something else holds the eyes. */
export function faceParts(game: GameActor, face: FaceNames, eyesHold: Hold | null): BymlHash[] {
  return partsOf(game).flatMap((part) => {
    const renamed = renamedPart(part, face) ?? part;
    if (hasClass(part, EYES_CLASS)) {
      return eyesHold === null ? [] : [withFields(renamed, [holdField(eyesHold)])];
    }
    return hasClass(part, LEGS_CLASS) ? [renamed] : [];
  });
}

/** The eyes, as the list of the body has them. */
export function freeEyesPart(game: GameActor, face: FaceNames): BymlHash {
  const eyes = partsOf(game).find((part) => hasClass(part, EYES_CLASS));
  const renamed = eyes === undefined ? undefined : renamedPart(eyes, face);
  if (renamed === undefined) {
    throw new Error(`the actor "${game.name}" of the game makes no eyes.`);
  }
  return withFields(renamed, [["ClassName", FREE_EYES_CLASS]]);
}

/** The colours of the eyes and of the legs. */
export interface FaceColours {
  /** The textures of the skin. */
  readonly textures: ReadonlyMap<string, string>;
  /** The numbers that the shader of the body computes with. */
  readonly params: ReadonlyMap<string, ShaderParam>;
}

/** `colour` is a voxel material of the game. Without it, the face has the textures of the body of the character. */
export function readFaceColours(source: GameFileSource, body: BymlHash, material: SilhouetteNpc["material"], colour: string | undefined): FaceColours {
  return {
    textures: materialTextures(source, colour === undefined ? material : { name: colour, kind: "Material" }),
    params: bodyParams(source, body, material.name),
  };
}

/** The textures of a voxel material of the game. The settings of its shader name them. */
function materialTextures(source: GameFileSource, { name, kind }: SilhouetteNpc["material"]): Map<string, string> {
  const path = `Voxel/VoxelMaterial/${name}.vmat.zs`;
  if (kind !== "Material" || !source.has(path)) {
    throw new Error(`the material "${name}" is not a voxel material of the game: the eyes and legs cannot take its colour.`);
  }
  const shader = readSarc(source.readFile(path)).files.get(`${name}.al__VoxelMaterialShaderType.bgyml`);
  const root = shader === undefined ? undefined : (readByml(shader).root ?? undefined);
  const texture = (key: string): string => {
    const found = fileNameOf(fieldOf(root, key), ".ftxb");
    if (!source.has(`Tex/${found}.bntx.zs`)) {
      throw new Error(`the voxel material "${name}" names no texture "${key}" of the game.`);
    }
    return found;
  };
  return new Map([[SKIN_COLOUR, texture("BaseColorTextureName")], [SKIN_RELIEF, texture("PackNRMTextureName")]]);
}

/** The name of a file, without its folders and its extension. */
function fileNameOf(path: BymlValue | undefined, extension: string): string {
  const name = typeof path === "string" ? (path.split("/").at(-1) ?? "") : "";
  return name.endsWith(extension) ? name.slice(0, -extension.length) : name;
}

/**
 * The body is drawn with a material of a model of the game, and this material has the name of the voxel material in it.
 */
function bodyParams(source: GameFileSource, body: BymlHash, materialName: string): Map<string, ShaderParam> {
  const resource = body.entries.get("MaterialResource");
  const name = fileNameOf(resource, ".fmdb");
  const path = `Model/${name}.${name}.bfres.zs`;
  if (name === "" || !source.has(path)) {
    throw new Error(`the body's material model "${String(resource)}" is not in the game.`);
  }
  return readShaderParams(source.readFile(path), `Mt_${materialName}`);
}

/** Makes the actor and the model of the eyes, or of the legs. */
export function facePack(source: GameFileSource, gameArchive: string, actorName: string, colours: FaceColours, materialId: number | undefined): ActorPackFiles {
  const game = openGameActor(source, gameArchive);
  const setting = requireComponent(game, "Model");
  const gameModel = setting.root.entries.get("ModelArcName");
  const gamePath = typeof gameModel === "string" ? `Model/${gameModel}.${gameModel}.bfres.zs` : "";
  if (!source.has(gamePath)) {
    throw new Error(`the model of "${gameArchive}" is not in the game.`);
  }
  const path = `Model/${actorName}.${actorName}.bfres.zs`;
  if (source.has(path)) {
    throw new Error(`the game already has a model "${actorName}": the mod's needs a name of its own.`);
  }
  const model = source.readFile(gamePath);
  const params = skinParams(gameArchive, readShaderParams(model, SKIN), colours.params, materialId);
  const data = renameBfresModel(model, {
    modelName: actorName,
    textures: new Map([[SKIN, colours.textures]]),
    settings: new Map([[SKIN, new Map(WAITS_FOR_TEXTURES.map((name) => [name, "0"]))]]),
    params: new Map([[SKIN, params]]),
  });
  const root = withFields(setting.root, [["ModelArcName", actorName]]);
  const pack = makeActorPack(source, game, actorName, {
    members: [memberLike("Model", componentMember("Model", actorName, "ModelParam"), root, setting, game.packPath)],
  });
  const modelFile: ActorPackFiles = {
    files: new Map([[path, data]]),
    sizeTemplates: new Map([[path, gamePath]]),
    packMemberTemplates: new Map(),
    preloadPaths: [],
  };
  return joinedPacks([pack, modelFile]);
}

/** The new numbers of the skin. They are the ones of the body that the skin also has. */
function skinParams(
  gameArchive: string,
  skin: ReadonlyMap<string, ShaderParam>,
  body: ReadonlyMap<string, ShaderParam>,
  materialId: number | undefined,
): Map<string, ShaderParam> {
  const isInSkin = (name: string, { kind, value }: ShaderParam): boolean => {
    const own = skin.get(name);
    return own?.kind === kind && own.value.length === value.length;
  };
  const params = new Map([...body].filter(([name, param]) => isInSkin(name, param)));
  if (materialId !== undefined) {
    const own = skin.get(MATERIAL_ID);
    if (own?.value.length !== 4) {
      throw new Error(`the skin of "${gameArchive}" has no "${MATERIAL_ID}" to set.`);
    }
    const value = new Uint8Array(4);
    new DataView(value.buffer).setInt32(0, materialId, true);
    params.set(MATERIAL_ID, { kind: own.kind, value });
  }
  return params;
}
