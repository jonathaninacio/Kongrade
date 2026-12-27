/**
 * Puts the texts of a file into the ones of an element.
 */

import type { TextsByLanguage } from "../../../../core/bnzon/gameLanguages.ts";
import { isGameLanguage } from "../languages.ts";
import { withLanguageText } from "../languageTexts.ts";
import { fitsShape, type TextShape, withPageBreaks } from "../textShape.ts";
import type { ImportCounts } from "./fileTexts.ts";

/** An empty text never takes the place of another one, and a text that is too long is refused. */
export function importedInto(
  texts: TextsByLanguage,
  imported: TextsByLanguage | undefined,
  shape: TextShape,
): ImportCounts & { readonly texts: TextsByLanguage } {
  let result = texts;
  let changed = 0;
  let refused = 0;
  for (const [language, read] of Object.entries(imported ?? {})) {
    const text = shape.pages === undefined ? read : withPageBreaks(read);
    if (!isGameLanguage(language) || text === "" || result[language] === text) {
      continue;
    }
    if (fitsShape(text, language, shape)) {
      result = withLanguageText(result, language, text);
      changed++;
    } else {
      refused++;
    }
  }
  return { texts: result, changed, refused };
}
