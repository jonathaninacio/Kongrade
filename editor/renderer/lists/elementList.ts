/**
 * The list of elements that View and Create both show.
 *
 * The pinned elements come first, then the groups, then the others. Elements with the same name share a fold, because a
 * map of the game has hundreds of them.
 */

import { shownNumbers } from "../../../core/formats/numbers.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { groupByName, type NameGroup } from "../../viewer/lists/groupByName.ts";
import { pieceSquare } from "../materials/terrainMaterials.ts";
import { text } from "../strings.ts";
import { takeDropped } from "./draggedElements.ts";
import type { ElementList, ListEntry } from "./listEntry.ts";
import { modMark } from "./listMarks.ts";
import { listRow } from "./listRow.ts";
import { regionFolds } from "./regionFolds.ts";

/** Fills the list again. A fold keeps the state that it had: open or closed. */
export function fillElementList<Key>(list: ElementList<Key>): void {
  const { container, rows, entries, search, byRegion } = list;
  const openFolds = foldNames(container, "details.result-group[open]");
  const closedRegions = foldNames(container, "details.region-group:not([open])");
  rows.clear();
  const query = search.trim().toLowerCase();
  // In the list by region, the fold of a region stands for its row.
  const regionKeys = new Set(byRegion?.regions.map(({ key }) => key) ?? []);
  const found = entries.filter((entry) => !regionKeys.has(entry.key) && isFound(entry, query));
  const contents =
    byRegion === undefined
      ? [...pinnedRows(list, found), ...groupFolds(list, found, openFolds), ...nameFolds(list, found, openFolds)]
      : regionFolds({ list, byRegion, found, isSearching: query !== "", closedRegions });
  container.replaceChildren(makeElement("div", text.results(found.length), "muted"), ...contents);
}

function foldNames(container: HTMLElement, selector: string): ReadonlySet<string> {
  return new Set([...container.querySelectorAll<HTMLElement>(selector)].map((fold) => fold.dataset["name"] ?? ""));
}

function isFound<Key>({ label, terms }: ListEntry<Key>, query: string): boolean {
  return query === "" || [label, ...terms].some((value) => value.toLowerCase().includes(query));
}

function pinnedRows<Key>(list: ElementList<Key>, found: readonly ListEntry<Key>[]): HTMLElement[] {
  return found.filter(({ pin, group }) => pin !== null && group === undefined).map((entry) => listRow(list, entry));
}

// ---------- The groups that the user made ----------

function groupFolds<Key>(list: ElementList<Key>, found: readonly ListEntry<Key>[], openFolds: ReadonlySet<string>): HTMLElement[] {
  const grouped = found.filter(({ group }) => group !== undefined);
  return groupByName(grouped, ({ group }) => group ?? "").map((group) => groupFold(list, group, openFolds));
}

/**
 * A click on the title selects the whole group and opens the fold. A second click closes it. A click on a row selects
 * its element alone.
 */
function groupFold<Key>(list: ElementList<Key>, { name, items }: NameGroup<ListEntry<Key>>, openFolds: ReadonlySet<string>): HTMLElement {
  const { isSelected, selectGroup, addToGroup } = list;
  const isWhole = items.every(({ key }) => isSelected(key));
  const isBaked = items.some((entry) => entry.isBaked === true);
  const title = makeElement("summary");
  title.classList.toggle("selected", isWhole);
  title.title = isBaked ? text.bakeTogether.groupHelp(name) : text.groupHelp(name);
  title.append(
    icon(isBaked ? "bakeTogether" : "group", 13),
    makeElement("span", name, "group-name"),
    makeElement("span", isBaked ? text.bakeTogether.onePiece : String(items.length), "group-count"),
  );
  const fold = makeElement("details", "", "result-group copy-group");
  fold.dataset["name"] = `group:${name}`;
  fold.open = openFolds.has(`group:${name}`);
  fold.append(title, ...items.map((entry) => listRow(list, entry)));
  title.addEventListener("click", (event) => {
    event.preventDefault();
    fold.open = !(isWhole && fold.open);
    selectGroup?.(name, event.shiftKey);
  });
  const openMenu = items[0]?.openMenu;
  if (openMenu !== undefined) {
    title.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      selectGroup?.(name, false);
      openMenu(event, name);
    });
  }
  if (addToGroup !== undefined) {
    takeDropped(fold, title, (ids) => addToGroup(ids, name));
  }
  return fold;
}

// ---------- The elements with the same name ----------

function nameFolds<Key>(list: ElementList<Key>, found: readonly ListEntry<Key>[], openFolds: ReadonlySet<string>): HTMLElement[] {
  const others = found.filter(({ pin, group }) => pin === null && group === undefined);
  return groupByName(others, ({ label }) => label).map((group) => {
    const [first] = group.items;
    return first !== undefined && group.items.length === 1 ? listRow(list, first) : nameFold(list, group, openFolds);
  });
}

/** The rows are only made when the fold opens. Each one is named after its place in the fold and in the map. */
function nameFold<Key>(list: ElementList<Key>, { name, items }: NameGroup<ListEntry<Key>>, openFolds: ReadonlySet<string>): HTMLElement {
  const kinds = [...new Set(items.map(({ kind }) => kind))];
  const [onlyKind] = kinds;
  const hasSeveralKinds = kinds.length > 1;
  const square = pieceSquare(items.flatMap(({ slots }) => slots));
  const title = makeElement("summary");
  title.append(
    ...(square === null ? [] : [square]),
    ...(items.every(({ hasModMark }) => hasModMark) ? [modMark()] : []),
    makeElement("span", name, "group-name"),
    ...(hasSeveralKinds || onlyKind === undefined ? [] : [makeElement("span", onlyKind, "element-kind")]),
    makeElement("span", String(items.length), "group-count"),
  );
  const fold = makeElement("details", "", "result-group");
  fold.dataset["name"] = name;
  fold.classList.toggle("added", items.some(({ added }) => added));
  fold.append(title);
  const addRows = (): void => {
    fold.append(...items.map((entry, index) => listRow(list, entry, text.groupMember(index + 1, shownNumbers(entry.position)), hasSeveralKinds)));
  };
  fold.addEventListener("toggle", addRows, { once: true });
  fold.open = openFolds.has(name);
  return fold;
}
