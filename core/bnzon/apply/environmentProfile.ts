/**
 * Adds a mood to a level. The mood takes files from another mood of the game.
 *
 * A mood has one file for each kind of setting: its colours, its light, its mist. The new mood is the default mood of
 * the level, with the files of the kinds that it takes.
 */

import { withAampValues } from "../../formats/aamp/aampValues.ts";
import { readAamp } from "../../formats/aamp/readAamp.ts";
import { writeAamp } from "../../formats/aamp/writeAamp.ts";
import { environmentKinds, environmentProfileFiles, withEnvironmentProfile } from "../../formats/environmentProfiles.ts";
import { readSarc, type SarcArchive, writeSarc } from "../../formats/sarc.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { NO_GLOW_BLOOM, type UseEnvironmentProfileOperation } from "../moodTypes.ts";
import type { PatchRun } from "./patchRun.ts";

/** The kind of the file that has the colour settings of a mood: its brightness, its contrast and its saturation. */
const GRADING_KIND = "baglccr";
const DEFAULT_PROFILE = "Default";

/** The archive that has the moods of a level. */
interface Environment {
  readonly path: string;
  readonly archive: SarcArchive;
  /** The member of the archive that lists the moods. */
  readonly listName: string;
  readonly list: ReturnType<typeof readAamp>;
}

function environmentPath(name: string): string {
  return `Env/${name}.Nin_Ounce_NVN2.genvb.zs`;
}

function readEnvironment(source: GameFileSource, name: string): Environment {
  const path = environmentPath(name);
  if (!source.has(path)) {
    throw new Error(`the game has no environment file "${path}".`);
  }
  const archive = readSarc(source.readFile(path));
  const listName = `${name.toLowerCase()}.bgenv`;
  const list = archive.files.get(listName);
  if (list === undefined) {
    throw new Error(`${path} has no profile list "${listName}".`);
  }
  return { path, archive, listName, list: readAamp(list) };
}

/** The file of a kind of a mood. It is undefined when the level has no such mood, or when the mood has no such file. */
function profileFile({ archive, list }: Environment, profile: string, kind: string): Uint8Array | undefined {
  const file = environmentProfileFiles(list, profile)?.get(kind);
  return file === undefined ? undefined : archive.files.get(file);
}

function requireProfileFile(environment: Environment, profile: string, kind: string): Uint8Array {
  const data = profileFile(environment, profile, kind);
  if (data === undefined) {
    throw new Error(`"${profile}" of ${environment.path} has no ".${kind}" file.`);
  }
  return data;
}

export function useEnvironmentProfile(run: PatchRun, operation: UseEnvironmentProfileOperation): void {
  const { fromEnvironment, profile, name, noGlow = false, levelGrading = false, settings = {} } = operation;
  const target = environmentPath(operation.environment);
  // An earlier operation may have added a mood to this level.
  const changed = run.newFiles.get(target);
  const level = readEnvironment(changed === undefined ? run.source : { has: () => true, readFile: () => changed }, operation.environment);
  const from = readEnvironment(run.source, fromEnvironment);
  const kinds = chosenKinds(operation, level, from);
  const files = new Map(kinds.map((kind) => [kind, moodFile(run, operation, { level, from, kind })]));
  const fileName = (kind: string): string => `${name.toLowerCase()}.${kind}`;
  const list = withEnvironmentProfile(level.list, name, new Map(kinds.map((kind) => [kind, fileName(kind)])));
  const members = new Map([...level.archive.files, ...[...files].map(([kind, data]) => [fileName(kind), data] as const)]);
  members.set(level.listName, writeAamp(list));
  run.newFiles.set(target, writeSarc(members, level.archive.hashMultiplier));
  const changedCount = Object.values(settings).reduce((count, values) => count + Object.keys(values).length, 0);
  const details = [
    `${target}: profile ${name} added`,
    `${profile} of ${fromEnvironment} for ${kinds.join(", ")}`,
    ...(changedCount === 0 ? [] : [`${changedCount} setting(s) changed`]),
    ...(noGlow ? ["without the glow"] : []),
    ...(levelGrading ? ["the level's own colour grading"] : []),
  ];
  run.report.push(`${details.join(", ")}.`);
}

/**
 * The kinds of the files that the mood takes.
 *
 * When the patch does not choose them, they are the files that the borrowed mood has of its own, and the files whose
 * settings the patch changes. The other files of the borrowed mood are the default ones of its level.
 */
function chosenKinds(operation: UseEnvironmentProfileOperation, level: Environment, from: Environment): string[] {
  const { profile, noGlow = false, levelGrading = false, settings = {} } = operation;
  const borrowed = environmentProfileFiles(from.list, profile);
  if (borrowed === undefined) {
    throw new Error(`${from.path} has no profile "${profile}".`);
  }
  const defaults = environmentProfileFiles(from.list, DEFAULT_PROFILE);
  const levelKinds = environmentKinds(level.list);
  const ownKinds = [...borrowed].filter(([kind, file]) => defaults?.get(kind) !== file).map(([kind]) => kind);
  const changedKinds = Object.keys(settings).filter((kind) => borrowed.has(kind) || (levelGrading && kind === GRADING_KIND));
  const kinds = new Set([
    ...(operation.kinds ?? [...ownKinds, ...changedKinds].filter((kind) => levelKinds.includes(kind))),
    ...(noGlow ? [NO_GLOW_BLOOM.kind] : []),
    ...(levelGrading ? [GRADING_KIND] : []),
  ]);
  const unused = Object.keys(settings).find((kind) => !kinds.has(kind));
  if (unused !== undefined) {
    throw new Error(`the mood changes settings of its ".${unused}" file, but does not borrow that file (it borrows ${[...kinds].join(", ")}).`);
  }
  return [...kinds];
}

interface MoodFile {
  readonly level: Environment;
  readonly from: Environment;
  readonly kind: string;
}

/** The file of a kind for the new mood, with the settings that the patch changes. */
function moodFile(run: PatchRun, operation: UseEnvironmentProfileOperation, { level, from, kind }: MoodFile): Uint8Array {
  if (operation.noGlow === true && kind === NO_GLOW_BLOOM.kind) {
    return requireProfileFile(readEnvironment(run.source, NO_GLOW_BLOOM.environment), NO_GLOW_BLOOM.profile, kind);
  }
  const isLevelGrading = operation.levelGrading === true && kind === GRADING_KIND;
  const data = isLevelGrading ? requireProfileFile(level, DEFAULT_PROFILE, kind) : requireProfileFile(from, operation.profile, kind);
  const changes = operation.settings?.[kind];
  if (changes === undefined) {
    return data;
  }
  const values = new Map(Object.entries(changes).map(([setting, value]) => [Number.parseInt(setting, 16), value]));
  return writeAamp(withAampValues(readAamp(data), values));
}
