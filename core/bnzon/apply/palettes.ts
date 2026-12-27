/**
 * The palettes of a map. A palette says which materials the slots of a piece have, such as "Rock_Type_00".
 *
 * A map loads the palettes of its own list, and each piece names one of them by its key. ⚠️ The list has a limit:
 * beyond it, the game stops while it loads the map.
 */

import { fieldOf } from "../../formats/byml/bymlEdits.ts";
import { isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { referencedName } from "../../formats/byml/gameReferences.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { BymlRoot } from "../../patcher/dataFiles.ts";
import { PALETTE_LIMIT } from "../../voxel/materials/materialTypes.ts";
import {
  PALETTE_ARCHIVE,
  PALETTE_LIST_FIELD,
  paletteMember,
  presetReference,
  sceneOf,
  scenePaletteFile,
  type ScenePaletteFile,
} from "../../voxel/materials/palettes.ts";
import type { ScenarioSelection } from "../bnzonTypes.ts";
import { setAtPath } from "../fieldPath.ts";
import { asRoot } from "./bymlFields.ts";
import { selectedPositions } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";

/** The palettes of a scene. A scene is what the game loads for one or several scenarios of a map. */
interface ScenePalettes {
  readonly scene: string;
  readonly file: string;
  readonly member: string;
  readonly root: BymlRoot;
  /** The palette of each key. Null: the value of the key does not name a palette. */
  readonly paletteByKey: ReadonlyMap<string, string | null>;
}

/** Makes the palette available in the scenarios of a map. Gives the key that the pieces name it by. */
export function usePalette(run: PatchRun, stageName: string, selection: ScenarioSelection, palette: string): string {
  if (!readSarc(run.source.readFile(PALETTE_ARCHIVE)).files.has(paletteMember(palette))) {
    throw new Error(`the game has no palette "${palette}" (no material preset of that name in ${PALETTE_ARCHIVE}).`);
  }
  const scenes = palettesOf(run, stageName, selection);
  const key = sharedKey(scenes, palette) ?? palette;
  for (const scene of scenes) {
    if (scene.paletteByKey.get(key) !== palette) {
      addPalette(run, scene, key, palette);
    }
  }
  return key;
}

/** The key that every scene already has for this palette. */
function sharedKey(scenes: readonly ScenePalettes[], palette: string): string | undefined {
  const keys = scenes.map(({ paletteByKey }) => [...paletteByKey].find(([, named]) => named === palette)?.[0]);
  return keys.every((key) => key === keys[0]) ? keys[0] : undefined;
}

function palettesOf(run: PatchRun, stageName: string, selection: ScenarioSelection): ScenePalettes[] {
  const scenes = new Map<string, ScenePalettes>();
  for (const position of [...selectedPositions(run, stageName, selection)].sort((a, b) => a - b)) {
    const scene = sceneOf(run.source, stageName, position + 1);
    const where = scene === null ? null : scenePaletteFile(run.source, scene);
    if (scene === null || where === null) {
      throw new Error(`scenario ${position + 1} of "${stageName}" has no palette list: a piece cannot choose its palette there.`);
    }
    if (!scenes.has(scene)) {
      scenes.set(scene, { scene, ...where, ...readPalettes(run, scene, where) });
    }
  }
  return [...scenes.values()];
}

function readPalettes(run: PatchRun, scene: string, where: ScenePaletteFile): Pick<ScenePalettes, "root" | "paletteByKey"> {
  const root = run.dataFiles.getDocument(where.file, where.member);
  const list = fieldOf(root, PALETTE_LIST_FIELD);
  if (!isBymlHash(list)) {
    throw new Error(`the scene "${scene}" has no "${PALETTE_LIST_FIELD}".`);
  }
  return { root, paletteByKey: new Map([...list.entries].map(([key, reference]) => [key, referencedName(reference)])) };
}

function addPalette(run: PatchRun, { scene, file, member, root, paletteByKey }: ScenePalettes, key: string, palette: string): void {
  const count = paletteByKey.size + 1;
  if (paletteByKey.has(key)) {
    throw new Error(`the scene "${scene}" already has a palette key "${key}", for "${paletteByKey.get(key) ?? "?"}": "${palette}" cannot take it.`);
  }
  if (count > PALETTE_LIMIT) {
    throw new Error(
      `the scene "${scene}" would hold ${count} palettes (${[...paletteByKey.keys(), key].join(", ")}); ` +
        `the game crashes at loading past ${PALETTE_LIMIT}. Choose palettes the mods already use, or fewer palettes.`,
    );
  }
  run.dataFiles.setDocument(file, member, asRoot(setAtPath(root, [PALETTE_LIST_FIELD, key], presetReference(palette)), member));
  run.report.push(`${scene}: palette "${key}" (${palette}) added (${count} of ${PALETTE_LIMIT}).`);
}
