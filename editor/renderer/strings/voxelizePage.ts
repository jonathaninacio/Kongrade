/** The texts of the Voxelize environment. */

import type { MaterialTagName } from "../../viewer/materials/materialTags.ts";
import { counted } from "./counted.ts";

/** What a card says of a material in one or two words. */
const MATERIAL_TAGS: Readonly<Record<MaterialTagName, string>> = {
  edible: "Edible",
  gold: "Gold",
  burns: "Burns DK",
  spiky: "Hurts DK",
  poisonous: "Poisonous",
  deadly: "Kills DK",
  shocks: "Shocks DK",
  cold: "Cold",
  sticky: "Sticky",
  slippery: "Slippery",
  slowsDown: "Slows DK down",
  bouncy: "Bouncy",
  explodes: "Explodes",
  givesWay: "Gives way",
  unbreakable: "Unbreakable",
  veryHard: "Very hard",
  breaksWithHits: "Breaks with hits",
  breaksEasily: "Breaks easily",
};

/** Nothing takes "0.0 s". The times are written with one decimal. */
const SHORTEST_TIME = 0.1;

export const voxelizeTexts = {
  /** The Voxelize environment. */
  voxelizePage: {
    welcome: {
      title: "Turn your 3D model into voxels",
      help: "It becomes ground of the game. DK can walk on it and break it.",
      drop: "Drop your STL files here",
      choose: "or click to choose them",
      parts: "Several files make one model. Each file can have its own material.",
    },
    models: "My models",
    partCount: (count: number): string => counted(count, "part"),
    newModel: "New model",
    addPart: "Add a part",
    dropOrClick: "Drop STL files here, or click",
    defaultName: "My model",
    nameHelp: "The name of the model. It is also its name in the catalogue of Create.",
    deleteModel: "Delete",
    cancel: "Cancel",
    confirmDelete: (name: string): string => `Delete the model "${name}"? Its copies in your maps stay.`,

    size: "Size",
    sides: { width: "Width", height: "Height", depth: "Depth" },
    sizeHelp: "Change one, and the others follow.",
    lying: "Is it lying on its side?",
    standUp: "Stand it up",
    standUpHelp: "Turns the model by a quarter. Click again until it stands well.",

    voxelSize: "Voxel size",
    moreDetails: "More details",
    lighterMod: "Lighter mod",
    tooManyVoxels: "Too many voxels. Choose larger voxels, or make the model smaller.",

    parts: "Parts",
    partsHelp: "Each file is one part, with its own material. All the materials come from the same world of the game.",
    removePart: "Take this part out",
    materialHelp: "Choose the material of this part",
    moreFacts: "What this material does",
    holes: (part: string): string =>
      `“${part}” has holes in its surface. In the game, its inside may be wrong. Close the holes in your 3D program.`,
    otherWorld: (parts: readonly string[]): string =>
      `All the materials of a model come from one world. The new world does not have the material of ${parts.map((part) => `“${part}”`).join(", ")}. Plain rock was chosen instead.`,

    voxelize: "Voxelize",
    voxelizing: "Making the voxels…",
    voxelsMade: (seconds: number): string => `Voxels made in ${Math.max(SHORTEST_TIME, seconds).toFixed(1)} s.`,
    noVoxels: "No voxel was made. The model is too thin for this voxel size, or it has holes.",
    keepVoxels: "Go back to the voxels that were there",

    voxels: "Voxels",
    dimensions: (sides: readonly string[]): string => `${sides.join(" × ")} m`,
    metres: (size: number): string => `${size} m`,
    again: "Voxelize again",
    againHelp: "Goes back to your 3D model, to change its size, its voxels or its parts.",
    materials: "Materials",
    place: "Place it in the map",
    needsMod: "Make a mod first (New). Then click the card of your model, and click in the map.",
    broughtToCatalogue: (name: string): string => `"${name}" is now in your catalogue too.`,

    readError: (file: string, message: string): string => `${file}: ${message}`,
    notStl: (file: string): string => `${file}: only .stl files can be used.`,
    tooManyParts: (most: number): string => `A model has ${most} parts at most. The other files were left out.`,
    noDonkeyKong: (reason: string): string => `DK cannot be shown: ${reason}`,
    tags: MATERIAL_TAGS,

    // The copies of a model in Create.
    copyHelp: "A copy of one of your own 3D models. You can move, turn and stretch it. Change its materials here, and its model in Voxelize. The rains of the mod fall on it too.",
    copyMaterialHelp: "The material of this element. Click to choose another one. All the copies of the model change with it.",
    copyModel: "Model",
    copyCell: "Cell size",
    editInVoxelize: "Edit in Voxelize",
    missingModel: "Its model is no longer in the mod.",
  },
};
