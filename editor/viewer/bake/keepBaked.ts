/**
 * Keeps the baked groups right after each change of the mod.
 *
 * A piece has only one material, one palette, one size of cells and so on. So when one block of a baked group gets
 * another one, all its blocks get it. And when a
 * group cannot be one piece any more, it is not baked any more.
 */

import { isWriteBlock, voxelSolidOf } from "../blocks/voxelSolid.ts";
import { type ImportedModel, modelsOf } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withEachPlacement } from "../document/placementList.ts";
import { bakedMembers, withBakedApart } from "./bakedGroups.ts";
import { materialsOf, modelOfSolid, onlyMaterialOf } from "./blockMaterials.ts";
import { withScriptsOnPieces } from "./scriptsOnPieces.ts";

const SHARED = ["palette", "cellSize", "priority", "notAffectedByRain", "switchLinks"] as const;
type SharedName = (typeof SHARED)[number];

type SharedSettings = Pick<ModPlacement, SharedName>;

/** What a piece has only once. */
interface PieceSettings extends SharedSettings {
  readonly material: string;
}

/** `before` is the mod before the change. It tells which one of two different settings is the new one. */
export function withBakedKept(document: ModDocument, before: ModDocument | null = null): ModDocument {
  const names = new Set(document.placements.flatMap(({ baked, group }) => (baked === true && group !== undefined ? [group] : [])));
  const kept = [...names].reduce((mod, name) => withPieceKept(mod, name, before), document);
  return withScriptsOnPieces(kept, before);
}

function withPieceKept(document: ModDocument, name: string, before: ModDocument | null): ModDocument {
  const members = bakedMembers(document.placements, name);
  const models = modelsOf(document);
  if (members.length === 0 || !members.every(isWriteBlock)) {
    return withBakedApart(document, name);
  }
  const [first, ...others] = members.map((member) => settingsOf(member, models));
  if (first !== undefined && first !== null && others.every((settings) => settings !== null && areSame(first, settings))) {
    return document;
  }
  const old = settingsBefore(members, before, document);
  if (old === null) {
    return withBakedApart(document, name);
  }
  const settings = newSettings(members, old, before, models);
  return withEachPlacement(document, (placement) => (members.includes(placement) ? withSettings(placement, settings, models) : placement));
}

/** Null when the block has several materials. */
function settingsOf(block: ModPlacement, models: readonly ImportedModel[]): PieceSettings | null {
  const material = onlyMaterialOf(block, models);
  const { palette, cellSize, priority, notAffectedByRain, switchLinks } = block;
  return material === null ? null : { material, palette, cellSize, priority, notAffectedByRain, switchLinks };
}

/** What the piece had before the change. Null when no block was baked. */
function settingsBefore(members: readonly ModPlacement[], before: ModDocument | null, document: ModDocument): PieceSettings | null {
  const old = members.map(({ id }) => before?.placements.find((placement) => placement.id === id)).find((placement) => placement?.baked === true);
  return old === undefined ? null : settingsOf(old, modelsOf(before ?? document));
}

function areSame(first: PieceSettings, second: PieceSettings): boolean {
  return first.material === second.material && SHARED.every((name) => isSame(first[name], second[name]));
}

function isSame(first: PieceSettings[SharedName], second: PieceSettings[SharedName]): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

/** The settings of the piece after the change. A block that is not like the piece was has the new ones. */
function newSettings(members: readonly ModPlacement[], old: PieceSettings, before: ModDocument | null, models: readonly ImportedModel[]): PieceSettings {
  const newest = <Name extends SharedName>(name: Name): SharedSettings[Name] => {
    const newOne: SharedSettings = members.findLast((member) => !isSame(member[name], old[name])) ?? old;
    return newOne[name];
  };
  const materials = members.flatMap((member) => newMaterialOf(member, old.material, before, models) ?? []);
  return {
    material: materials.at(-1) ?? old.material,
    palette: newest("palette"),
    cellSize: newest("cellSize"),
    priority: newest("priority"),
    notAffectedByRain: newest("notAffectedByRain"),
    switchLinks: newest("switchLinks"),
  };
}

/** The material that the change gave to a block. A block that got another shape keeps the material of the piece. */
function newMaterialOf(block: ModPlacement, oldMaterial: string, before: ModDocument | null, models: readonly ImportedModel[]): string | undefined {
  const solid = voxelSolidOf(block);
  const old = before?.placements.find(({ id }) => id === block.id);
  const oldSolid = old === undefined ? undefined : voxelSolidOf(old);
  const hasSameShape = oldSolid !== undefined && oldSolid.form === solid.form && oldSolid.model === solid.model;
  return hasSameShape ? materialsOf(solid, models).find((material) => material !== oldMaterial) : undefined;
}

function withSettings(block: ModPlacement, settings: PieceSettings, models: readonly ImportedModel[]): ModPlacement {
  const own = settingsOf(block, models);
  if (own !== null && areSame(own, settings)) {
    return block;
  }
  const { material, ...shared } = settings;
  const solid = voxelSolidOf(block);
  const model = modelOfSolid(solid, models);
  return { ...block, ...shared, solid: model === undefined ? { ...solid, material } : { ...solid, partMaterials: model.elements.map(() => material) } };
}
