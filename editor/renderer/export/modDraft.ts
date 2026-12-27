/**
 * The mod of the session, ready to be a package.
 */

import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { EMPTY_MOD_INFO } from "../../viewer/document/modInfo.ts";
import { modPatch } from "../../viewer/export/modPatch.ts";
import type { ModDraft } from "../../viewer/package/shownPackage.ts";
import { assetOfPlacement } from "../create/modElements.ts";
import { ownPaletteOf } from "../create/modPalettes.ts";
import { text } from "../strings.ts";
import { userSettings } from "../window/userSettings.ts";

export function modDraftOf(mod: ModDocument): ModDraft {
  const words = text.exportPage;
  const details = mod.info ?? EMPTY_MOD_INFO;
  const { text: patchText, assets, pending, blocker } = modPatch(mod, assetOfPlacement, userSettings.appVersions, ownPaletteOf);
  return {
    fileName: `${details.name.trim() === "" ? words.unnamed : details.name}.bnzmap`,
    patchText,
    details,
    pending: pending.map(({ part, count }) => words.pending[part](count)),
    blocker: blocker === null ? null : words.blocked[blocker.kind]("labels" in blocker ? blocker.labels : []),
    assets,
  };
}
