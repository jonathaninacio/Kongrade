/**
 * Reads the settings that say which decor the game puts on each material.
 *
 * ⚠️ It is not known what each of these settings does. A setting can have no `DynamicSetting`, and the grass still
 * grows on the ground that a rain of a mod paints with its material.
 */

import { fieldOf, itemsOf } from "../../formats/byml/bymlEdits.ts";
import { numberOf } from "../../formats/byml/bymlNumbers.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import type { BymlValue } from "../../formats/byml/bymlTypes.ts";
import { referencedName } from "../../formats/byml/gameReferences.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { GrowingDecor, MaterialDecor, MaterialDecorPlacement } from "./decorTypes.ts";

const SETTINGS_ARCHIVE = "ClusteredRendering/MaterialSettings.alsarc.zs";
const SETTINGS_SUFFIX = ".al__ClusteredRendering__MaterialSettings.bgyml";

/** Null: the setting names no material. */
export function readDecorPlacement(name: string, root: BymlValue | undefined): MaterialDecorPlacement | null {
  const material = referencedName(fieldOf(root, "MaterialName"));
  return material === null
    ? null
    : {
        name,
        material,
        others: itemsOf(fieldOf(root, "AdditionalMaterials")).flatMap((other) => referencedName(fieldOf(other, "MaterialName")) ?? []),
        fixed: readModels(fieldOf(root, "StaticSettings")).map((model) => model.name),
        growing: readGrowingDecor(fieldOf(root, "DynamicSetting")),
      };
}

function readGrowingDecor(setting: BymlValue | undefined): GrowingDecor | null {
  return setting === undefined
    ? null
    : {
        models: readModels(setting),
        chance: numberOf(fieldOf(setting, "DynamicPlacementProbability")) ?? null,
        most: numberOf(fieldOf(setting, "PlacedModelsMaxNum")) ?? null,
      };
}

function readModels(setting: BymlValue | undefined): GrowingDecor["models"] {
  return itemsOf(fieldOf(setting, "ClusteredRenderingElementList")).flatMap((model) => {
    const name = referencedName(fieldOf(model, "ModelSetting"));
    return name === null ? [] : [{ name, share: numberOf(fieldOf(model, "PlacementProportion")) ?? null }];
  });
}

/** All the settings of the game, by name. */
export function readDecorPlacements(source: GameFileSource): MaterialDecorPlacement[] {
  if (!source.has(SETTINGS_ARCHIVE)) {
    return [];
  }
  return [...readSarc(source.readFile(SETTINGS_ARCHIVE)).files]
    .flatMap(([member, data]) => readDecorPlacement(shortName(member), readByml(data).root ?? undefined) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name));
}

function shortName(member: string): string {
  return member.endsWith(SETTINGS_SUFFIX) ? member.slice(0, -SETTINGS_SUFFIX.length) : member;
}

export function decorOf(placements: readonly MaterialDecorPlacement[], material: string): MaterialDecor {
  return { material, placements: placements.filter((placement) => placement.material === material || placement.others.includes(material)) };
}
