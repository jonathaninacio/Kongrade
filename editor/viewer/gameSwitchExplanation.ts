/**
 * An explanation in English of one of the game's saved switches (`StageSwitchSave`), made from what it does in the
 * maps the editor knows: the classes of the elements that turn it on (their links of type "Write") and of those that
 * listen to it ("Read"). The switch's own comment (the game's developers' note, in Japanese) is never shown nor kept:
 * the editor stores nothing of the game's texts.
 */

/** A class name as words: "SinkholeGenerator" → "sinkhole generator", "Npc2AnimalTalkerZebra" → "npc 2 animal talker zebra". */
export function classWords(className: string): string {
  return className
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/([0-9])([A-Za-z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase();
}

/** At most two names, then how many more ("a, b and 3 more"). */
function some(names: readonly string[]): string {
  const unique = [...new Set(names)];
  if (unique.length <= 2) {
    return unique.join(" and ");
  }
  return `${unique.slice(0, 2).join(", ")} and ${unique.length - 2} more`;
}

/**
 * "Saved switch, turned on by a sinkhole generator, read by a door one way (1605a17c)": what turns it on and what
 * reads it (classes), and the start of its Id, so that two alike stay apart.
 */
export function explainGameSwitch(id: string, writers: readonly string[], readers: readonly string[]): string {
  const parts = ["Saved switch"];
  if (writers.length > 0) {
    parts.push(`turned on by ${some(writers.map(classWords))}`);
  }
  if (readers.length > 0) {
    parts.push(`read by ${some(readers.map(classWords))}`);
  }
  if (writers.length === 0 && readers.length === 0) {
    parts.push("of the game");
  }
  return `${parts.join(", ")} (${id.slice(0, 8)})`;
}
