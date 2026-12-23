/**
 * Compares the versions a patch was made for with the versions the user has installed.
 *
 * A different recomp or game version does not block a patch: it often still works. But the user must be able to see
 * it, and understand it when the patch then fails. So this gives warnings, and a short hint that the patcher adds to its
 * error messages. When the installed versions are unknown (the recomp did not record them), it says so.
 */

import type { InstalledVersions } from "../game/installedVersions.ts";
import type { BnzonPatch } from "./bnzonTypes.ts";

export interface CompatibilityReport {
  /** One sentence per difference or unknown version, for the user. */
  readonly warnings: readonly string[];
  /** Added to an error message when the patch fails; empty when the versions match. */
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
