/**
 * The profile list of a level's environment file ("<level>.bgenv" in "Env/<Level>…genvb", an AAMP document).
 * Its root holds two lists:
 *   - the parts: one entry per file kind ("baglccr"…), with the sources of that kind ("./default.aglccr"), kept as the
 *     game's tool wrote them;
 *   - the profiles, numbered "0", "1"…: each a "name" ("Default", "LevelStart") and a list of its files, one per kind
 *     ("default.baglccr"; a profile that changes only some kinds names the Default's files for the others).
 * A floor area or a graphics area names a profile (GraphicsEnvName, EnvName) to show its mood.
 */

import { aampHash, type AampDocument, type AampList, type AampObject, type AampParameter } from "./aamp.ts";

const NAME = aampHash("name");
const FILE = aampHash("file");

function textOf(object: AampObject | undefined, hash: number): string | undefined {
  const value = object?.parameters.find((parameter) => parameter.hash === hash)?.value;
  return typeof value === "string" ? value : undefined;
}

/** The profiles list: the root's list whose entries each have a "name". */
function profilesOf(document: AampDocument): AampList {
  const found = document.root.lists.find(
    (list) => list.lists.length > 0 && list.lists.every((entry) => textOf(entry.objects[0], NAME) !== undefined),
  );
  if (found === undefined) {
    throw new Error("This environment file has no list of profiles.");
  }
  return found;
}

/** The names of the profiles, in their order. */
export function environmentProfileNames(document: AampDocument): string[] {
  return profilesOf(document).lists.map((entry) => textOf(entry.objects[0], NAME) ?? "");
}

/**
 * The files of the profile `name` (its name as the list writes it, capitals ignored), by kind: "bprojgfxbase" →
 * "desertlevel01black.bprojgfxbase". Undefined when there is no such profile.
 */
export function environmentProfileFiles(document: AampDocument, name: string): Map<string, string> | undefined {
  const entry = profilesOf(document).lists.find((candidate) => textOf(candidate.objects[0], NAME)?.toLowerCase() === name.toLowerCase());
  if (entry === undefined) {
    return undefined;
  }
  return new Map(
    (entry.lists[0]?.objects ?? []).flatMap((object) => {
      const file = textOf(object, FILE);
      return file === undefined ? [] : [[file.slice(file.lastIndexOf(".") + 1), file] as [string, string]];
    }),
  );
}

/** The kinds of files the Default profile has ("baglccr", "bprojgfxbase"…). */
export function environmentKinds(document: AampDocument): string[] {
  const files = profilesOf(document).lists.find((entry) => textOf(entry.objects[0], NAME) === "Default")?.lists[0];
  return (files?.objects ?? []).flatMap((object) => {
    const file = textOf(object, FILE);
    return file === undefined ? [] : [file.slice(file.lastIndexOf(".") + 1)];
  });
}

/**
 * The document with a new profile `name`: a copy of Default, whose files of the kinds `kinds` are replaced by the
 * names `take(kind)` gives (the caller adds those files to the archive). The parts list gets their sources too.
 */
export function withEnvironmentProfile(document: AampDocument, name: string, kinds: readonly string[], take: (kind: string) => string): AampDocument {
  const profiles = profilesOf(document);
  if (environmentProfileNames(document).some((existing) => existing.toLowerCase() === name.toLowerCase())) {
    throw new Error(`The environment already has a profile "${name}".`);
  }
  const base = profiles.lists.find((entry) => textOf(entry.objects[0], NAME) === "Default");
  const baseFiles = base?.lists[0];
  if (base === undefined || baseFiles === undefined) {
    throw new Error('This environment file has no "Default" profile with its files.');
  }
  const kindOf = (file: string | undefined): string | undefined => file?.slice(file.lastIndexOf(".") + 1);
  for (const kind of kinds) {
    if (!baseFiles.objects.some((object) => kindOf(textOf(object, FILE)) === kind)) {
      throw new Error(`The Default profile has no ".${kind}" file: a profile of this level cannot change it.`);
    }
  }
  const names = new Map(kinds.map((kind) => [kind, take(kind)]));
  const withFile = (parameters: readonly AampParameter[], file: string): AampParameter[] =>
    parameters.map((parameter) => (parameter.hash === FILE ? { ...parameter, value: file } : parameter));
  const files: AampList = {
    ...baseFiles,
    objects: baseFiles.objects.map((object) => {
      const own = names.get(kindOf(textOf(object, FILE)) ?? "");
      return own === undefined ? object : { ...object, parameters: withFile(object.parameters, own) };
    }),
  };
  const [nameObject, ...rest] = base.objects;
  const profile: AampList = {
    hash: aampHash(String(profiles.lists.length)),
    lists: [files, ...base.lists.slice(1)],
    objects: nameObject === undefined ? [] : [{ ...nameObject, parameters: nameObject.parameters.map((parameter) => (parameter.hash === NAME ? { ...parameter, value: name } : parameter)) }, ...rest],
  };
  // The parts: the source of each new file, as the game's tool lists them ("./kgfloor1101.aglccr").
  const lists = document.root.lists.map((list) => {
    if (list === profiles) {
      return { ...list, lists: [...list.lists, profile] };
    }
    return {
      ...list,
      lists: list.lists.map((part) => {
        const kind = kinds.find((candidate) => part.objects[0]?.parameters.some((parameter) => parameter.value === candidate));
        const sources = part.lists[0];
        const sample = sources?.objects[0]?.parameters.find((parameter) => parameter.hash === FILE);
        const file = kind === undefined ? undefined : names.get(kind);
        if (kind === undefined || sources === undefined || sample === undefined || file === undefined) {
          return part;
        }
        const source = `./${file.slice(0, file.lastIndexOf(".") + 1)}${kind.slice(1)}`;
        const added: AampObject = { hash: aampHash(String(sources.objects.length)), parameters: [{ ...sample, value: source }] };
        return { ...part, lists: [{ ...sources, objects: [...sources.objects, added] }, ...part.lists.slice(1)] };
      }),
    };
  });
  return { ...document, root: { ...document.root, lists } };
}
