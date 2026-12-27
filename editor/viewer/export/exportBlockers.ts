/**
 * What the Export page tells the author: what the patch leaves out, and what keeps the mod from being exported.
 */

import { textCodeProblem } from "../../../core/formats/texts/gameTextCodes.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { EMPTY_MOD_INFO, isModInfoValid } from "../document/modInfo.ts";
import { scenesWithoutCamera } from "../scripts/sceneOfScript.ts";
import { appearingThenDisappearing } from "../scripts/scriptTargets.ts";
import { elementTexts } from "../texts/elementTexts.ts";
import type { AddedLinks } from "./addedLinks.ts";
import type { ModCopies } from "./copiesOfMod.ts";
import type { AppVersions, AssetOfPlacement, ModPatchBlocker, PendingPart } from "./exportTypes.ts";
import type { PatchDraft } from "./patchDraft.ts";
import { leftOutTunnels } from "./patchHeader.ts";
import { scriptTargetOf } from "./scriptedMod.ts";
import { hasBananaLines } from "./talkLines.ts";
import { talkOfCharacter } from "./talkOperations.ts";

/** What the patch leaves out. */
export function pendingParts(draft: PatchDraft, copies: ModCopies, links: AddedLinks): PendingPart[] {
  const silent = copies.game.filter(({ placement }) => placement.dialogue !== undefined && talkOfCharacter(draft, placement) === null);
  const parts: PendingPart[] = [
    { part: "switches", count: links.missingSwitches },
    { part: "dialogues", count: silent.length },
    { part: "tunnels", count: leftOutTunnels(draft) },
    { part: "missing", count: copies.missing },
    { part: "cameras", count: scenesWithoutCamera(draft.document).length },
  ];
  return parts.filter(({ count }) => count > 0);
}

/** The first thing that keeps the mod from being exported. Null when it can be. */
export function blockerOf(document: ModDocument, assetOf: AssetOfPlacement, versions: AppVersions): ModPatchBlocker | null {
  if (versions.recompVersion === null || versions.gameVersion === null) {
    return { kind: "versions" };
  }
  if (!isModInfoValid(document.info ?? EMPTY_MOD_INFO)) {
    return { kind: "details" };
  }
  const blockers = [
    { kind: "appearsThenDisappears", labels: comeAndLeave(document, assetOf) },
    { kind: "bananaLines", labels: withoutBananaLines(document) },
    { kind: "unknownCodes", labels: withUnknownCodes(document) },
  ] as const;
  return blockers.find(({ labels }) => labels.length > 0) ?? null;
}

/** The characters that a script brings and that a script makes leave. The game only does one of the two. */
function comeAndLeave(document: ModDocument, assetOf: AssetOfPlacement): string[] {
  const isCharacter = (id: string): boolean => {
    const kind = scriptTargetOf(document, assetOf, id)?.kind;
    return kind === "npc" || kind === "giver";
  };
  const ids = new Set(appearingThenDisappearing(document.placements).filter(isCharacter));
  return document.placements.filter(({ id }) => ids.has(id)).map(({ label }) => label);
}

/** The characters of a sublayer that give a banana, but whose three lines are not all written. */
function withoutBananaLines({ kind, placements }: ModDocument): string[] {
  const givers = kind === "sublayer" ? placements.filter(({ dialogue }) => dialogue?.kind === "banana" && !hasBananaLines(dialogue)) : [];
  return givers.map(({ label }) => label);
}

/** The elements with a text that has a [[…]] mark which the game does not know. */
function withUnknownCodes(document: ModDocument): string[] {
  const hasUnknownCode = (id: string): boolean => {
    const texts = elementTexts(document, id)?.texts.flatMap((owner) => Object.values(owner.texts)) ?? [];
    return texts.some((said) => textCodeProblem(said) !== null);
  };
  return document.placements.filter(({ id }) => hasUnknownCode(id)).map(({ label }) => label);
}
