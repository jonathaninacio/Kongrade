/**
 * What the lists of View and of Create show: their elements, and what a click on each one does.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";

/** An element of a list. */
export interface ListEntry<Key> {
  readonly key: Key;
  readonly label: string;
  /** What kind of element it is, in one word. */
  readonly kind: string;
  /** What the search also reads: its class, its unit and its Id. */
  readonly terms: readonly string[];
  /** The slots of its materials, for the small square before its name. */
  readonly slots: readonly string[];
  /** The colour of this square for an element that has one of its own, such as a region. */
  readonly color?: string | undefined;
  /** True for an element that the open mod adds to the map. */
  readonly added: boolean;
  /** True when "MOD" shows before its name. Create shows it over a map of the game, to tell the two apart. */
  readonly hasModMark: boolean;
  /** Why it stays at the top of the list. */
  readonly pin: "tunnel" | "pinned" | null;
  readonly position: Vector3;
  /** `add` keeps what is already selected. */
  readonly select: (add: boolean) => void;
  /** Goes close to it in the view. */
  readonly focus: () => void;
  /** The group it belongs to. */
  readonly group?: string | undefined;
  /** True for a Write block that is baked together with its group. */
  readonly isBaked?: boolean | undefined;
  /** Opens its menu. `group` is given when the menu was asked on the title of its group. */
  readonly openMenu?: ((event: MouseEvent, group?: string) => void) | undefined;
  /** The elements that move with its row when the row is dragged to a group. */
  readonly dragged?: (() => readonly string[]) | undefined;
}

/** For the list "By region": what each region holds, then what is outside all of them. */
export interface RegionFolds<Key> {
  readonly regions: readonly { readonly key: Key; readonly label: string; readonly color: string; readonly inside: ReadonlySet<Key> }[];
  readonly outside: ReadonlySet<Key>;
}

export interface ElementList<Key> {
  readonly container: HTMLElement;
  /** The rows of the list by element. They are filled here, so that the caller can show another selection. */
  readonly rows: Map<Key, HTMLElement>;
  readonly entries: readonly ListEntry<Key>[];
  readonly search: string;
  readonly isSelected: (key: Key) => boolean;
  readonly selectGroup?: (name: string, add: boolean) => void;
  /** The list is by region when this is given. */
  readonly byRegion?: RegionFolds<Key> | undefined;
  readonly addToGroup?: (ids: readonly string[], group: string) => void;
}
