/**
 * The materials for the AI, as the material window offers them (editor/renderer/materialPicker.ts; 
 * the same sheet for the person and the AI, "all the details that let the AI decide"): a
 * palette's slots, each with its sheet in words (editor/viewer/materialDescription.ts), and a material chosen where the
 * window lets the user choose one, with the same functions and the same refusals:
 * - a Write block's material (not a model's: it keeps its elements'; an Erase block has none, a Dig block's is one of
 *   the Write blocks', aiCommands.ts `withBlockChanged`), its palette with it;
 * - a custom rain's material, with the palette it was picked in;
 * - a slot of a copied voxel piece (its palette changes with it: the piece's other slots then take that palette);
 * - an element of an imported model, from a copy of that model (every copy of the model takes it).
 * Past PALETTE_LIMIT palettes in the scene, the window only warns: so does the AI's answer.
 */

import { PALETTE_LIMIT, type VoxelMaterialLook, type VoxelMaterialPresets, type VoxelMaterialSheet } from "../../core/voxel/voxelMaterialTypes.ts";
import type { CapturedElement, CatalogueAsset } from "./assetCatalogue.ts";
import { describeMaterial, materialColour, materialOfSlot, paletteSlots, type Rgb } from "./materialDescription.ts";
import {
  customRainOf,
  isCustomRain,
  isModelPlacement,
  isVoxelSolid,
  modelOfPlacement,
  modelsOf,
  voxelSolidOf,
  withCustomRain,
  withModel,
  withPlacementMaterialChoice,
  withVoxelSolid,
  type ModDocument,
  type ModPlacement,
} from "./modDocument.ts";
import type { DecodedTexture } from "./sceneData.ts";

/** What is read from the game for the materials (the material window's source has the same). */
export interface MaterialReader {
  palettes(): Promise<VoxelMaterialPresets>;
  sheet(material: string): Promise<VoxelMaterialSheet>;
  look(material: string): Promise<VoxelMaterialLook>;
  texture(name: string): Promise<DecodedTexture | null>;
}

/**
 * The scene whose palettes a sublayer mod's pieces join: the floor above is chosen at installation, so the palettes
 * are counted against the rhinodrome's (the map the sublayers are made and tested under, scenario 3).
 */
export const SUBLAYER_PALETTE_SCENE = { stage: "RaceLevelStage", scenario: 3 } as const;

/** The map and scenario whose palettes the mod's scene holds already. */
export function paletteSceneOf(document: ModDocument): { readonly stage: string; readonly scenario: number } {
  return document.kind === "gameLayer" ? { stage: document.stage, scenario: document.scenario } : SUBLAYER_PALETTE_SCENE;
}

/** The palettes the mod's scene would hold if copy `id` took `palette`: the scene's and those of the mod's pieces. */
export function scenePaletteCount(
  document: ModDocument,
  scene: readonly string[],
  id: string,
  palette: string,
  assetOf: (placement: ModPlacement) => CatalogueAsset | undefined,
  ownPaletteOf: (asset: CatalogueAsset, element: CapturedElement) => string | undefined,
): number {
  const held = new Set(scene);
  held.add(palette);
  for (const placement of document.placements) {
    // A Write block is a piece of its own palette.
    if (placement.id !== id && isVoxelSolid(placement) && voxelSolidOf(placement).effect === "write" && placement.palette !== undefined) {
      held.add(placement.palette);
      continue;
    }
    const asset = placement.id === id ? undefined : assetOf(placement);
    if (asset === undefined) {
      continue;
    }
    for (const element of [asset.element, ...asset.parts]) {
      const own = element.list === "VoxelObjList" ? (placement.palette ?? ownPaletteOf(asset, element)) : undefined;
      if (own !== undefined) {
        held.add(own);
      }
    }
  }
  return held.size;
}

/** The window's warning past PALETTE_LIMIT palettes (strings.ts `tooManyPalettes`), or null. */
export function paletteWarning(count: number): string | null {
  return count > PALETTE_LIMIT
    ? `With this palette, the scene would hold ${count} palettes: the game crashes at loading past ${PALETTE_LIMIT}, and the patcher refuses it.`
    : null;
}

