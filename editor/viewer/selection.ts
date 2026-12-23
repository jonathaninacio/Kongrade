/**
 * Choosing several elements, in every environment (View's elements, Create's copies): a plain click keeps only the
 * one clicked; Shift+click adds it, or takes it out when it is in already. The last one chosen is the one shown.
 *
 * Plain data, without dependencies on the window.
 */

/** The selection after a click on `clicked` (null: on nothing, which empties it), with Shift (`add`) or without. */
export function selectionAfter<T>(selection: readonly T[], clicked: T | null, add: boolean): T[] {
  if (clicked === null || !add) {
    return clicked === null ? [] : [clicked];
  }
  return selection.includes(clicked) ? selection.filter((other) => other !== clicked) : [...selection, clicked];
}

/**
 * The selection after a selection box (the Select tool, Ctrl + drag) caught `inside`: without Shift, only
 * what it caught (nothing: the selection is emptied, as a click on nothing); with Shift (`add`), what it caught joins
 * the selection (what is in already stays, in its place). The last one chosen is the one shown.
 */
export function selectionAfterBox<T>(selection: readonly T[], inside: readonly T[], add: boolean): T[] {
  if (!add) {
    return [...new Set(inside)];
  }
  return [...new Set([...selection, ...inside])];
}

/**
 * The selection after a click on a copy of a group in Create (`members`: the whole group, the copy clicked last): without
 * Shift, the group; with Shift (`add`), the group joins the selection, or leaves it when it is all in already.
 */
export function selectionAfterGroup<T>(selection: readonly T[], members: readonly T[], add: boolean): T[] {
  if (!add) {
    return [...members];
  }
  const rest = selection.filter((item) => !members.includes(item));
  return members.every((member) => selection.includes(member)) ? rest : [...rest, ...members];
}
