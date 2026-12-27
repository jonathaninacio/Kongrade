/**
 * The list "By region": a fold for each region, then one for the elements outside all the regions.
 *
 * An element that is in two regions shows in both.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";
import type { ElementList, ListEntry, RegionFolds } from "./listEntry.ts";
import { colourSwatch } from "./listMarks.ts";
import { listRow } from "./listRow.ts";

export interface RegionList<Key> {
  readonly list: ElementList<Key>;
  readonly byRegion: RegionFolds<Key>;
  /** The elements that fit the search. */
  readonly found: readonly ListEntry<Key>[];
  readonly isSearching: boolean;
  /** The folds that the user closed. All the others are open. */
  readonly closedRegions: ReadonlySet<string>;
}

type Region<Key> = RegionFolds<Key>["regions"][number];

/** During a search, a region without any result is left out. */
export function regionFolds<Key>(regionList: RegionList<Key>): HTMLElement[] {
  const { byRegion, found, isSearching } = regionList;
  const inRegions = byRegion.regions.flatMap((region) => {
    const inside = found.filter(({ key }) => region.inside.has(key));
    return inside.length === 0 && isSearching ? [] : [regionFold(regionList, region, inside)];
  });
  const outside = found.filter(({ key }) => byRegion.outside.has(key));
  return outside.length === 0 ? inRegions : [...inRegions, outsideFold(regionList, outside)];
}

/** A click on the title selects the region and opens its fold. A second click closes it. */
function regionFold<Key>(regionList: RegionList<Key>, { key, label, color }: Region<Key>, inside: readonly ListEntry<Key>[]): HTMLElement {
  const { list } = regionList;
  const title = makeElement("summary");
  title.append(colourSwatch(color), makeElement("span", label, "group-name"), makeElement("span", String(inside.length), "group-count"));
  const fold = foldOf(regionList, `region:${String(key)}`, title, inside);
  const entry = list.entries.find((candidate) => candidate.key === key);
  if (entry === undefined) {
    return fold;
  }
  const isSelected = list.isSelected(key);
  title.classList.toggle("selected", isSelected);
  title.title = text.listSort.foldHelp(label);
  title.addEventListener("click", (event) => {
    event.preventDefault();
    fold.open = !(isSelected && fold.open);
    entry.select(event.shiftKey);
  });
  title.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    entry.openMenu?.(event);
  });
  return fold;
}

function outsideFold<Key>(regionList: RegionList<Key>, outside: readonly ListEntry<Key>[]): HTMLElement {
  const title = makeElement("summary");
  title.append(makeElement("span", text.listSort.outside, "group-name"), makeElement("span", String(outside.length), "group-count"));
  const fold = foldOf(regionList, "region:outside", title, outside);
  fold.classList.add("outside");
  return fold;
}

function foldOf<Key>({ list, closedRegions }: RegionList<Key>, name: string, title: HTMLElement, items: readonly ListEntry<Key>[]): HTMLDetailsElement {
  const fold = makeElement("details", "", "result-group copy-group region-group");
  fold.dataset["name"] = name;
  fold.open = !closedRegions.has(name);
  fold.append(title, ...items.map((entry) => listRow(list, entry)));
  return fold;
}
