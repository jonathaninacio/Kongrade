/**
 * Writes the scripts of a small mod, and finds things in what they give.
 */

import type { WrittenCopyObject } from "../../core/bnzon/writtenOperations.ts";
import type { WrittenFields, WrittenValue } from "../../core/bnzon/writtenValues.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { compileScripts } from "../../editor/viewer/export/scripts/compileScripts.ts";
import type { CompiledScripts } from "../../editor/viewer/export/scripts/scriptDraft.ts";
import type { ScriptBlockInput, ScriptWorld } from "../../editor/viewer/export/scripts/scriptRun.ts";
import type { ScriptTarget } from "../../editor/viewer/export/scripts/scriptTarget.ts";
import type { Script } from "../../editor/viewer/scripts/scriptTypes.ts";

/** The elements that the scripts of a test can name, by id. */
export type Targets = Readonly<Record<string, ScriptTarget>>;

/** What a test can change in the small mod. */
interface Options {
  /** The ids of its bananas. */
  readonly bananas?: readonly string[];
  readonly world?: ScriptWorld;
  /** Turns a place of the map into a place of the patch. */
  readonly relative?: (place: Vector3) => Vector3;
}

const WORLD: ScriptWorld = { center: [0, 0, 0], size: [1000, 1000, 1000] };

export function compiled(blocks: readonly ScriptBlockInput[], targets: Targets, options: Options = {}): CompiledScripts {
  const { bananas = [], world = WORLD, relative = (place) => place } = options;
  return compileScripts({ blocks, targetOf: (id) => targets[id] ?? null, bananas, scenes: [], world }, relative);
}

/** A Script block with this script. Its id is "sc". */
export function scriptBlock(script: Script, position: Vector3 = [10, 0, 0]): ScriptBlockInput {
  return { id: "sc", label: "Script", position, script };
}

export function objectWithSeed({ objects }: CompiledScripts, seed: string): WrittenCopyObject | undefined {
  return objects.find((object) => object.idSeed === seed);
}

/** The fields that an object changes. None when there is no such object. */
export function fieldsOf(object: WrittenCopyObject | undefined): WrittenFields {
  return object?.set ?? {};
}

/** The seed that the first entry of a link leads to. An empty text when there is none. */
export function linkedSeed(link: WrittenValue | undefined): string {
  return linkedSeeds(link)[0] ?? "";
}

/** The seeds that all the entries of a link lead to. */
export function linkedSeeds(link: WrittenValue | undefined): string[] {
  const entries: readonly WrittenValue[] = Array.isArray(link) ? link : [];
  return entries.flatMap((entry) => (typeof entry === "object" && "$node" in entry && typeof entry["$node"] === "string" ? [entry["$node"]] : []));
}
