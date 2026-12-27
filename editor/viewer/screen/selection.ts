/**
 * What is selected after a click or a drag. The last one selected is the one that the Properties show.
 *
 * `add` is true while the user holds Shift: the selection then grows, instead of being replaced.
 */

/**
 * After a click. `clicked` is null when the click was on nothing. A click with Shift on a selected element takes it
 * out.
 */
export function selectionAfter<Item>(selection: readonly Item[], clicked: Item | null, add: boolean): Item[] {
  if (clicked === null) {
    return [];
  }
  if (!add) {
    return [clicked];
  }
  return selection.includes(clicked) ? selection.filter((other) => other !== clicked) : [...selection, clicked];
}

/** After a box that caught `inside`. */
export function selectionAfterBox<Item>(selection: readonly Item[], inside: readonly Item[], add: boolean): Item[] {
  return [...new Set(add ? [...selection, ...inside] : inside)];
}

/**
 * After a click on an element of a group: the whole group is selected. `members` ends with the element that was
 * clicked.
 */
export function selectionAfterGroup<Item>(selection: readonly Item[], members: readonly Item[], add: boolean): Item[] {
  if (!add) {
    return [...members];
  }
  const others = selection.filter((item) => !members.includes(item));
  return members.every((member) => selection.includes(member)) ? others : [...others, ...members];
}
