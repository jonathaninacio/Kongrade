/**
 * Adds the texts of a mod to the game, in each of its languages.
 *
 * The game keeps its texts in groups. A group is a file, such as the lines of the characters of a map, and each text of
 * a group has a label. Each language has an archive with all the groups.
 *
 * A new text takes its settings from a text of the game of the same group. This text is its model.
 */

import { type BymlHash, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { addMsbtMessage } from "../../formats/texts/addMsbtMessage.ts";
import { writeMsbt } from "../../formats/texts/msbtFile.ts";
import { msbtLabels } from "../../formats/texts/msbtLabels.ts";
import type { GameNameTexts } from "../bnzonTypes.ts";
import type { SpokenText, TalkKind } from "../characterTypes.ts";
import { getAtPath, setAtPath } from "../fieldPath.ts";
import { asRoot, objectIdOf } from "./bymlFields.ts";
import { languageOfArchive, messageArchives, readMessages } from "./messageArchives.ts";
import { checkNamedCodes } from "./namedTextCodes.ts";
import type { PatchRun } from "./patchRun.ts";

/** A text of the game: its group, such as "StageMsg/RaceLevelStage/SimpleNpcEvent", and its label. */
export interface MessagePlace {
  readonly group: string;
  readonly label: string;
}

const MESSAGE_FILE_ENDING = ".msbt";

function groupOfLines(map: string): string {
  return `StageMsg/${map}/`;
}

/** The group of the lines that most characters of a map say. */
export function simpleNpcGroup(map: string): string {
  return `${groupOfLines(map)}SimpleNpcEvent`;
}

/** The end of the label of a line, for each way to talk. */
export const LINE_ENDINGS: Readonly<Record<TalkKind, string>> = { message: "_TalkMessage", balloon: "_TalkBalloon" };

/** Writes the name of a copied checkpoint. */
export function nameCheckpoint(run: PatchRun, checkpoint: BymlHash, map: string, { name, names }: GameNameTexts): void {
  const kind = checkpoint.entries.get("UnitConfigName");
  const id = objectIdOf(checkpoint);
  if ((kind !== "CheckPoint" && kind !== "CheckPointTmp") || id === undefined) {
    throw new Error(`"checkpointName": the copy is not a checkpoint (it is ${String(kind)}).`);
  }
  const group = `Glossary/LevelMsg/Develop/${map}/Location`;
  const model = nameModel(run, group, `_${kind}`) ?? nameModel(run, group, "_CheckPoint") ?? nameModel(run, group, "_CheckPointTmp");
  if (model === null) {
    run.report.push(`${map}: the game names no checkpoint there: "${name}" stays without its name.`);
    return;
  }
  const archives = addMessageEverywhere(run, group, `${id}_${kind}`, { line: name, lines: names }, model);
  run.report.push(`${map}: checkpoint "${name}" (${id}) named in ${archives.length} languages.`);
}

/** The groups of the lines of a map, with the labels of each. */
function groupsOfLines(run: PatchRun, map: string): { readonly group: string; readonly labels: ReadonlyMap<string, number> }[] {
  const [archive] = messageArchives(run);
  const members = run.dataFiles.members(archive).filter((member) => member.startsWith(groupOfLines(map)) && member.endsWith(MESSAGE_FILE_ENDING));
  return members.map((member) => {
    const group = member.slice(0, -MESSAGE_FILE_ENDING.length);
    return { group, labels: msbtLabels(readMessages(run, archive, group)) };
  });
}

/** Finds a line of a map by its label. Null when the map has no such line. */
export function findLine(run: PatchRun, map: string, label: string): MessagePlace | null {
  const found = groupsOfLines(run, map).find(({ labels }) => labels.has(label));
  return found === undefined ? null : { group: found.group, label };
}

/** Finds a line of a map that the patch names. */
export function requireLine(run: PatchRun, map: string, label: string): MessagePlace {
  const found = findLine(run, map, label);
  if (found === null) {
    throw new Error(`no message file in "${groupOfLines(map)}" has the line "${label}": this character cannot be copied with its line.`);
  }
  return found;
}

/**
 * Finds a line of a map whose label has this ending.
 *
 * It looks in the group of the simple characters first. ⚠️ A character reads its line there, and says "LabelNotFound"
 * when its line is in another group.
 */
export function findLineLike(run: PatchRun, map: string, ending: string): MessagePlace {
  const simple = simpleNpcGroup(map);
  const groups = groupsOfLines(run, map).sort((a, b) => Number(b.group === simple) - Number(a.group === simple));
  for (const { group, labels } of groups) {
    const label = [...labels.keys()].sort().find((candidate) => candidate.endsWith(ending));
    if (label !== undefined) {
      return { group, label };
    }
  }
  throw new Error(`no character of "${map}" says a line ending with "${ending}": a character of another map cannot talk there.`);
}

/** The settings of the texts of a group, which are in a file of their own. */
function attributesFileOf(group: string): string {
  return `Event/MalsAttributesExporterParam/${group}.ss__MalsAttributesExporterParam.bgyml`;
}

/**
 * Adds a text to a group, in each language. It takes its settings from the text `modelLabel` of the group. Gives the
 * archives that it changed.
 */
export function addMessageEverywhere(run: PatchRun, group: string, newLabel: string, text: SpokenText, modelLabel: string): readonly string[] {
  checkNamedCodes(run, [text.line, ...Object.values(text.lines ?? {})]);
  const archives = messageArchives(run);
  for (const archive of archives) {
    const language = languageOfArchive(archive);
    const said = (language === null ? undefined : text.lines?.[language]) ?? text.line;
    const messages = addMsbtMessage(readMessages(run, archive, group), newLabel, said, modelLabel);
    run.dataFiles.setRawMember(archive, `${group}${MESSAGE_FILE_ENDING}`, writeMsbt(messages));
  }
  copyAttributes(run, group, newLabel, modelLabel);
  return archives;
}

function copyAttributes(run: PatchRun, group: string, newLabel: string, modelLabel: string): void {
  const file = attributesFileOf(group);
  const attributes = run.dataFiles.getDocument(file, null);
  const labels = getAtPath(attributes, ["LabelList"]);
  const model = isBymlHash(labels) ? labels.entries.get(modelLabel) : undefined;
  if (!isBymlHash(labels) || model === undefined || labels.entries.has(newLabel)) {
    throw new Error(`the text attributes "${file}" have no "${modelLabel}" to copy, or already have "${newLabel}".`);
  }
  run.dataFiles.setDocument(file, null, asRoot(setAtPath(attributes, ["LabelList", newLabel], model), file));
}

/**
 * Finds a name of a group whose label has this ending, for a new name to take its settings. Null when there is none.
 */
export function nameModel(run: PatchRun, group: string, ending: string): string | null {
  const file = attributesFileOf(group);
  const [archive] = messageArchives(run);
  if (!run.source.has(file) || !run.dataFiles.members(archive).includes(`${group}${MESSAGE_FILE_ENDING}`)) {
    return null;
  }
  const withAttributes = getAtPath(run.dataFiles.getDocument(file, null), ["LabelList"]);
  const labels = msbtLabels(readMessages(run, archive, group));
  const candidates = isBymlHash(withAttributes) ? [...withAttributes.entries.keys()] : [];
  return candidates.find((label) => label.endsWith(ending) && labels.has(label)) ?? null;
}
