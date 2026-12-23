/**
 * The steps of a layer's story have Japanese labels in the game's files (read at run time, never kept here). This
 * glossary of common words turns them into English word by word, for the "Open a game map" window; a word it does
 * not know stays as the game wrote it.
 */

/** Japanese words and their English, the longest first (so that "エンディング後" wins over "後"). */
const GLOSSARY: readonly (readonly [string, string])[] = [
  ["エンディング後", "after the ending"],
  ["階層クリア後", "after clearing the layer"],
  ["長老試練", "the elder's trial"],
  ["エレベーター", "elevator"],
  ["シナリオ", "scenario "],
  ["スタート", " start"],
  ["ポッピー", " Poppy"],
  ["ボイド", "Void"],
  ["村長", " village chief"],
  ["長老", "elder"],
  ["試練", "trial"],
  ["戦", " fight "],
  ["（", " ("],
  ["）", ")"],
];

/** "B2_" at the start of a label: the floor where the step happens. */
const FLOOR_PREFIX = /^B(\d+)_/;

export function translateStepLabel(label: string): string {
  let text = label.replace(FLOOR_PREFIX, "floor B$1: ");
  for (const [japanese, english] of GLOSSARY) {
    text = text.split(japanese).join(english);
  }
  return text.replace(/\s+/g, " ").replace(/\s+\)/g, ")").trim();
}
