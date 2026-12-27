/**
 * The tools of the Export page: the checks, the test install and the .bnzmap file.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { blockerText } from "../aiActions/changeDetails.ts";
import { scriptChecks } from "../checks/scriptChecks.ts";
import type { ModPatch } from "../export/exportTypes.ts";
import { modPatch } from "../export/modPatch.ts";
import type { AiHost } from "./aiHost.ts";
import { type AiTool, described, inputs, sentences, TEXT } from "./aiTool.ts";
import { workReview } from "./workReview.ts";

export const EXPORT_TOOLS: readonly AiTool[] = [
  {
    name: "check",
    description: sentences(
      "Checks the mod, as the Export page does.",
      "It says what stops the export, what the .bnzmap leaves out, and what can go wrong in the game.",
      "Its review says what is below the work expected: a missing language, a return cannon that is not under its tunnel, a bare cube…",
      "Fix the review before you say that the mod is done.",
    ),
    inputSchema: inputs(),
    run: check,
  },
  {
    name: "test_install",
    description: sentences(
      "Checks that Kongrade Patcher can install the mod, as Test install does.",
      "It does the whole install with the code of the patcher, after the mandatory mod. It writes nothing in the game.",
      "It takes less than a minute.",
      "The answer gives its warnings and how many files of the game it changes, or the error that would stop the patcher.",
    ),
    inputSchema: inputs(),
    run: async (host) => await host.exporter.testInstall(exportableMod(host)),
  },
  {
    name: "export_bnzmap",
    description: "Exports the mod as a new .bnzmap file. It is refused while check finds an error.",
    inputSchema: inputs({
      path: described(
        TEXT,
        sentences(
          "In file mode: the new file, ending in .bnzmap. A file that exists is never replaced.",
          "In window mode, leave it out: the editor shows its Export dialog to the user.",
        ),
      ),
    }),
    run: exportBnzmap,
  },
];

async function check(host: AiHost): Promise<JsonObject> {
  const mod = host.session.mod();
  const made = patchOf(host);
  const blocker = blockerText(made.blocker);
  const checks = blocker === null ? [...(await host.exporter.checks(made)), ...scriptChecks(mod.placements)] : [];
  return { blocker, leftOut: made.pending, checks, review: workReview(mod) };
}

async function exportBnzmap(host: AiHost, input: JsonObject): Promise<JsonObject> {
  const made = exportableMod(host);
  const error = (await host.exporter.checks(made)).find((found) => found.level === "error");
  if (error !== undefined) {
    throw new Error(`The checks before export found an error: ${JSON.stringify(error)}.`);
  }
  return await host.exporter.write(made, input["path"]);
}

/** The patch of the mod as it is now. */
function patchOf({ session, game }: AiHost): ModPatch {
  return modPatch(
    session.mod(),
    (placement) => game.assetOf(placement),
    game.versions,
    (asset, element) => game.ownPaletteOf(asset, element),
  );
}

/** Refused while something keeps the mod from being exported. */
function exportableMod(host: AiHost): ModPatch {
  const made = patchOf(host);
  const blocker = blockerText(made.blocker);
  if (blocker !== null) {
    throw new Error(blocker);
  }
  return made;
}
