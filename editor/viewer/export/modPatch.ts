/**
 * The export of a mod: from the elements that Create shows to a patch that Kongrade Patcher installs.
 *
 * A patch is a list of operations. Each kind of element has its own file in the folder "export":
 *   - copyOperations.ts: the objects, the bananas and the characters of the game;
 *   - talkOperations.ts and talkLines.ts: what the characters say;
 *   - pieceOperations.ts: the voxel pieces and the Write blocks, with the rains painted on them;
 *   - barrelOperations.ts, waterOperations.ts, zoneOperations.ts: the barrels, the water and the invisible areas;
 *   - scripts/compileScripts.ts: the Script blocks;
 *   - addedLinks.ts: the links to the switches of the mod;
 *   - patchHeader.ts: what the mod is, its tunnels and the settings of its floor.
 *
 * Some elements only serve in the editor, and the patch says nothing of them: the regions, and the Cameras that no
 * script or conversation shows. What the patch leaves out by lack of something is listed in `ModPatch.pending`.
 */

import { copyOfGameObject } from "../../../core/bnzon/writtenCopies.ts";
import type { WrittenCopyObject, WrittenOperation } from "../../../core/bnzon/writtenOperations.ts";
import { patchText } from "../../../core/bnzon/writtenPatch.ts";
import { withoutUnsafeCharacters } from "../../../core/formats/unsafeCharacters.ts";
import { withPlaceOf } from "../bake/bakedGroups.ts";
import { withoutRegions } from "../blocks/region/regionBlock.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { replacedPlaces } from "../scripts/scriptTargets.ts";
import { AddedLinks } from "./addedLinks.ts";
import { barrels, returnCannons } from "./barrelOperations.ts";
import { copiedElements, copiesOfMod, type ModCopies } from "./copiesOfMod.ts";
import { gameCopy } from "./copyOperations.ts";
import { blockerOf, pendingParts } from "./exportBlockers.ts";
import { andBlockSeed } from "./exportNames.ts";
import type { AppVersions, AssetOfPlacement, ModPatch, PaletteOfAsset } from "./exportTypes.ts";
import { PatchDraft } from "./patchDraft.ts";
import { patchHeader } from "./patchHeader.ts";
import { modelPiece, solidPieces } from "./pieceOperations.ts";
import { scriptedModOf } from "./scriptedMod.ts";
import { compileScripts } from "./scripts/compileScripts.ts";
import type { CompiledScripts } from "./scripts/scriptDraft.ts";
import { SWITCH_AND_MODEL } from "./scripts/scriptObjects.ts";
import { modSwitchCopy } from "./switchOperations.ts";
import { waterBlock } from "./waterOperations.ts";
import { dangerZones, noFogZones, recyclePairs, triggerAreas } from "./zoneOperations.ts";

/**
 * The shapes that some characters need besides the usual ones, by the name of the character. The game stops without
 * them.
 */
const NPC_SHAPES: ReadonlyMap<string, string> = new Map([["Npc2DodgeBoy", "VoxelBodyDodgeBoy"]]);

/** The patch of a mod, with what it leaves out and what keeps it from being exported. */
export function modPatch(given: ModDocument, assetOf: AssetOfPlacement, versions: AppVersions, paletteOf: PaletteOfAsset = () => undefined): ModPatch {
  const document = withReplacedPlaces(withoutRegions(given));
  const draft = new PatchDraft(document, assetOf, paletteOf);
  const copies = copiesOfMod(document, draft.placements, assetOf);
  const scripted = compileScripts(scriptedModOf(document, assetOf), draft.relative);
  const links = new AddedLinks(draft, copies.game, scripted);
  const operations = operationsOf(draft, copies, scripted, links);
  return {
    text: patchText({ ...patchHeader(draft, versions), operations }, withoutUnsafeCharacters),
    assets: draft.assets,
    pending: pendingParts(draft, copies, links),
    blocker: blockerOf(document, assetOf, versions),
  };
}

/** The mod with each element that takes the place of another one, in a script, put where that other one stands. */
function withReplacedPlaces(document: ModDocument): ModDocument {
  return [...replacedPlaces(document.placements)].reduce((next, [to, from]) => withPlaceOf(next, to, from, document.placements), document);
}

/** All the operations of a patch. The switches come first, because the links of the others name them. */
function operationsOf(draft: PatchDraft, copies: ModCopies, scripted: CompiledScripts, links: AddedLinks): WrittenOperation[] {
  const made: WrittenOperation[] = [
    ...npcShapes(copies),
    ...copies.game.flatMap((copy) => gameCopy(draft, copy)),
    ...copies.models.map((copy) => modelPiece(draft, copy)),
    ...solidPieces(draft, scripted.breakable),
    ...noFogZones(draft),
    ...triggerAreas(draft, scripted.links),
    ...dangerZones(draft),
    ...draft.placements.water.flatMap((block) => waterBlock(draft, block)),
    ...recyclePairs(draft),
    ...returnCannons(draft),
    ...barrels(draft),
    ...andBlocks(draft),
    ...scripted.objects.map((object) => ({ ...object, ...draft.toMap })),
  ];
  const switches = [...draft.document.switches.filter(({ id }) => links.usedSwitches.has(id)).map(modSwitchCopy), ...scripted.switches];
  draft.needsLoaded(scripted.preload);
  return [...switches.map((copy) => ({ ...copy, ...draft.map })), ...made.map((operation) => links.addedTo(operation)), ...preloadEntries(draft)];
}

function npcShapes({ game }: ModCopies): WrittenOperation[] {
  const shapes = game.flatMap(({ asset }) => copiedElements(asset).flatMap(({ unitName }) => NPC_SHAPES.get(unitName) ?? []));
  return [...new Set(shapes)].map((shape) => ({ operation: "addVoxelNpcShape", shape }));
}

function andBlocks(draft: PatchDraft): WrittenCopyObject[] {
  return draft.placements.andBlock.map((block) => {
    draft.needsLoaded([SWITCH_AND_MODEL.preload]);
    return copyOfGameObject(SWITCH_AND_MODEL, draft.toMap, andBlockSeed(block), draft.point(block.position), { comment: `MOD: ${block.label}` });
  });
}

function preloadEntries({ map, preload }: PatchDraft): WrittenOperation[] {
  return preload.size === 0 ? [] : [{ operation: "addPreloadEntries", ...map, entries: [...preload] }];
}