/**
 * The material window's lists for the AI. No palette: the palettes (those the mod's scene holds first). A palette:
 * its slots (a type's materials in order, the types it does not list from the game's default preset), each with its
 * sheet in the window's words; `type` keeps one type only ("Rock", "Grass"…).
 */
export async function materialList(reader: MaterialReader, palette: unknown, type: unknown, scene: readonly string[]): Promise<object> {
  const palettes = await reader.palettes();
  const names = Object.keys(palettes).sort((a, b) => a.localeCompare(b));
  if (palette === undefined || palette === null) {
    return {
      palettes: [...scene.filter((name) => names.includes(name)), ...names.filter((name) => !scene.includes(name))],
      inScene: scene,
      note: "list_materials with a palette gives its slots and what each material does; set_material takes a slot of a palette.",
    };
  }
  if (typeof palette !== "string" || !names.includes(palette)) {
    throw new Error(`The game has no palette ${String(palette)}: list_materials without a palette lists them.`);
  }
  let slots = paletteSlots(palettes, palette);
  if (type !== undefined && type !== null) {
    const types = [...new Set(slots.map((entry) => entry.type))];
    if (typeof type !== "string" || !types.includes(type)) {
      throw new Error(`type must be one of ${types.join(", ")}.`);
    }
    slots = slots.filter((entry) => entry.type === type);
  }
  const colours = new Map<string, Promise<Rgb | null>>();
  const colourOf = (material: string): Promise<Rgb | null> => {
    let made = colours.get(material);
    if (made === undefined) {
      made = reader
        .look(material)
        .then(async (look) => materialColour(look, look.texture === null ? null : await reader.texture(look.texture)))
        .catch(() => null);
      colours.set(material, made);
    }
    return made;
  };
  const sentence = (lines: readonly string[]): string => lines.join(". ");
  const materials: object[] = [];
  for (const { slot, type: slotType, material } of slots) {
    let sheet: VoxelMaterialSheet;
    try {
      sheet = await reader.sheet(material);
    } catch {
      materials.push({ slot, material, type: slotType, sheet: "The game's files say nothing of it." });
      continue;
    }
    const described = describeMaterial(sheet, await colourOf(material), sheet.innerMaterial === null ? null : await colourOf(sheet.innerMaterial));
    const dug = described.whenDug;
    materials.push({
      slot,
      material,
      type: described.type ?? slotType,
      colour: described.colour?.name ?? null,
      whenDug: typeof dug === "string" ? dug : dug.colour === null ? dug.material : `${dug.colour.name} (${dug.material})`,
      edible: described.edible,
      breaking: sentence(described.breaking),
      dk: sentence(described.dk),
      feel: sentence(described.feel),
      danger: described.danger.length === 0 ? "None" : sentence(described.danger),
      ...(described.other.length === 0 ? {} : { other: sentence(described.other) }),
    });
  }
  return { palette, materials };
}

/** What a material is chosen with: the window's state the choice depends on. */
export interface MaterialContext {
  readonly palettes: VoxelMaterialPresets;
  /** The palettes the mod's scene holds already. */
  readonly scene: readonly string[];
  /** A copy's voxel piece slots ("Rock_Type_00"…), as its Properties list them; null: it has no voxel piece. */
  readonly pieceSlots: (placement: ModPlacement) => readonly string[] | null;
  readonly assetOf: (placement: ModPlacement) => CatalogueAsset | undefined;
  readonly ownPaletteOf: (asset: CatalogueAsset, element: CapturedElement) => string | undefined;
}

/** A material chosen: the document with it, what took it, the game's material, and the window's warning (or null). */
export interface MaterialChosen {
  readonly document: ModDocument;
  readonly changed: string;
  readonly material: string;
  readonly warning: string | null;
}

/**
 * The document with a material chosen, as the material window's Choose: `materialSlot` of `palette` (one of its
 * slots, as list_materials gives them), for the element `id`; a copied piece's own slot in `pieceSlot`, an imported
 * model's element (its number, from 0) in `element`.
 */
