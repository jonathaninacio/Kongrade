/**
 * What the card of a mod shows in the window.
 */

import { SUBLAYER_MAP } from "../../core/bnzon/patchTypes.ts";
import { isRiskyPatch } from "../../core/bnzon/riskyPatch.ts";
import { isNoStack } from "../../core/bnzon/sublayer/floorAbove.ts";
import type { ModCard } from "../patcherTypes.ts";
import type { ReadMod } from "./libraryFiles.ts";
import type { InstalledRecord, LibraryEntry } from "./libraryState.ts";
import type { ModatoryMod } from "./modatoryMod.ts";

export function cardOf({ id, sha256 }: Pick<LibraryEntry, "id" | "sha256">, mod: ReadMod, installed: InstalledRecord | undefined): ModCard {
  return { id, mandatory: false, ...shownDetails(id, mod), ...statusOf(sha256, installed), preview: previewAddress(mod.preview) };
}

export function modatoryCard({ patch, preview, sha256 }: ModatoryMod, installed: InstalledRecord | undefined): ModCard {
  return { ...cardOf({ id: patch.idNamespace, sha256 }, { patch, preview, problem: null }, installed), mandatory: true };
}

/**
 * The name of a mod of the list. When it cannot be read, its id still says it: "kongrade-editor/mods/mika/Lava temple".
 */
export function nameOf(id: string, { patch }: ReadMod): string {
  return patch?.name ?? id.split("/").at(-1) ?? id;
}

function shownDetails(id: string, mod: ReadMod): Omit<ModCard, "id" | "mandatory" | "status" | "installedVersion" | "preview"> {
  const { patch, problem } = mod;
  if (patch === null) {
    const noText = { version: null, description: null, releaseNotes: null };
    return { name: nameOf(id, mod), author: "unknown", ...noText, map: SUBLAYER_MAP, layerCount: 1, risky: false, noStack: false };
  }
  const { name, author, version, description, releaseNotes, map, layerCount } = patch;
  // Without its operations, nobody knows whether the mod has a tunnel OUT.
  const noStack = problem === null && isNoStack(patch);
  return { name, author, version, description, releaseNotes, map, layerCount, risky: isRiskyPatch(patch), noStack };
}

/** Compares the file of a mod with the version that the game has. */
function statusOf(sha256: string, installed: InstalledRecord | undefined): Pick<ModCard, "status" | "installedVersion"> {
  if (installed === undefined) {
    return { status: "notInstalled", installedVersion: null };
  }
  return installed.sha256 === sha256 ? { status: "installed", installedVersion: null } : { status: "update", installedVersion: installed.version };
}

/** The page cannot read files, so the picture is in its address. */
function previewAddress(preview: Uint8Array | null): string | null {
  return preview === null ? null : `data:image/png;base64,${Buffer.from(preview).toString("base64")}`;
}
