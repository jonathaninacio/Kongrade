/**
 * The names that the export gives:
 *
 *   - the seed that each new object gets its Id from;
 *   - the names of the pieces of ground;
 *   - the names that the game shows for a banana or a checkpoint.
 *
 * The same mod always gives the same seeds. So a player who updates a mod keeps the save.
 */

import type { TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { namespaceMark } from "../../../core/bnzon/namespaceMark.ts";
import type { WrittenName } from "../../../core/bnzon/writtenOperations.ts";
import { withoutTextCodes } from "../../../core/formats/texts/textCodes.ts";
import { withoutUnsafeNameCharacters } from "../../../core/formats/unsafeCharacters.ts";
import type { ImportedModel } from "../document/importedModel.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { modIdKey, type ModInfo } from "../document/modInfo.ts";
import { filledTexts } from "../texts/languageTexts.ts";

/** The longest name of a banana that the patcher accepts (core/bnzon/parseBnzon.ts). */
const BANANA_NAME_MAX = 64;

type Named = Pick<ModPlacement, "id">;

/**
 * The text that every Id of a mod is made from. It only depends on the identity of the mod, so an update keeps the Ids.
 */
export function modIdNamespace(info: Pick<ModInfo, "name" | "author" | "idKey">): string {
  return `kongrade-editor/mods/${withoutUnsafeNameCharacters(modIdKey(info))}`;
}

/** The seed of the copy of an object of the game. */
export function copySeed(placement: Named, originalId: string): string {
  return `${placement.id}/${originalId}`;
}

/** The seed of the piece that a Write block makes. */
export function solidSeed(blockId: string): string {
  return `${blockId}/solid`;
}

/** The id of the block that a piece comes from. */
export function elementOfSolidSeed(seed: string): string {
  return seed.replace(/\/solid$/, "");
}

/** The seed of an AND block. */
export function andBlockSeed(placement: Named): string {
  return `${placement.id}/and`;
}

/** The seed of the banana that a character gives. */
export function givenBananaSeed(placement: Named): string {
  return `${placement.id}/given-banana`;
}

/** The STL file of an element of an imported model, in the "assets" folder of the package. */
export function modelAssetPath(model: Pick<ImportedModel, "id">, index: number): string {
  return `models/${model.id}/element${index + 1}.stl`;
}

/** The name of a piece. No other mod has the same. `index` is the place of the piece in its group. */
export function pieceName(namespace: string, placement: Named, index = 0): string {
  const copy = placement.id.replace(/[^A-Za-z0-9]/g, "");
  return `Kg${namespaceMark(namespace)}_${copy}${index === 0 ? "" : `_${index}`}`;
}

/** The name that the game shows for a banana or a checkpoint. When it has none, its label in the editor serves. */
export function shownName(placement: Pick<ModPlacement, "label">, texts: TextsByLanguage, unnamed: string): WrittenName {
  const label = withoutMarks(placement.label);
  return nameIn(texts, label === "" ? unnamed : label);
}

/** The name that the game shows for the banana of a character. */
export function givenBananaName(placement: Pick<ModPlacement, "label" | "dialogue">): WrittenName {
  return nameIn(placement.dialogue?.bananaName ?? {}, withoutMarks(`Banana of ${placement.label}`));
}

/** A name in the languages that have one. The English one serves in the others. */
function nameIn(texts: TextsByLanguage, otherwise: string): WrittenName {
  const names = filledTexts(texts);
  const [first] = Object.values(names);
  return { name: names["USen"] ?? first ?? otherwise, names: first === undefined ? undefined : names };
}

/** A label without what a text of the game cannot hold, and not too long for a name. */
function withoutMarks(label: string): string {
  const plain = withoutUnsafeNameCharacters(withoutTextCodes(label)).trim();
  return [...plain].slice(0, BANANA_NAME_MAX).join("");
}