export function withMaterialChosen(document: ModDocument, id: unknown, input: Readonly<Record<string, unknown>>, context: MaterialContext): MaterialChosen {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${String(id)}.`);
  }
  const palette = input["palette"];
  const slot = input["materialSlot"];
  if (typeof palette !== "string" || context.palettes[palette] === undefined) {
    throw new Error(`palette must be one of the game's palettes: see list_materials.`);
  }
  if (typeof slot !== "string") {
    throw new Error(`materialSlot must be a slot of the palette, such as "Rock_Type_00": see list_materials with the palette.`);
  }
  const material = materialOfSlot(context.palettes, palette, slot);
  if (material === null) {
    throw new Error(`The palette ${palette} has no slot ${slot}: see list_materials with the palette.`);
  }
  const countWith = (tried: string): number => scenePaletteCount(document, context.scene, placement.id, tried, context.assetOf, context.ownPaletteOf);
  if (isVoxelSolid(placement)) {
    const solid = voxelSolidOf(placement);
    if (solid.effect !== "write") {
      throw new Error(
        solid.effect === "dig"
          ? "A Dig block takes away one of the mod's Write blocks' materials: choose it with set_block material."
          : "Only a Write block has a material here: an Erase block takes away every material.",
      );
    }
    if (solid.form === "model") {
      // Properties' line of that element of its model: for this block only.
      const model = modelsOf(document).find((candidate) => candidate.id === solid.model);
      if (model === undefined) {
        throw new Error("The model this block takes the form of is not in the mod.");
      }
      const index = input["element"];
      if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= model.elements.length) {
        throw new Error(`A Write block of a model takes one material per element of its model: give element, 0 to ${model.elements.length - 1}: ${model.elements.map((each, at) => `${at} ${each.name}`).join(", ")}.`);
      }
      const partMaterials = model.elements.map((_, at) => (at === index ? slot : (solid.partMaterials?.[at] ?? null)));
      return { document: withVoxelSolid(document, placement.id, { ...solid, partMaterials }, palette), changed: `${placement.id}, element ${index}`, material, warning: paletteWarning(countWith(palette)) };
    }
    return { document: withVoxelSolid(document, placement.id, { ...solid, material: slot }, palette), changed: placement.id, material, warning: paletteWarning(countWith(palette)) };
  }
  if (isCustomRain(placement)) {
    const rain = customRainOf(placement);
    // A rain adds no palette to the scene: the pieces keep theirs.
    const kept = rain.palette ?? context.scene[0] ?? "";
    return { document: withCustomRain(document, placement.id, { ...rain, material: slot, palette }), changed: placement.id, material, warning: paletteWarning(countWith(kept)) };
  }
  if (isModelPlacement(placement)) {
    const model = modelOfPlacement(document, placement);
    if (model === null) {
      throw new Error("The model this copy places is not in the mod.");
    }
    const index = input["element"];
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= model.elements.length) {
      throw new Error(`element must be the number of one of the model's elements, 0 to ${model.elements.length - 1}: ${model.elements.map((each, at) => `${at} ${each.name}`).join(", ")}.`);
    }
    const changed = withModel(document, {
      ...model,
      elements: model.elements.map((each, at) => (at === index ? { ...each, material: slot, palette } : each)),
    }).document;
    // A model's palette is only shown: the scene keeps its pieces' palettes (as in Import).
    return { document: changed, changed: `${model.name}, element ${index}`, material, warning: paletteWarning(context.scene.length) };
  }
  const slots = context.pieceSlots(placement);
  const asset = context.assetOf(placement);
  if (slots === null || asset === undefined) {
    throw new Error("This element has no material to choose: only Write blocks, custom rains, copies of voxel pieces and copies of imported models have one.");
  }
  const own = input["pieceSlot"];
  if (typeof own !== "string" || !slots.includes(own)) {
    throw new Error(`pieceSlot must be one of the piece's slots: ${slots.length === 0 ? "none is read yet" : slots.join(", ")}.`);
  }
  const ownPalette = context.ownPaletteOf(asset, asset.element) ?? null;
  return {
    document: withPlacementMaterialChoice(document, placement.id, own, slot, palette === ownPalette ? null : palette),
    changed: placement.id,
    material,
    warning: paletteWarning(countWith(palette)),
  };
}
