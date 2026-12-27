/**
 * Compares the versions that a patch was made for with the versions that the user has.
 * A difference does not stop the patch, because it often still works. But the user must see it, and must understand it
 * if the patch then fails. So this file gives warnings, and a short hint that the patcher adds to its errors.
 * The recomp does not always record its versions. The warning then says that they are unknown.
 */

import type { InstalledVersions } from "../game/installedVersions.ts";
import type { BnzonPatch } from "./patchTypes.ts";

export interface CompatibilityReport {
  /** One sentence for each difference and each unknown version. */
  readonly warnings: readonly string[];
  /** Added to the message of an error. It is empty when the versions are the right ones. */
  readonly failureHint: string;
}

function compareOne(label: string, madeFor: string, installed: string | null): string | null {
  if (installed === null) {
    return `This patch was made for ${label} ${madeFor}; the installed ${label} version is unknown.`;
  }
  if (installed !== madeFor) {
    return `This patch was made for ${label} ${madeFor}, but ${label} ${installed} is installed.`;
  }
  return null;
}

export function checkCompatibility(patch: BnzonPatch, installed: InstalledVersions | null): CompatibilityReport {
  if (installed === null) {
    return { warnings: [], failureHint: "" };
  }
  const warnings = [
    compareOne("the recomp", patch.recompVersion, installed.recompVersion),
    compareOne("the game", patch.gameVersion, installed.gameVersion),
  ].filter((warning) => warning !== null);
  const failureHint =
    warnings.length === 0
      ? ""
      : ` (Versions differ: ${warnings.join(" ")} The difference may explain why this patch does not work here.)`;
  return { warnings, failureHint };
}
