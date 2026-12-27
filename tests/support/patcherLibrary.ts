/**
 * Short ways to use the library of the patcher in the tests.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { JsonObject } from "../../core/formats/json.ts";
import type { ImportOptions, ModLibrary } from "../../patcher/library/modLibrary.ts";
import type { ModCard } from "../../patcher/patcherTypes.ts";
import { examplePackage } from "./examplePackage.ts";
import { MODATORY_EXIT } from "./sublayerTexts.ts";

/** Imports a mod, in the risky mode unless the test says otherwise. */
export function importTo(library: ModLibrary, bytes: Uint8Array, options: Partial<ImportOptions> = {}): string {
  return library.importMod({ name: "mod.bnzmap", bytes }, { riskyMode: true, ...options });
}

/** Puts a mandatory mod in the folder of the user. */
export function addModatory(library: ModLibrary, changes: JsonObject = {}): void {
  library.makeModatoryFolder();
  const modatory = { name: "Exit", idNamespace: "test/exit", risky: true, exit: MODATORY_EXIT, operations: [], ...changes };
  writeFileSync(join(library.modatoryFolder, "exit.bnzmap"), examplePackage(modatory));
}

/** The cards of all the mods, map after map. */
export function cardsOf(library: ModLibrary): ModCard[] {
  return library.chains(library.readModatory()).flatMap(({ mods }) => mods);
}

export function namesOf(library: ModLibrary): string[] {
  return cardsOf(library).map(({ name }) => name);
}
