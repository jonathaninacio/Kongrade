/**
 * What the scripts of a mod add to its patch, while it is being made.
 */

import { copyOfGameObject } from "../../../../core/bnzon/writtenCopies.ts";
import type { WrittenCopyObject, WrittenCopySwitch } from "../../../../core/bnzon/writtenOperations.ts";
import { type WrittenFields, type WrittenLink, writtenPoint } from "../../../../core/bnzon/writtenValues.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { type NewSwitch, switchCopy } from "../switchOperations.ts";
import type { ScriptObject } from "./scriptObjects.ts";

/** What the scripts of a mod add to its patch. The operations name no map: the export adds it. */
export interface CompiledScripts {
  /** The switches. They come first in the patch, because the links of the other operations name them. */
  readonly switches: readonly WrittenCopySwitch[];
  /** The objects that make the scripts work, in the order they must be made. */
  readonly objects: readonly WrittenCopyObject[];
  /** The links to add to the elements of the mod, by the seed of the element. */
  readonly links: ReadonlyMap<string, WrittenFields>;
  /** The seeds of the Write blocks that must be able to break. */
  readonly breakable: ReadonlySet<string>;
  /** The seeds of the characters whose second line a script chooses. */
  readonly nextLines: ReadonlySet<string>;
  /** The seeds of the characters whose scene plays once. */
  readonly scenesOnce: ReadonlySet<string>;
  /** The seeds of the enemies that must not come back once beaten. */
  readonly neverBack: ReadonlySet<string>;
  /** The files that the map must load. */
  readonly preload: ReadonlySet<string>;
}

/** A switch of the patch, for the links that use it. */
export interface SwitchRef {
  readonly seed: string;
  /** True when the save keeps it. The game has other links for these switches. */
  readonly saved: boolean;
}

export class ScriptDraft implements CompiledScripts {
  readonly switches: WrittenCopySwitch[] = [];
  readonly objects: WrittenCopyObject[] = [];
  readonly links = new Map<string, WrittenFields>();
  readonly breakable = new Set<string>();
  readonly nextLines = new Set<string>();
  readonly scenesOnce = new Set<string>();
  readonly neverBack = new Set<string>();
  readonly preload = new Set<string>();
  readonly #switchesBySeed = new Map<string, SwitchRef>();
  readonly #relative: (place: Vector3) => Vector3;

  /** `relative` turns a place of the map into a place of the patch. */
  constructor(relative: (place: Vector3) => Vector3) {
    this.#relative = relative;
  }

  /** Adds a link to an element of the mod. */
  addLink(seed: string, name: string, value: readonly WrittenLink[]): void {
    this.links.set(seed, { ...this.links.get(seed), [`Links.${name}`]: value });
  }

  hasLink(seed: string, name: string): boolean {
    return this.links.get(seed)?.[`Links.${name}`] !== undefined;
  }

  switchOf(seed: string): SwitchRef | undefined {
    return this.#switchesBySeed.get(seed);
  }

  /** Makes a switch, or gives the one that already has this seed. */
  newSwitch(wanted: NewSwitch): SwitchRef {
    const known = this.switchOf(wanted.seed);
    if (known !== undefined) {
      return known;
    }
    this.switches.push(switchCopy(wanted));
    const made = { seed: wanted.seed, saved: wanted.saved };
    this.#switchesBySeed.set(wanted.seed, made);
    return made;
  }

  /** Adds a copy of an object of the game at a place of the map. `more` holds what is not a field of the object. */
  addObject(model: ScriptObject, seed: string, at: Vector3, set: WrittenFields, more: Partial<WrittenCopyObject> = {}): void {
    this.objects.push({ ...copyOfGameObject(model, {}, seed, this.point(at), set), ...more });
    if (model.preload !== undefined) {
      this.preload.add(model.preload);
    }
  }

  point(place: Vector3): WrittenCopyObject["moveTo"] {
    return writtenPoint(this.#relative(place));
  }
}
