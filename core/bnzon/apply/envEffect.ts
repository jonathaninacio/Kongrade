/**
 * Makes a level load an ambient effect of the game, such as falling snow. An area of the map can then show it.
 */

import { fieldOf, listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlDocument, type BymlHash, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { writeByml } from "../../formats/byml/bymlWriter.ts";
import { readSarc, writeSarc } from "../../formats/sarc.ts";
import type { UseEnvEffectOperation } from "../moodTypes.ts";
import { selectedPositions } from "./mapObjects.ts";
import type { PatchRun } from "./patchRun.ts";
import { addPreloadLines, preloadListName } from "./preloads.ts";

type Members = Map<string, Uint8Array>;

/** The member of a scene pack that describes an effect. In the game, it only has the name of the effect. */
function effectMember(effect: string): string {
  return `Component/Effect/${effect}.al__Actor__EffectParam.bgyml`;
}

export function useEnvEffect(run: PatchRun, { map, effect }: UseEnvEffectOperation): void {
  const effectFile = `Effect/${effect}.Nin_Ounce_NVN2.esetb.byml.zs`;
  if (!run.source.has(effectFile)) {
    throw new Error(`the game has no ambient effect "${effect}" (no "${effectFile}").`);
  }
  const numbers = [...selectedPositions(run, map, "all")].sort((a, b) => a - b).map((position) => position + 1);
  const packs = numbers.map((number) => `Pack/SceneParam/${map}Scenario${String(number).padStart(2, "0")}.pack.zs`).filter((pack) => run.source.has(pack));
  if (packs.length === 0) {
    throw new Error(`the game has no scene settings for "${map}" (Pack/SceneParam/${map}ScenarioNN.pack).`);
  }
  for (const pack of packs) {
    const archive = readSarc(run.newFiles.get(pack) ?? run.source.readFile(pack));
    const members: Members = new Map(archive.files);
    addToSettings(members, effect, pack);
    if (!members.has(effectMember(effect))) {
      members.set(effectMember(effect), describeEffect(members, effect, pack));
    }
    run.newFiles.set(pack, writeSarc(members, archive.hashMultiplier));
  }
  numbers.forEach((number) => addPreloadLines(run, preloadListName(map, number), [effectMember(effect)]));
  run.report.push(`${map}: ambient effect ${effect} loaded (${packs.length} scene setting(s)).`);
}

/** The root of a document, which must be an object. Null when it is not. */
function rootOf({ root }: BymlDocument): BymlHash | null {
  return root !== null && isBymlHash(root) ? root : null;
}

/** Adds the effect to the ones that the scene uses. */
function addToSettings(members: Members, effect: string, pack: string): void {
  const [name, data] = [...members].find(([member]) => /^Stage\/Component\/EnvironmentalEffectSettings\/.+\.bgyml$/.test(member)) ?? [];
  if (name === undefined || data === undefined) {
    throw new Error(`${pack} has no ambient effect settings (Stage/Component/EnvironmentalEffectSettings/…).`);
  }
  const document = readByml(data);
  const root = rootOf(document);
  const used = root?.entries.get("UsedSettings");
  if (root === null || (used !== undefined && !isBymlArray(used))) {
    throw new Error(`${pack}: its ambient effect settings are not as expected.`);
  }
  const setting = `Work/Component/Effect/${effect}.al__Actor__EffectParam.gyml`;
  const items = used?.items ?? [];
  if (!items.includes(setting)) {
    members.set(name, writeByml(withFields(root, [["UsedSettings", listValue([...items, setting])]]), document));
  }
}

/** Describes the effect, in a copy of the description of another effect of the scene. */
function describeEffect(members: Members, effect: string, pack: string): Uint8Array {
  const [, data] = [...members].find(([member]) => /^Component\/Effect\/.+\.al__Actor__EffectParam\.bgyml$/.test(member)) ?? [];
  const document = data === undefined ? undefined : readByml(data);
  const root = document === undefined ? null : rootOf(document);
  if (document === undefined || root === null || typeof fieldOf(root, "Name") !== "string") {
    throw new Error(`${pack} has no ambient effect of its own to model "${effect}" on.`);
  }
  return writeByml(withFields(root, [["Name", effect]]), document);
}
