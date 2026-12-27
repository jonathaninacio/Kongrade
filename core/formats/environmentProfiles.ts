/**
 * The moods of a level: its light, its mist and its colours. The game calls a mood a profile.
 *
 * The environment file of a level has a list of its moods. A mood has a name, such as "Default", and one file of each
 * kind, such as "default.baglccr" for its colours. The kind is the extension of the file. An area of the map names the
 * mood that it shows.
 *
 * The same list also has the source files of each kind, as the tools of the game wrote them.
 */

import { type AampDocument, aampHash, type AampList, type AampObject, type AampParameter } from "./aamp/aampTypes.ts";

const NAME = aampHash("name");
const FILE = aampHash("file");
const DEFAULT_PROFILE = "Default";

function textOf(object: AampObject | undefined, hash: number): string | undefined {
  const value = object?.parameters.find((parameter) => parameter.hash === hash)?.value;
  return typeof value === "string" ? value : undefined;
}

/** The same object, with another text in one of its parameters. */
function withText(object: AampObject, hash: number, text: string): AampObject {
  const parameters = object.parameters.map((parameter): AampParameter => (parameter.hash === hash ? { ...parameter, value: text } : parameter));
  return { ...object, parameters };
}

function kindOf(file: string): string {
  return file.slice(file.lastIndexOf(".") + 1);
}

/** The list of the moods. It is the one where each entry has a name. */
function profilesOf(document: AampDocument): AampList {
  const isProfile = (entry: AampList): boolean => profileName(entry) !== undefined;
  const found = document.root.lists.find(({ lists }) => lists.length > 0 && lists.every(isProfile));
  if (found === undefined) {
    throw new Error("This environment file has no list of profiles.");
  }
  return found;
}

function profileName(profile: AampList): string | undefined {
  return textOf(profile.objects[0], NAME);
}

/** The files of a mood, by kind. */
function filesOf(profile: AampList | undefined): Map<string, string> {
  const files = (profile?.lists[0]?.objects ?? []).map((object) => textOf(object, FILE)).filter((file) => file !== undefined);
  return new Map(files.map((file) => [kindOf(file), file]));
}

/** The names of the moods, in their order. */
export function environmentProfileNames(document: AampDocument): string[] {
  return profilesOf(document).lists.map((profile) => profileName(profile) ?? "");
}

/**
 * The files of a mood, by kind. The capitals of its name do not matter. It is undefined when the level has no such
 * mood.
 */
export function environmentProfileFiles(document: AampDocument, name: string): Map<string, string> | undefined {
  const profile = profilesOf(document).lists.find((candidate) => profileName(candidate)?.toLowerCase() === name.toLowerCase());
  return profile === undefined ? undefined : filesOf(profile);
}

/** The kinds of the files of the default mood. A new mood can only change these. */
export function environmentKinds(document: AampDocument): string[] {
  return [...filesOf(profilesOf(document).lists.find((profile) => profileName(profile) === DEFAULT_PROFILE)).keys()];
}

/**
 * Adds a mood to the level. It is a copy of the default mood, with other files. `files` gives the name of each new
 * file, by kind. The caller adds the files themselves to the archive of the level.
 */
export function withEnvironmentProfile(document: AampDocument, name: string, files: ReadonlyMap<string, string>): AampDocument {
  const profiles = profilesOf(document);
  if (environmentProfileNames(document).some((existing) => existing.toLowerCase() === name.toLowerCase())) {
    throw new Error(`The environment already has a profile "${name}".`);
  }
  const profile = newProfile(profiles, name, files);
  const lists = document.root.lists.map((list) =>
    list === profiles ? { ...list, lists: [...list.lists, profile] } : { ...list, lists: list.lists.map((kindEntry) => withNewSource(kindEntry, files)) },
  );
  return { ...document, root: { ...document.root, lists } };
}

function newProfile(profiles: AampList, name: string, files: ReadonlyMap<string, string>): AampList {
  const base = profiles.lists.find((profile) => profileName(profile) === DEFAULT_PROFILE);
  const baseFiles = base?.lists[0];
  if (base === undefined || baseFiles === undefined) {
    throw new Error('This environment file has no "Default" profile with its files.');
  }
  const kinds = filesOf(base);
  const missing = [...files.keys()].find((kind) => !kinds.has(kind));
  if (missing !== undefined) {
    throw new Error(`The Default profile has no ".${missing}" file: a profile of this level cannot change it.`);
  }
  const objects = baseFiles.objects.map((object) => {
    const file = files.get(kindOf(textOf(object, FILE) ?? ""));
    return file === undefined ? object : withText(object, FILE, file);
  });
  return {
    hash: numberHash(profiles.lists.length),
    lists: [{ ...baseFiles, objects }, ...base.lists.slice(1)],
    objects: base.objects.map((object, index) => (index === 0 ? withText(object, NAME, name) : object)),
  };
}

/** The entries of a list have their position as a name: "0", "1" and so on. */
function numberHash(position: number): number {
  return aampHash(String(position));
}

/**
 * Adds the source of a new file to the entry of its kind. The source has the same name, without the "b" of its
 * extension.
 */
function withNewSource(kindEntry: AampList, files: ReadonlyMap<string, string>): AampList {
  const kind = [...files.keys()].find((candidate) => kindEntry.objects[0]?.parameters.some((parameter) => parameter.value === candidate));
  const file = kind === undefined ? undefined : files.get(kind);
  const sources = kindEntry.lists[0];
  const sample = sources?.objects[0]?.parameters.find((parameter) => parameter.hash === FILE);
  if (kind === undefined || file === undefined || sources === undefined || sample === undefined) {
    return kindEntry;
  }
  const source = `./${file.slice(0, file.lastIndexOf(".") + 1)}${kind.slice(1)}`;
  const added: AampObject = { hash: numberHash(sources.objects.length), parameters: [{ ...sample, value: source }] };
  return { ...kindEntry, lists: [{ ...sources, objects: [...sources.objects, added] }, ...kindEntry.lists.slice(1)] };
}
