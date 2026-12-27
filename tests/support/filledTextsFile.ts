/**
 * Fills a file of texts as a translator does.
 */

import assert from "node:assert/strict";

/** The file with a text under the marker line of a language, for the text `key`. */
export function filledTextsFile(file: string, key: string, language: string, text: string): string {
  const lines = file.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`---- ${key} `));
  const marker = lines.findIndex((line, index) => index > start && line.startsWith(`>> ${language} `));
  assert.ok(start >= 0 && marker > start, `the file has ${key} in ${language}`);
  return lines.toSpliced(marker + 1, 0, ...text.split("\n")).join("\n");
}
