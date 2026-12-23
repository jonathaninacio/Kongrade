/**
 * The decor the game puts on a material of its terrain (tall grass, flowers, pebbles…), read from the user's game files
 * (nothing is stored here).
 *
 * Where it comes from (read in the game's files, 2026-12-04):
 * - "ClusteredRendering/MaterialSettings.alsarc.zs" holds placements ("Grass050Placement03"), each for a material
 *   ("MaterialName") and others ("AdditionalMaterials");
 * - "StaticSettings.ClusteredRenderingElementList" names decor models ("HillLevelSurfaceObj07");
 * - "DynamicSetting" (70 placements of 203) names decor models with a share each ("PlacementProportion"), a chance
 *   ("DynamicPlacementProbability") and at most how many ("PlacedModelsMaxNum").
 * What each does is not known. Seen in game (2026-12-04): Grass050, which has no "DynamicSetting", gets tall grass where
 * a mod's rains paint it, and the bare piece none.
 */

import { readByml } from "../formats/byml/bymlReader.ts";
import { BymlTypeCode, isBymlArray, isBymlHash, isBymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { readSarc } from "../formats/sarc.ts";
import type { GameFileSource } from "../maps/stageMapFile.ts";
import type { MaterialDecor, MaterialDecorPlacement } from "./materialDecorTypes.ts";

export type { MaterialDecor, MaterialDecorPlacement } from "./materialDecorTypes.ts";

const SETTINGS_ARCHIVE = "ClusteredRendering/MaterialSettings.alsarc.zs";
const SETTINGS_KIND = ".al__ClusteredRendering__MaterialSettings.bgyml";
/** The last part of a game reference, without its kind: "Work/…/HillLevelSurfaceObj07.al__…ModelSettings.gyml" → HillLevelSurfaceObj07. */
const REFERENCE_NAME = /([^/]+?)\.[A-Za-z_]+\.gyml$/;

function entry(value: BymlValue | null | undefined, key: string): BymlValue | undefined {
  return value !== null && isBymlHash(value) ? value.entries.get(key) : undefined;
}

function items(value: BymlValue | undefined): readonly BymlValue[] {
  return isBymlArray(value) ? value.items : [];
}

function nameOf(reference: BymlValue | undefined): string | null {
  return typeof reference === "string" ? (REFERENCE_NAME.exec(reference)?.[1] ?? null) : null;
}

function numberOf(value: BymlValue | undefined): number | null {
  if (!isBymlScalar(value)) {
    return null;
  }
  const view = new DataView(value.bytes.buffer, value.bytes.byteOffset, value.bytes.byteLength);
  switch (value.typeCode) {
    case BymlTypeCode.float32:
      return view.getFloat32(0, true);
    case BymlTypeCode.int32:
      return view.getInt32(0, true);
    case BymlTypeCode.uint32:
      return view.getUint32(0, true);
    default:
      return null;
  }
}

/** A placement read from its setting, or null when it is not one. */
export function readDecorPlacement(name: string, root: BymlValue | null): MaterialDecorPlacement | null {
  const material = nameOf(entry(root, "MaterialName"));
  if (material === null) {
    return null;
  }
  const models = (list: BymlValue | undefined): BymlValue[] => items(entry(list, "ClusteredRenderingElementList")).filter((item) => nameOf(entry(item, "ModelSetting")) !== null);
  const dynamic = entry(root, "DynamicSetting");
  return {
    name,
    material,
    others: items(entry(root, "AdditionalMaterials"))
      .map((item) => nameOf(entry(item, "MaterialName")))
      .filter((other): other is string => other !== null),
    fixed: models(entry(root, "StaticSettings")).map((item) => nameOf(entry(item, "ModelSetting")) ?? ""),
    growing:
      dynamic === undefined
        ? null
        : {
            models: models(dynamic).map((item) => ({ name: nameOf(entry(item, "ModelSetting")) ?? "", share: numberOf(entry(item, "PlacementProportion")) })),
            chance: numberOf(entry(dynamic, "DynamicPlacementProbability")),
            most: numberOf(entry(dynamic, "PlacedModelsMaxNum")),
          },
  };
}

/** Every placement of decor in the game, by name. */
export function readDecorPlacements(source: GameFileSource): MaterialDecorPlacement[] {
  if (!source.has(SETTINGS_ARCHIVE)) {
    return [];
  }
  const placements: MaterialDecorPlacement[] = [];
  for (const [member, data] of readSarc(source.readFile(SETTINGS_ARCHIVE)).files) {
    const name = member.endsWith(SETTINGS_KIND) ? member.slice(0, -SETTINGS_KIND.length) : member;
    const placement = readDecorPlacement(name, readByml(data).root);
    if (placement !== null) {
      placements.push(placement);
    }
  }
  return placements.sort((a, b) => a.name.localeCompare(b.name));
}

/** The placements of decor that name a material, as its own or as another of theirs. */
export function decorOf(placements: readonly MaterialDecorPlacement[], material: string): MaterialDecor {
  return { material, placements: placements.filter((placement) => placement.material === material || placement.others.includes(material)) };
}
