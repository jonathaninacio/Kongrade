/**
 * Says in English when a scenario of a map happens. The game has a label in Japanese for each one.
 *
 * Kongrade reads these labels in the game each time, and keeps none of them. It only knows the words below, and turns
 * them one by one. A word that it does not know stays as it is.
 */

/** Some words are parts of others, so the longer ones come first. */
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

/** The floor where it happens, such as "B2_" at the start of a label. */
const FLOOR = /^B(\d+)_/;

export function translateStepLabel(label: string): string {
  const inEnglish = GLOSSARY.reduce((text, [japanese, english]) => text.replaceAll(japanese, english), label.replace(FLOOR, "floor B$1: "));
  return inEnglish.replace(/\s+/g, " ").replace(/\s+\)/g, ")").trim();
}
