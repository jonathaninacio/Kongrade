/**
 * The Export environment makes the .bnzmap of the session's mod: its
 * patch.bnzon holds everything Create made that the patch can say, by default, each part the way the tests in game
 * validated:
 *
 *   - the header: the mod's details (the same ones Create's Properties show), the versions the app knows, and its Id
 *     namespace ("kongrade-editor/mods/<author>/<name>": the same mod gives the same Ids, export after export);
 *   - its tunnels: only where they open and where they face (`arrival`, `exit`); Kongrade Patcher makes them at
 *     installation. A sublayer (`kind: "sublayer"`) has both, every place relative to its arrival
 *     tunnel (the patcher gives the floor and its height); a game layer names its map (`map`, `scenario`, `risky`) and
 *     declares its tunnel copies, in the map's places;
 *   - a voxel piece (a "VoxelFixMapParts" element): a piece derived from the game's ("addVoxelPiece", "derived": a copy
 *     of its line does not show), on the copy's cell size, with its materials, every rain of the mod
 *     painted on it as Create's Bake shows (editor/viewer/terrainPreview.ts, same seeds), and its Priority;
 *   - a rain is painted on the pieces, not copied (the game never paints a piece made on the fly); a custom
 *     rain too (its own settings), the rains in the order of their priority (lower first);
 *   - an NPC with a balloon dialogue (one, two or three balloons): "addTalkingNpc", a copy of the NPC from its own map
 *     ("fromMap" when another), its lines in every language given, its idle animation ("WaitAnim");
 *   - a game banana in a sublayer: "addBanana" (a new collectable of the sublayer's floor, copied from its own map,
 *     saved by the game: "saveData"), its name in every language given (the game's own names while not changed);
 *   - a RecycleVoxel pair: a "copyObject" of a pair of the game (`RECYCLE_VOXEL_MODEL`), box A at its place, box B (the
 *     linked object "Links.RecycleTarget.0") at its offset from A ("linkedOffsets"), each turned and sized as in Create;
 *   - every other element: a "copyObject" (the asset's element, the other parts of a group, then its placed dependencies
 *     when captured with them; an element after the ones its links lead to), with an Id seed of its own ("<copy>/<original
 *     Id>"), its links to the copy's other elements pointing to their copies, where Create shows it (copy · first⁻¹ ·
 *     element: "Rotate", "Scale" written when they differ from the original's), with its Priority and "WaitAnim";
 *   - a copy of an imported model (the Import environment): "addVoxelPiece" with a "model" source, its elements as STL
 *     files in the package's "assets/" (`ModPatch.assets`, one set per model however many copies), on the model's cell
 *     size, turned and sized as in Create, every rain of the mod painted on it as on a derived piece;
 *   - the mod's switches that something uses (editor/viewer/switchLinks.ts): one "copySwitch" each, first; each slot
 *     of a copy given a switch becomes a link of its copy ({"$node": …} in its "set"), and an NPC's line after a switch
 *     of the mod its "SwitchEventChange[Save]" link; an AND block is a copy of the game's SwitchAnd;
 *   - the copies' preload lines ("addPreloadEntries", each line once).
 *
 * A character of the "NPCs" category (editor/viewer/gameNpcList.ts) goes without the game's links ("remove"), and without
 * lines of its own it gets the one-balloon event file: never its own scene of the game's story. DodgeBoy's body is only
 * in DK Island's shapes: a mod that copies him asks the patcher to add it ("addVoxelNpcShape").
 *
 * An NPC that gives a banana (the Dialogue tab's "Gives a banana", a sublayer only): "addTalkingNpc" with "givesBanana",
 * then its banana, "addBanana" with "givenBy" (GIVEN_BANANA). Its three lines must be written: the export waits for them.
 *
 * A conversation that shows a scene ("scene") says what its camera shows and for how long; without a Camera chosen it is
 * an ordinary conversation. A Script block's own camera is a camera zone (scriptExport.ts); the Camera elements themselves
 * are not exported (editor/viewer/cameraBlock.ts).
 *
 * What the patch cannot say yet is listed (`ModPatch.pending`), so the window says it: the mod's switches, dialogues of
 * an NPC whose first balloon is empty in every language, more than one tunnel of a kind,
 * copies whose asset is no longer in the catalogue, and scripts or conversations that show a camera not chosen.
 *
 * Plain data, without dependencies on the window (tests/viewer/modExport.test.ts).
 */

import { dataNumber } from "../../core/formats/numbers.ts";
import type { CapturedElement, CatalogueAsset } from "./assetCatalogue.ts";
import { isVoxelSolid, voxelSolidOf } from "./modDocument.ts";
import { bakedGroupOf, bakedLeads, withPlaceOf } from "./bakedGroups.ts";
import { andInputLinks, copySwitchOperation, isSwitchAnd, switchInSlot, switchLinkValue, switchSlotsOf, SWITCH_AND_MODEL, type SwitchSlot } from "./switchLinks.ts";
import { modIdKey, type ModInfo } from "./modDocument.ts";
import { isWaterBlock, waterOf, type WaterLook, type WaterType } from "./modDocument.ts";
import { EMPTY_MOD_INFO, isCustomRain, customRainOf, RECYCLE_VOXEL_KEY, isRecyclePair, type PlacementTransform, cellSizeOf, floorBoxOf, isMovingCamera, isReturnCamera, showsIntroView, introCamerasOf, type FloorBoxName, isWorldResetBlock, worldResetOf, isReturnCannon, isModInfoValid, isRiskyDocument, placementTunnel, tunnelOfPlacement, type ModDocument, type ModPlacement, type Tunnel, type TunnelName, type Vec3 } from "./modDocument.ts";
import { elementTransform } from "./placementAsset.ts";
import { customRainPaint, orderedModRains, rainOf, rainsOn, writeBlockPieces } from "./terrainPreview.ts";
import { DIALOGUE_EVENT_FILES, type NpcDialogue } from "./npcDialogue.ts";
import { isBananaUnit } from "./bananaName.ts";
import { appearingThenDisappearing, isScriptBlock, replacedPlaces, scriptOf, scriptSeconds } from "./scriptBlock.ts";
import { barrelOf, facingOf, flightOf, gameShotOf, isBarrel, lastOfChainFirst, shootsRightAt } from "./barrelBlock.ts";
import { CANNON_PRELOAD, cannonCopies, LONE_BARREL_PRELOAD, loneBarrelCopy, loneBarrelSeed } from "../../core/bnzon/cannonRecipe.ts";
import { withoutRegions } from "./regionBlock.ts";
import { dangerZoneSeed, dangerZoneSize, DEATH_AREA_MODEL, isDangerZone, isSurviveZone, SURVIVE_CHANGES } from "./dangerZone.ts";
import { isTriggerArea, TRIGGER_AREA_MODEL, triggerAreaSeed, triggerAreaSize, triggerAreasOf } from "./triggerArea.ts";
import { isCamera } from "./cameraBlock.ts";
import { sceneForGame, scenesWithoutCamera, shotOfScript, talkSeconds, talkStarting, type SceneForGame } from "./scriptCamera.ts";
import { BREAK_MODEL, BREAK_SETTINGS, comesBackOnceBeaten, compileScripts, countsAsBanana, FRAMES_PER_SECOND, kindOfClass, type ScriptBlockInput, type ScriptTarget, type ScriptWorld } from "./scriptExport.ts";
import { filledTexts, type LanguageTexts } from "./gameTexts.ts";
import type { RainfallPaint } from "../../core/voxel/rainfallAreas.ts";
import { namespaceMark } from "../../core/bnzon/namespaceMark.ts";
import { textCodeProblem, withoutTextCodes } from "../../core/formats/textCodes.ts";
import { withoutUnsafeCharacters, withoutUnsafeNameCharacters } from "../../core/formats/unsafeCharacters.ts";
import { elementTexts } from "./modTexts.ts";
import { FOG_BALL_HEIGHT, FOG_BALL_WIDTH, FOG_ZONE, sublayerNamesOf } from "../../core/bnzon/sublayerShared.ts";
import { MOOD_SETTINGS_KIND, OWN_MOOD, PICTURE_SETTINGS_KIND, PICTURE_SETTING_HASHES, type MoodValues } from "../../core/game/moodSettings.ts";
import { writeStl } from "../../core/formats/stl.ts";
import { decodeTriangles, isModelPlacement, modelOfPlacement, modelsOf, pieceTypeOf, type ImportedModel } from "./modDocument.ts";

/** The versions the header records (null: not known, the recomp's folder not chosen). */
export interface AppVersions {
  readonly recompVersion: string | null;
  readonly gameVersion: string | null;
}

/** A part of the mod the patch does not hold yet, and how many. */
export interface PendingPart {
  readonly part: "switches" | "dialogues" | "tunnels" | "missing" | "cameras";
  readonly count: number;
}

/** Why the patch cannot be exported yet (null: it can). */
/**
 * What keeps the mod from being exported: the versions unknown, its details missing, or a copy that a script makes
 * NPC that a script makes appear and another makes disappear (`labels`: their names; the game cannot: scriptBlock.ts
 * `appearingThenDisappearing`).
 */
export type ModPatchBlocker =
  | { readonly kind: "versions" }
  | { readonly kind: "details" }
  | { readonly kind: "appearsThenDisappears"; readonly labels: readonly string[] }
  | { readonly kind: "bananaLines"; readonly labels: readonly string[] }
  | { readonly kind: "unknownCodes"; readonly labels: readonly string[] }
  | null;

/** The mod as its patch: the text, what it leaves out, what keeps it from being exported. */
export interface ModPatch {
  readonly text: string;
  /** The package's own files, by their path below "assets/" (the imported models' STL files). */
  readonly assets: ReadonlyMap<string, Uint8Array>;
  readonly pending: readonly PendingPart[];
  readonly blocker: ModPatchBlocker;
}

/** The asset a copy places (the catalogue's, or for an ungrouped copy its one element's: placementAsset). */
export type AssetOfPlacement = (placement: ModPlacement) => CatalogueAsset | undefined;

/**
 * The Id namespace of a mod: the same identity gives the same Ids, so an update keeps the player's save. The identity is
 * the mod's frozen `idKey` (modDocument.ts), else its author and name.
 */
export function modIdNamespace(info: Pick<ModInfo, "name" | "author" | "idKey">): string {
  return `kongrade-editor/mods/${withoutUnsafeNameCharacters(modIdKey(info))}`;
}

/** The seed of a copied element's new Id. */
export function copySeed(placement: Pick<ModPlacement, "id">, originalId: string): string {
  return `${placement.id}/${originalId}`;
}

/** A number as the patch writes it: 3 decimals at most (a millimetre), no "-0" (core/formats/numbers.ts). */
function tidy(value: number): number {
  return dataNumber(value);
}

function point(vector: Vec3): { X: number; Y: number; Z: number } {
  return { X: tidy(vector[0]), Y: tidy(vector[1]), Z: tidy(vector[2]) };
}

function differs(a: Vec3, b: Vec3): boolean {
  return a.some((value, index) => Math.abs(value - (b[index] ?? 0)) > 1e-4);
}

/** "Rotate" or "Scale" set, one value per axis (32-bit floats, as the maps write them), of the copy or of a linked object. */
function vectorChanges(field: "Rotate" | "Scale", vector: Vec3, linkPath = ""): Record<string, { $f32: number }> {
  const at = linkPath === "" ? field : `${linkPath}.${field}`;
  return { [`${at}.X`]: { $f32: tidy(vector[0]) }, [`${at}.Y`]: { $f32: tidy(vector[1]) }, [`${at}.Z`]: { $f32: tidy(vector[2]) } };
}

/** "Priority" and "WaitAnim" chosen in Create (absent: the game's own), as the patch sets them. */
function ownSettings(placement: ModPlacement): Record<string, { $i32: number }> {
  return {
    ...(placement.priority === undefined ? {} : { Priority: { $i32: placement.priority } }),
    ...(placement.waitAnim === undefined ? {} : { WaitAnim: { $i32: placement.waitAnim } }),
  };
}

/** The body shapes the patcher adds to the game's usual ones, by the actor that needs them (it crashes without). */
const ISLAND_SHAPES: Readonly<Record<string, string>> = { Npc2DodgeBoy: "VoxelBodyDodgeBoy" };

/** The game's links a copy of an asset's element goes without, as the patch's "remove". */
function leftOutLinksOf(asset: CatalogueAsset, element: CapturedElement): { remove?: string[] } {
  const names = element === asset.element ? (asset.leftOutLinks ?? []) : [];
  return names.length === 0 ? {} : { remove: names.map((name) => `Links.${name}`) };
}

/** Where an imported model's element goes in the package (below "assets/"). */
export function modelAssetPath(model: Pick<ImportedModel, "id">, index: number): string {
  return `models/${model.id}/element${index + 1}.stl`;
}

/** The game piece a voxel element shows (its "VoxelFixMapParts" line names it), or null when it is no piece. */
function pieceOf(element: CapturedElement): string | null {
  return element.className === "VoxelFixMapParts" ? element.unitName : null;
}

/** A piece's name, unique in the game: "Kg", the mod's mark, the copy's id (and its element's place in a group). */
export function pieceName(namespace: string, placement: Pick<ModPlacement, "id">, index: number): string {
  return `Kg${namespaceMark(namespace)}_${placement.id.replace(/[^A-Za-z0-9]/g, "")}${index === 0 ? "" : `_${index}`}`;
}

/** The other balloons of a dialogue of two or three balloons, as "addTalkingNpc" names them. */
const MORE_BALLOONS: Readonly<Partial<Record<string, string>>> = {
  TalkBalloon_SwitchLow: "SwitchLow",
  TalkBalloon_SwitchHigh: "SwitchHigh",
  TalkBalloon_BreakOn: "BreakOn",
};

/** The link that makes an NPC say a line once its switch is on (a saved switch: the "Save" one). */
const LINE_LINKS: Readonly<Partial<Record<string, (saved: boolean) => string>>> = {
  TalkBalloon_SwitchOn: (saved) => (saved ? "SwitchEventChangeSave" : "SwitchEventChange"),
  TalkMessage_SwitchOn: (saved) => (saved ? "SwitchEventChangeSave" : "SwitchEventChange"),
  TalkBalloon_SwitchLow: (saved) => (saved ? "NewSwitchEventChangeSave" : "NewSwitchEventChange"),
  TalkBalloon_SwitchHigh: (saved) => (saved ? "NewSwitchEventChange2Save" : "NewSwitchEventChange2"),
};

/** A line's texts, only the languages that have one. */
function saidTexts(dialogue: NpcDialogue, key: string): Record<string, string> {
  const texts = dialogue.lines.find((line) => line.key === key)?.texts ?? {};
  return Object.fromEntries(Object.entries(texts).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""));
}

/** True when a banana giver's three lines each have a text (in at least one language): the patcher needs all three. */
export function bananaLinesWritten(dialogue: NpcDialogue): boolean {
  return dialogue.lines.every((line) => Object.keys(saidTexts(dialogue, line.key)).length > 0);
}

/**
 * A balloon dialogue as "addTalkingNpc" says it: one balloon (its line after a switch: "afterSwitch"), or two or three
 * (the others: "moreBalloons"); a banana giver's three lines ("line", "afterSwitch", "thirdLine", "givesBanana"). Null
 * when its first balloon is empty in every language, or a banana giver's lines are not all written.
 */
function talkOf(dialogue: NpcDialogue): Record<string, unknown> | null {
  const said = (key: string): Record<string, string> => saidTexts(dialogue, key);
  const lineOf = (texts: Record<string, string>): string => texts["USen"] ?? Object.values(texts)[0] ?? "";
  if (dialogue.kind === "banana") {
    if (!bananaLinesWritten(dialogue)) {
      return null;
    }
    const [offer, giving, given] = ["BananaOffer", "BananaGiving", "BananaAlreadyGiven"].map(said) as [Record<string, string>, Record<string, string>, Record<string, string>];
    return {
      talk: "message",
      line: lineOf(offer),
      lines: offer,
      afterSwitch: { talk: "message", line: lineOf(giving), lines: giving },
      thirdLine: { line: lineOf(given), lines: given },
      givesBanana: true,
    };
  }
  if (dialogue.kind === "conversation" || dialogue.kind === "scene") {
    // DK talks to the NPC: pages on the screen ("message"), the line after a switch a conversation too.
    const opening = said("TalkMessage");
    if (Object.keys(opening).length === 0) {
      return null;
    }
    const next = said("TalkMessage_SwitchOn");
    return {
      talk: "message",
      line: lineOf(opening),
      lines: opening,
      ...(Object.keys(next).length === 0 ? {} : { afterSwitch: { talk: "message", line: lineOf(next), lines: next } }),
    };
  }
  const first = said("TalkBalloon");
  if (Object.keys(first).length === 0) {
    return null;
  }
  if (dialogue.kind !== "balloon") {
    const more = Object.entries(MORE_BALLOONS)
      .filter(([key]) => dialogue.lines.some((line) => line.key === key))
      .map(([key, name]) => ({ key: name, texts: said(key) }))
      .filter((balloon) => Object.keys(balloon.texts).length > 0)
      .map((balloon) => ({ key: balloon.key, line: lineOf(balloon.texts), lines: balloon.texts }));
    return { line: lineOf(first), lines: first, ...(more.length === 0 ? {} : { moreBalloons: more }) };
  }
  const after = said("TalkBalloon_SwitchOn");
  return { line: lineOf(first), lines: first, ...(Object.keys(after).length === 0 ? {} : { afterSwitch: { line: lineOf(after), lines: after } }) };
}

function rainJson(rain: RainfallPaint, origin: Vec3): object {
  const { center, rotation, scale, ...settings } = rain;
  return { ...settings, center: point([center[0] - origin[0], center[1] - origin[1], center[2] - origin[2]]), rotation: point(rotation), scale: point(scale) };
}

/** The elements a copy places: the asset's element, the other parts of a group, then its placed dependencies. */
export function copiedElements(asset: CatalogueAsset): CapturedElement[] {
  return [asset.element, ...asset.parts, ...(asset.withDependencies ? asset.dependencies : [])];
}

/**
 * The elements in the order the patcher copies them: an element after the ones its links lead to. The patcher accepts a
 * copy whose links hold an object copied before it (the same Id: the game stores a link's target inside the link), not
 * a copy whose Id an earlier copy's link already holds. Links that loop keep the elements' own order.
 */
export function copyOrder(elements: readonly CapturedElement[]): CapturedElement[] {
  const byId = new Map(elements.map((element) => [element.id, element]));
  const ordered: CapturedElement[] = [];
  const seen = new Set<string>();
  const visit = (element: CapturedElement): void => {
    if (seen.has(element.id)) {
      return;
    }
    seen.add(element.id);
    for (const link of element.links) {
      const target = byId.get(link.targetId);
      if (target !== undefined) {
        visit(target);
      }
    }
    ordered.push(element);
  };
  elements.forEach(visit);
  return ordered;
}

/** The longest banana name the patch takes (core/bnzon/parseBnzon.ts). */
const BANANA_NAME_MAX = 64;

/**
 * The banana an NPC gives: a copy of a game banana that no one holds (its catalogue asset's map and Id, and the preload
 * lines the catalogue gives it), put `offset` from the NPC (in metres: 1.5 above, 4.7 behind along the map's Z), as
 * in the lots that worked in the game. The game gives it from the NPC's link: its place is
 * not where DK gets it.
 */
const GIVEN_BANANA = {
  map: "LakeLevelStage",
  id: "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb",
  preload: ["Model/BananamondSub.BananamondSub.bfres", "AS/BananamondSub.root.asb", "AS/Bananamond.root.asb"],
  offset: [0, 1.5, -4.7] as Vec3,
} as const;

/** The idSeed of the banana an NPC of the mod gives. */
function givenBananaSeed(placement: Pick<ModPlacement, "id">): string {
  return `${placement.id}/given-banana`;
}

/** An element's name as a name the game shows: never a code, nor a character that no text of the game may hold. */
function shownInGame(label: string): string {
  const plain = withoutUnsafeNameCharacters(withoutTextCodes(label)).trim();
  return [...plain].slice(0, BANANA_NAME_MAX).join("");
}

/** The elements with a text that holds a [[…]] mark which is not a code of the game: their names. */
function withUnknownCodes(document: Pick<ModDocument, "placements">): string[] {
  return document.placements
    .filter(({ id }) => elementTexts(document, id)?.texts.some(({ texts }) => Object.values(texts).some((said) => textCodeProblem(said) !== null)) === true)
    .map(({ label }) => label);
}

/** A banana giver's banana names as "addBanana" says them: its own, else "Banana of <the NPC's name>". */
function givenBananaNamesOf(placement: ModPlacement, dialogue: NpcDialogue): Record<string, unknown> {
  const names = filledTexts(dialogue.bananaName ?? {});
  const fallback = shownInGame(`Banana of ${placement.label}`);
  return { name: names["USen"] ?? Object.values(names)[0] ?? fallback, ...(Object.keys(names).length > 0 ? { names } : {}) };
}

/**
 * A banana's or a checkpoint's names as the patch says them: `name` (its comment, and the name in a language not given)
 * and `names`; without any, its label.
 */
function gameNamesOf(placement: ModPlacement, texts: LanguageTexts, unnamed: string): Record<string, unknown> {
  const names = filledTexts(texts);
  const fallback = shownInGame(placement.label);
  const name = names["USen"] ?? Object.values(names)[0] ?? (fallback === "" ? unnamed : fallback);
  return { name, ...(Object.keys(names).length > 0 ? { names } : {}) };
}

/**
 * The "copyObject" operations of one copy (its elements where Create shows them, `origin` taken away); with `banana`,
 * the asset's own element is a game banana, added as a new collectable of the sublayer ("addBanana").
 */
function copyOperations(
  placement: ModPlacement,
  asset: CatalogueAsset,
  copied: readonly CapturedElement[],
  origin: Vec3,
  toMap: Record<string, unknown>,
  scenarios: unknown,
  banana = false,
  paletteOf: PaletteOfAsset = () => undefined,
): object[] {
  const copiedIds = new Set(copied.map((element) => element.id));
  return copyOrder(copied).map((element): object => {
    // A link to another copied element points to its copy: "Links.<name>.<index>" gets that copy's seed.
    const linkIdSeeds: Record<string, string> = {};
    const indexOfName = new Map<string, number>();
    for (const link of element.links) {
      const index = indexOfName.get(link.name) ?? 0;
      indexOfName.set(link.name, index + 1);
      if (copiedIds.has(link.targetId)) {
        linkIdSeeds[`Links.${link.name}.${index}`] = copySeed(placement, link.targetId);
      }
    }
    const shown = elementTransform(placement, asset.element, element);
    const set = {
      ...(differs(shown.rotation, element.rotation) ? vectorChanges("Rotate", shown.rotation) : {}),
      ...(differs(shown.scale, element.scale) ? vectorChanges("Scale", shown.scale) : {}),
      ...(element === asset.element ? ownSettings(placement) : {}),
      ...(element === asset.element && asset.leftOutLinks !== undefined && element.fields["EventFileParamPath"] !== DIALOGUE_EVENT_FILES.balloon
        ? { EventFileParamPath: DIALOGUE_EVENT_FILES.balloon }
        : {}),
    };
    if (banana && element === asset.element) {
      return {
        operation: "addBanana",
        scenarios,
        fromMap: asset.stage,
        copyOf: element.id,
        idSeed: copySeed(placement, element.id),
        ...(Object.keys(linkIdSeeds).length > 0 ? { linkIdSeeds } : {}),
        moveTo: point([shown.position[0] - origin[0], shown.position[1] - origin[1], shown.position[2] - origin[2]]),
        ...gameNamesOf(placement, placement.bananaName?.texts ?? {}, "Banana"),
        saveData: true,
        // Its rotation always written (its three axes): the patcher turns it with the sublayer.
        set: { ...vectorChanges("Rotate", shown.rotation), ...(differs(shown.scale, element.scale) ? vectorChanges("Scale", shown.scale) : {}), ...ownSettings(placement) },
      };
    }
    return {
      operation: "copyObject",
      fromMap: asset.stage,
      fromScenario: asset.scenario,
      fromList: element.list,
      objectId: element.id,
      ...toMap,
      scenarios,
      toList: element.list,
      idSeed: copySeed(placement, element.id),
      ...leftOutLinksOf(asset, element),
      ...(Object.keys(linkIdSeeds).length > 0 ? { linkIdSeeds } : {}),
      moveTo: point([shown.position[0] - origin[0], shown.position[1] - origin[1], shown.position[2] - origin[2]]),
      ...(Object.keys(set).length > 0 ? { set } : {}),
      // A water piece copied whole keeps the palette of its map (the Rhinodrome's has no Water).
      ...(isWaterVoxelPiece(element) ? palettePart(placement.palette ?? paletteOf(asset, element)) : {}),
      ...(element === asset.element && placement.checkpointName !== undefined ? { checkpointName: gameNamesOf(placement, placement.checkpointName.texts, "Checkpoint") } : {}),
    };
  });
}

/**
 * A water piece of the game the export copies whole (`WaterVoxelFixMapParts`, the floating balls; `…KeyMoveMapParts`,
 * the moving ones): its voxels are Water slots of its map's palette.
 */
export function isWaterVoxelPiece(element: Pick<CapturedElement, "className">): boolean {
  return /^WaterVoxel\w*MapParts$/.test(element.className);
}

/**
 * The game's swim zones a Water block copies, by its type (their Material 0, 1, 2 is
 * normal water, poison, icy water; AreaCubeCenter boxes, 10 m per unit of scale, centred). Checked against the game in
 * tests/game.
 */
export const WATER_ZONES: Readonly<Record<WaterType, { readonly map: string; readonly id: string }>> = {
  normal: { map: "IceTutorialStage", id: "f983a2e8-3988-4dfb-9164-0166e31cbddb" },
  poison: { map: "RushBossStage", id: "e917e86c-0199-49b8-8a88-eb0e95b36acb" },
  icy: { map: "ShovelSnowStage", id: "2c56589e-51d6-4763-8d6c-94ea814c1dc6" },
};

/**
 * The game's water surfaces a Water block lays on its zone, by its look (seen in game): each a piece of the ObjectList of
 * its map's scenario 1, its model's size across (X, Z) and the middle of its top in the model's frame (the lake's is not
 * on its origin), and the lines of the preload list it needs (read with the
 * editor's capture). Checked against the game in tests/game.
 */
export const WATER_SURFACES: Readonly<
  Record<WaterLook, { readonly map: string; readonly id: string; readonly unit: string; readonly size: readonly [number, number]; readonly top: Vec3; readonly height: number; readonly preload: readonly string[] }>
> = {
  melt: {
    map: "MeltLevelStage",
    id: "51ffc376-c6e6-4c07-a242-6e7ff0f20f5e",
    unit: "MeltLevelWaterSurface03",
    size: [29.4, 30.8],
    top: [0, 0, 0],
    height: 0,
    preload: ["Pack/Actor/MeltLevelWaterSurface03.pack", "Model/MeltLevelWaterSurface03.MeltLevelWaterSurface03.bfres", "Voxel/VoxelMaterial/Water005.vmat"],
  },
  iceTutorial: {
    map: "IceTutorialStage",
    id: "3584e75a-c205-40d9-b15f-911de57ce285",
    unit: "IceLevelTutorialWaterSurface00",
    size: [19.2, 59.2],
    top: [0, 0, 0],
    height: 0,
    preload: ["Pack/Actor/IceLevelTutorialWaterSurface00.pack", "Model/IceLevelTutorialWaterSurface00.IceLevelTutorialWaterSurface00.bfres"],
  },
  iceTrial: {
    map: "IceTrialStage",
    id: "1e648e15-3d52-4bb1-aa1c-88beb426a16a",
    unit: "IceTrialWaterSurface00",
    size: [57.6, 200],
    top: [0, 0, 0],
    height: 0,
    preload: ["Pack/Actor/IceTrialWaterSurface00.pack", "Model/IceTrialWaterSurface00.IceTrialWaterSurface00.bfres", "Voxel/VoxelMaterial/Water005.vmat"],
  },
  lake: {
    map: "LakeLevelStage",
    id: "018a567e-9098-437e-9a4c-5d1360f465aa",
    unit: "LakeLevelWaterSurface03",
    size: [55, 55],
    top: [0, -2.5, -36],
    height: 0,
    preload: ["Voxel/VoxelMaterial/Water005.vmat", "Pack/Actor/LakeLevelWaterSurface03.pack", "Model/LakeLevelWaterSurface03.LakeLevelWaterSurface03.bfres"],
  },
  forestPoison: {
    map: "ForestLevelStage",
    id: "b9bfe61b-4ef7-485e-a6ba-2a8cce6b311c",
    unit: "ForestLevelBioWaterSurface00",
    size: [9000, 9000],
    top: [0, 0.1, 0],
    // Its rock goes 10 m down under the water: shrunk to the block's height when lower.
    height: 10.1,
    preload: [
      "Voxel/VoxelMaterial/BaseRock002.vmat",
      "Voxel/VoxelMaterial/Poison000.vmat",
      "Pack/Actor/ForestLevelBioWaterSurface00.pack",
      "Model/ForestLevelBioWaterSurface00.ForestLevelBioWaterSurface00.bfres",
      "Pack/Actor/ForestLevelModel27.pack",
      "Model/ForestLevelModel27.ForestLevelModel27.bfres",
    ],
  },
};

/**
 * A Water block's two copies (its zone, its surface on the zone's top, stretched to it, the surface's model put back on
 * the block's middle) and the preload lines they need. Only its turn around the vertical counts (the water stays flat).
 */
export function waterOperations(block: ModPlacement, relative: (at: Vec3) => Vec3, toMap: Record<string, unknown>, scenarios: unknown): { operations: object[]; preload: readonly string[] } {
  const water = waterOf(block);
  const zone = WATER_ZONES[water.type];
  const surface = WATER_SURFACES[water.look];
  const [x, y, z] = block.position;
  const [sx, sy, sz] = block.scale;
  const turn = block.rotation[1];
  const flat: Vec3 = [0, turn, 0];
  const stretch: Vec3 = [(10 * sx) / surface.size[0], surface.height > 0 ? Math.min(1, (10 * sy) / surface.height) : 1, (10 * sz) / surface.size[1]];
  // The model's top middle, stretched and turned, taken off the zone's top middle.
  const off: Vec3 = [surface.top[0] * stretch[0], surface.top[1] * stretch[1], surface.top[2] * stretch[2]];
  const angle = (turn * Math.PI) / 180;
  const turned: Vec3 = [off[0] * Math.cos(angle) + off[2] * Math.sin(angle), off[1], -off[0] * Math.sin(angle) + off[2] * Math.cos(angle)];
  const top: Vec3 = [x - turned[0], y + 5 * sy - turned[1], z - turned[2]];
  return {
    operations: [
      {
        operation: "copyObject",
        fromMap: zone.map,
        fromScenario: 1,
        fromList: "AreaList",
        objectId: zone.id,
        ...toMap,
        scenarios,
        toList: "AreaList",
        idSeed: `${block.id}/water-zone`,
        moveTo: point(relative(block.position)),
        set: { Links: {}, comment: `MOD: ${block.label} (swim zone, ${water.type})`, ...vectorChanges("Rotate", flat), ...vectorChanges("Scale", block.scale) },
      },
      {
        operation: "copyObject",
        fromMap: surface.map,
        fromScenario: 1,
        fromList: "ObjectList",
        objectId: surface.id,
        ...toMap,
        scenarios,
        toList: "ObjectList",
        idSeed: `${block.id}/water-surface`,
        moveTo: point(relative(top)),
        set: { Links: {}, comment: `MOD: ${block.label} (water surface ${surface.unit})`, ...vectorChanges("Rotate", flat), ...vectorChanges("Scale", stretch) },
      },
    ],
    preload: surface.preload,
  };
}

/** The Scale of the game's fog zone whose ball holds the whole box of a World mood block. */
function fogBallAround([x, y, z]: Vec3): Vec3 {
  return [x * FOG_BALL_WIDTH, y * FOG_BALL_HEIGHT, z * FOG_BALL_WIDTH].map((side) => Math.round(side * 1000) / 1000) as unknown as Vec3;
}

/**
 * The pair of the game a RecycleVoxel pair is copied from: the first of Branch (scenario 1), box A unturned, 5 × 2 × 5,
 * its box B at "Links.RecycleTarget.0"; and the lines of Branch's preload list for it (its actor's
 * pack and its material's model, the same in the three scenarios). Checked against the game in tests/game.
 */
export const RECYCLE_VOXEL_MODEL = {
  map: "BranchLevelStage",
  scenario: 1,
  id: "c2bb3aac-368b-479f-a401-b051d771c114",
  preload: ["Pack/Actor/RecycleVoxel.pack", "Model/RecyclingVoxelMaterial00.RecyclingVoxelMaterial00.bfres"],
} as const;
const RECYCLE_TARGET_LINK = "Links.RecycleTarget.0";
/** A barrel with a base that leans less than this (degrees) at the next one is straight under it: upright, as the game's. */
const UPRIGHT_LEAN = 1;

function tunnelJson(tunnel: Tunnel, origin: Vec3): object {
  return {
    position: point([tunnel.position[0] - origin[0], tunnel.position[1] - origin[1], tunnel.position[2] - origin[2]]),
    direction: tidy(tunnel.direction),
    radius: tidy(tunnel.radius),
  };
}

/**
 * The palette (the game's preset name) an element of a copied asset takes its materials from in the map it was
 * captured in, as its own palette key names it there; undefined when it is not known (the patcher then leaves the
 * piece the key of its model).
 */
export type PaletteOfAsset = (asset: CatalogueAsset, element: CapturedElement) => string | undefined;

/** The mod as its patch.bnzon (JSON text, indented), with what it leaves out and what keeps it from being exported. */
/**
 * What a placement is to the Script blocks, and the seed of the operation that makes it (null: nothing a script can
 * use). A Write block is "solid"; a copy with a dialogue "npc"; a game banana "banana"; an enemy, or an object of the
 * game that breaks, by its class (scriptExport.ts `kindOfClass`); a Trigger area "area"; another copy "copy".
 */
export function scriptTargetOf(document: Pick<ModDocument, "placements">, assetOf: AssetOfPlacement, id: string): ScriptTarget | null {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    return null;
  }
  if (isVoxelSolid(placement)) {
    if (voxelSolidOf(placement).effect !== "write") {
      return null;
    }
    // Baked with others: their one piece, whichever of them is named.
    const group = bakedGroupOf(document.placements, id);
    return { seed: `${group?.members[0]?.id ?? id}/solid`, kind: "solid", label: group?.name ?? placement.label };
  }
  if (isTriggerArea(placement)) {
    return { seed: triggerAreaSeed(placement), kind: "area", label: placement.label };
  }
  if (placement.assetKey.startsWith("builtin:") || isModelPlacement(placement)) {
    return null;
  }
  const asset = assetOf(placement);
  if (asset === undefined) {
    return null;
  }
  const kind =
    placement.dialogue?.kind === "banana"
      ? "giver"
      : placement.dialogue !== undefined
        ? "npc"
        : asset.element.list !== "ObjectList"
          ? "copy"
          : isBananaUnit(asset.element.unitName)
            ? "banana"
            : kindOfClass(asset.element.className);
  const camera = asset.element.list === "AreaList" && /Camera/.test(asset.element.unitName);
  // An NPC captured with the game's banana in its link keeps that link's own switch: its banana cannot be counted.
  const holdsAnother = asset.element.links.some((link) => link.name === "BananamondSub") && asset.leftOutLinks?.includes("BananamondSub") !== true;
  const gives = kind === "giver" && !holdsAnother ? { gives: givenBananaSeed(placement) } : {};
  const comesBack = (kind === "enemy" || kind === "placedEnemy") && comesBackOnceBeaten(asset.element.className);
  return { seed: copySeed(placement, asset.element.id), kind, label: placement.label, at: placement.position, ...(camera ? { camera } : {}), ...gives, ...(comesBack ? { comesBack } : {}) };
}

/** The mod's bananas for the scripts that count them (its own, placed or given by an NPC), in the document's order. */
export function bananasOf(document: Pick<ModDocument, "placements">, assetOf: AssetOfPlacement): string[] {
  return document.placements.filter((placement) => countsAsBanana(scriptTargetOf(document, assetOf, placement.id))).map((placement) => placement.id);
}

/** The document with each copy that replaces another "at its place" (the Script environment) where the old one stands. */
export function withReplacedPlaces(document: ModDocument): ModDocument {
  const places = replacedPlaces(document.placements);
  if (places.size === 0) {
    return document;
  }
  return [...places].reduce((next, [to, from]) => withPlaceOf(next, to, from, document.placements), document);
}

/** Where the player can be: every element's place, 200 m more on each side (the zones of an "appear then disappear"). */
function scriptWorld(document: ModDocument): ScriptWorld {
  const margin = 200;
  const points = [...(document.kind === "sublayer" ? [document.arrival.position] : []), ...document.placements.map((placement) => placement.position)];
  const low = [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis] ?? 0)) - margin);
  const high = [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis] ?? 0)) + margin);
  const center = [0, 1, 2].map((axis) => ((low[axis] ?? 0) + (high[axis] ?? 0)) / 2) as unknown as Vec3;
  const size = [0, 1, 2].map((axis) => Math.round((high[axis] ?? 0) - (low[axis] ?? 0))) as unknown as Vec3;
  return { center, size };
}

/** What an NPC's conversation shows, as "addTalkingNpc" says it (null: an ordinary conversation). */
function talkSceneOf(document: ModDocument, placement: ModPlacement, relative: (vector: Vec3) => Vec3): Record<string, unknown> | null {
  const shown = placement.dialogue?.kind === "scene" ? sceneForGame(document, placement.dialogue.scene, talkSeconds(document, placement.id)) : null;
  return shown === null
    ? null
    : {
        waitFrames: Math.round(shown.seconds * FRAMES_PER_SECOND),
        camera: { lookAt: point(relative(shown.lookAt)), angleH: dataNumber(shown.angleH), angleV: dataNumber(shown.angleV), distance: dataNumber(shown.distance) },
      };
}

/** The Script blocks with the camera each shows itself (none when its NPC's conversation shows it). */
function scriptInputs(document: ModDocument): ScriptBlockInput[] {
  return document.placements.filter(isScriptBlock).map((placement) => {
    const script = scriptOf(placement);
    const shows: SceneForGame | null = talkStarting(document, script) === undefined ? sceneForGame(document, shotOfScript(document, placement.id), scriptSeconds(script)) : null;
    return shows === null ? placement : { ...placement, shows };
  });
}

export function modPatch(given: ModDocument, assetOf: AssetOfPlacement, versions: AppVersions, paletteOf: PaletteOfAsset = () => undefined): ModPatch {
  // The regions are only for building (editor/viewer/regionBlock.ts): nothing of them goes into the patch.
  const document = withReplacedPlaces(withoutRegions(given));
  const info = document.info ?? EMPTY_MOD_INFO;
  const optional = (key: string, value: string | null): Record<string, string> => (value === null || value.trim() === "" ? {} : { [key]: value });
  const isSublayer = document.kind === "sublayer";
  const namespace = modIdNamespace(info);
  // A sublayer's places are relative to its arrival tunnel; a game layer's are its map's.
  const origin: Vec3 = isSublayer ? document.arrival.position : [0, 0, 0];
  const toMap = isSublayer ? {} : { toMap: document.stage };
  const map = isSublayer ? {} : { map: document.stage };
  const scenarios = isSublayer ? "all" : [document.scenario];
  const relative = (vector: Vec3): Vec3 => [vector[0] - origin[0], vector[1] - origin[1], vector[2] - origin[2]];

  const counts = { switches: 0, dialogues: 0, tunnels: 0, missing: 0, cameras: scenesWithoutCamera(document).length };
  // The links each copy gets to the mod's switches, by the seed of the operation that makes its element.
  const switchSets = new Map<string, Record<string, object[]>>();
  const usedSwitches = new Set<string>();
  // The Script blocks: their switches, logic objects, timers and links (editor/viewer/scriptExport.ts).
  const scripted = compileScripts(
    scriptInputs(document),
    (id) => scriptTargetOf(document, assetOf, id),
    relative,
    scriptWorld(document),
    bananasOf(document, assetOf),
  );
  for (const [seed, links] of scripted.links) {
    switchSets.set(seed, { ...(switchSets.get(seed) ?? {}), ...links });
  }
  const addSwitchLinks = (seed: string, placement: ModPlacement, slots: readonly SwitchSlot[]): void => {
    const set: Record<string, object[]> = { ...(switchSets.get(seed) ?? {}) };
    for (const slot of slots) {
      const entry = switchInSlot(document, placement, slot.key);
      if (entry !== null) {
        set[`Links.${slot.linkName(entry.saved)}`] = switchLinkValue(entry, slot.direction);
        usedSwitches.add(entry.id);
      }
    }
    if (Object.keys(set).length > 0) {
      switchSets.set(seed, set);
    }
  };
  const andBlocks: ModPlacement[] = [];
  const tunnels: Record<TunnelName, Tunnel | null> = isSublayer ? { arrival: document.arrival, exit: document.exit } : { arrival: null, exit: null };
  // First the rains of the whole mod (every piece gets them all, as Create's Bake), and what each copy is.
  const rains: { rain: RainfallPaint; priority: number }[] = [];
  const cannons: ModPlacement[] = [];
  const barrels: ModPlacement[] = [];
  const worldResets: ModPlacement[] = [];
  const waterBlocks: ModPlacement[] = [];
  const recyclePairs: (ModPlacement & { readonly target: PlacementTransform })[] = [];
  const floorBoxes: Partial<Record<FloorBoxName, object>> = {};
  let introCamera: object | null = null;
  let returnCamera: object | null = null;
  const copies: { placement: ModPlacement; asset: CatalogueAsset }[] = [];
  const modelCopies: { placement: ModPlacement; model: ImportedModel }[] = [];
  const solidBlocks: ModPlacement[] = [];
  const leads = bakedLeads(document.placements);
  for (const placement of document.placements) {
    const tunnel = tunnelOfPlacement(placement);
    if (tunnel !== null) {
      // A game layer's tunnel OUT: declared for the patcher (one only; no tunnel IN).
      if (tunnel === "exit" && tunnels.exit === null) {
        tunnels[tunnel] = placementTunnel(placement);
      } else {
        counts.tunnels++;
      }
      continue;
    }
    if (placement.assetKey === RECYCLE_VOXEL_KEY) {
      if (isRecyclePair(placement)) {
        recyclePairs.push(placement);
      }
      continue;
    }
    if (isMovingCamera(placement)) {
      // A sublayer's: declared in the header, made by the patcher with the floor's intro, its camera made the game's
      // rail camera from the start camera to the end one. A return camera
      // that shows the intro's view is not written: the patcher then gives it the intro's.
      const isReturn = isReturnCamera(placement);
      if (isSublayer && !showsIntroView(placement) && (isReturn ? returnCamera : introCamera) === null) {
        const cameras = introCamerasOf(placement);
        const at = placement.position;
        const world = (offset: Vec3): Vec3 => [at[0] + offset[0], at[1] + offset[1], at[2] + offset[2]];
        const written = {
          position: point(relative(placement.position)),
          rail: {
            keys: (["start", "end"] as const).map((part) => ({ camera: point(relative(world(cameras[part].camera))), target: point(relative(world(cameras[part].target))) })),
            duration: cameras.duration,
          },
        };
        if (isReturn) {
          returnCamera = written;
        } else {
          introCamera = written;
        }
      }
      continue;
    }
    const floorBox = floorBoxOf(placement);
    if (floorBox !== null) {
      // A sublayer's: declared in the header, made by the patcher (one of each).
      if (isSublayer && floorBoxes[floorBox] === undefined) {
        floorBoxes[floorBox] = { position: point(relative(placement.position)), scale: point(placement.scale.map(tidy) as unknown as Vec3) };
      }
      continue;
    }
    if (isWorldResetBlock(placement)) {
      worldResets.push(placement);
      continue;
    }
    if (isWaterBlock(placement)) {
      waterBlocks.push(placement);
      continue;
    }
    if (isCustomRain(placement)) {
      rains.push({ rain: customRainPaint(placement), priority: customRainOf(placement).priority });
      continue;
    }
    if (isVoxelSolid(placement)) {
      solidBlocks.push(placement);
      if (voxelSolidOf(placement).effect === "write") {
        addSwitchLinks(`${leads.get(placement.id) ?? placement.id}/solid`, placement, switchSlotsOf(placement, null, true));
      }
      continue;
    }
    // A Camera is what a conversation or a script shows, a Trigger area what a script waits for: written there.
    if (isScriptBlock(placement) || isCamera(placement) || isTriggerArea(placement) || isDangerZone(placement)) {
      continue;
    }
    if (isSwitchAnd(placement)) {
      andBlocks.push(placement);
      // Its inputs by the game's letters (saved switches on G and H), then its output.
      const seed = `${placement.id}/and`;
      const set: Record<string, object[]> = {};
      for (const { linkName, entry } of andInputLinks(document, placement).links) {
        set[`Links.${linkName}`] = switchLinkValue(entry, "read");
        usedSwitches.add(entry.id);
      }
      if (Object.keys(set).length > 0) {
        switchSets.set(seed, set);
      }
      addSwitchLinks(seed, placement, switchSlotsOf(placement, null).filter((slot) => slot.direction === "write"));
      continue;
    }
    if (isBarrel(placement)) {
      barrels.push(placement);
      continue;
    }
    if (isReturnCannon(placement)) {
      // A sublayer's: the patcher makes it when it places the sublayer (it aims at the floor above).
      if (isSublayer) {
        cannons.push(placement);
      }
      continue;
    }
    if (isModelPlacement(placement)) {
      const model = modelOfPlacement(document, placement);
      if (model === null) {
        counts.missing++;
      } else {
        modelCopies.push({ placement, model });
      }
      continue;
    }
    const asset = assetOf(placement);
    if (asset === undefined) {
      counts.missing++;
      continue;
    }
    copies.push({ placement, asset });
    addSwitchLinks(copySeed(placement, asset.element.id), placement, switchSlotsOf(placement, asset.element));
    // An NPC's line after a switch: a switch of the mod becomes its link; one of the game's means nothing in a mod.
    for (const line of placement.dialogue?.lines ?? []) {
      const linkOf = LINE_LINKS[line.key];
      if (linkOf === undefined || line.switch === null || ((line.key === "TalkBalloon_SwitchOn" || line.key === "TalkMessage_SwitchOn") && scripted.nextLines.has(copySeed(placement, asset.element.id)))) {
        continue;
      }
      const entry = line.switch.kind === "mod" ? (document.switches.find((candidate) => candidate.id === line.switch?.id) ?? null) : null;
      if (entry === null) {
        // A game's switch (kept from the game's NPC) means nothing in a mod: left out quietly. A mod's switch gone: told.
        if (line.switch.kind === "mod") {
          counts.switches++;
        }
        continue;
      }
      const seed = copySeed(placement, asset.element.id);
      switchSets.set(seed, { ...(switchSets.get(seed) ?? {}), [`Links.${linkOf(entry.saved)}`]: switchLinkValue(entry, "read") });
      usedSwitches.add(entry.id);
    }
    for (const element of [asset.element, ...asset.parts]) {
      const rain = rainOf(element, asset.element, placement);
      if (rain !== null) {
        rains.push({ rain, priority: 0 });
      }
    }
  }
  const paintedOn = (placement: ModPlacement): object[] => rainsOn(placement, orderedModRains(rains)).map((rain) => rainJson(rain, origin));

  const operations: object[] = [];
  const preload = new Set<string>();
  // A World mood block that takes the decor away takes it from every voxel piece of the mod.
  const removeActorDecor = worldResets.some((block) => worldResetOf(block).actorDecor);
  // A sublayer's mood: the first World mood block that borrows one (the patcher gives it a profile of its own).
  const mood = isSublayer ? worldResets.map((block) => worldResetOf(block).mood).find((candidate) => candidate !== undefined) : undefined;
  // A sublayer without the glow: on its own mood, or on the level's own (OWN_MOOD) when it borrows none.
  const noGlow = isSublayer && worldResets.some((block) => worldResetOf(block).glow === true);
  // A sublayer's ambient effect: the first World mood block that chooses one.
  const envEffect = isSublayer ? worldResets.map((block) => worldResetOf(block).envEffect).find((candidate) => candidate !== undefined) : undefined;
  const shapes = new Set(copies.flatMap(({ asset }) => copiedElements(asset).flatMap((element) => ISLAND_SHAPES[element.unitName] ?? [])));
  operations.push(...[...shapes].map((shape) => ({ operation: "addVoxelNpcShape", shape })));
  for (const { placement, asset } of copies) {
    const copied: CapturedElement[] = [];
    copiedElements(asset).forEach((element, index) => {
      const isOwn = index <= asset.parts.length;
      if (isOwn && rainOf(element, asset.element, placement) !== null) {
        return;
      }
      const piece = isOwn ? pieceOf(element) : null;
      if (piece !== null) {
        const shown = elementTransform(placement, asset.element, element);
        operations.push({
          operation: "addVoxelPiece",
          ...map,
          scenarios,
          name: pieceName(namespace, placement, index),
          partsType: pieceTypeOf(cellSizeOf(placement)),
          position: point(relative(shown.position)),
          idSeed: copySeed(placement, element.id),
          comment: `MOD: ${placement.label}, derived from ${piece}`,
          derived: {
            piece,
            rotation: point(shown.rotation),
            scale: point(shown.scale),
            cellSize: cellSizeOf(placement),
            ...(placement.materials !== undefined && Object.keys(placement.materials).length > 0 ? { materials: placement.materials } : {}),
            rainfalls: paintedOn(placement),
          },
          ...(placement.priority === undefined ? {} : { set: { Priority: { $i32: placement.priority } } }),
          // Its palette: the one chosen, or the one of the map it was captured in (so that it looks as Create shows it).
          ...palettePart(placement.palette ?? paletteOf(asset, element)),
          ...(removeActorDecor ? { removeActorDecor: true } : {}),
        });
        return;
      }
      // A banana giver only in a sublayer: its banana is one of the sublayer's floor (the Dialogue tab offers it there).
      const dialogue = placement.dialogue?.kind === "banana" && !isSublayer ? undefined : placement.dialogue;
      const talk = element === asset.element && dialogue !== undefined ? talkOf(dialogue) : null;
      // An NPC is copied from its own map, which may be another one: its lines go to the map it is put in.
      if (talk !== null) {
        const scene = talkSceneOf(document, placement, relative);
        // A conversation without a Camera to show is an ordinary one.
        const eventFile = dialogue === undefined ? null : DIALOGUE_EVENT_FILES[dialogue.kind === "scene" && scene === null ? "conversation" : dialogue.kind];
        operations.push({
          operation: "addTalkingNpc",
          ...map,
          scenarios,
          ...(isSublayer || asset.stage !== document.stage ? { fromMap: asset.stage } : {}),
          copyOf: element.id,
          idSeed: copySeed(placement, element.id),
          ...leftOutLinksOf(asset, element),
          moveTo: point(relative(placement.position)),
          ...talk,
          ...(scene === null ? {} : { scene }),
          set: {
            comment: `MOD: ${placement.label} (${dialogue?.kind === "banana" ? "gives a banana" : scene === null ? "talking NPC" : "talks, then shows a scene"})`,
            // Made to talk another way (the Dialogue tab's Type): its event file says how (proven in game). A banana
            // giver's: the patcher's own.
            ...(eventFile !== null && element.fields["EventFileParamPath"] !== eventFile ? { EventFileParamPath: eventFile } : {}),
            ...vectorChanges("Rotate", placement.rotation),
            ...vectorChanges("Scale", placement.scale),
            ...ownSettings(placement),
          },
        });
        if (dialogue?.kind === "banana") {
          // Its banana: a new collectable of the sublayer's floor, held in the NPC's link (the patcher puts it there).
          const at = placement.position;
          operations.push({
            operation: "addBanana",
            scenarios,
            fromMap: GIVEN_BANANA.map,
            copyOf: GIVEN_BANANA.id,
            idSeed: givenBananaSeed(placement),
            moveTo: point(relative([at[0] + GIVEN_BANANA.offset[0], at[1] + GIVEN_BANANA.offset[1], at[2] + GIVEN_BANANA.offset[2]])),
            ...givenBananaNamesOf(placement, dialogue),
            saveData: true,
            givenBy: copySeed(placement, element.id),
            set: vectorChanges("Rotate", [0, 0, 0]),
          });
          for (const line of GIVEN_BANANA.preload) {
            preload.add(line);
          }
        }
        return;
      }
      if (element === asset.element && placement.dialogue !== undefined) {
        counts.dialogues++;
      }
      copied.push(element);
    });
    // A game banana of a sublayer: a new collectable of its floor.
    const banana = isSublayer && asset.element.list === "ObjectList" && isBananaUnit(asset.element.unitName) && copied.includes(asset.element);
    operations.push(...copyOperations(placement, asset, copied, origin, toMap, scenarios, banana, paletteOf));
    for (const line of asset.resources?.preloadPaths ?? []) {
      preload.add(line);
    }
  }
  // The imported models' copies: the patcher makes their voxels from the package's STL files.
  const assets = new Map<string, Uint8Array>();
  for (const { placement, model } of modelCopies) {
    model.elements.forEach((element, index) => {
      const path = modelAssetPath(model, index);
      if (!assets.has(path)) {
        assets.set(path, writeStl(decodeTriangles(element.triangles), `Kongrade Editor: ${model.name} / ${element.name}`));
      }
    });
    operations.push({
      operation: "addVoxelPiece",
      ...map,
      scenarios,
      name: pieceName(namespace, placement, 0),
      partsType: pieceTypeOf(model.cellSize),
      position: point(relative(placement.position)),
      idSeed: `${placement.id}/model`,
      comment: `MOD: ${placement.label}, made from the model ${model.name}`,
      model: {
        elements: model.elements.map((element, index) => ({ file: modelAssetPath(model, index), material: element.material })),
        rotation: point(placement.rotation),
        scale: point(placement.scale),
        cellSize: model.cellSize,
        rainfalls: paintedOn(placement),
      },
      ...(placement.priority === undefined ? {} : { set: { Priority: { $i32: placement.priority } } }),
      ...palettePart(placement.palette ?? model.elements.find((element) => element.palette !== null)?.palette ?? undefined),
      ...(removeActorDecor ? { removeActorDecor: true } : {}),
    });
  }
  // The Write / Erase / Dig blocks: each Write block (or baked group of them) is a piece, cut by the Erase and Dig blocks that overlap it.
  // (The same solids as Create's Bake: terrainPreview.ts `writeBlockPieces`.)
  // A model block's model goes in the package as STL files, as an imported model's copy does (the same paths).
  const modelAssets = (model: ImportedModel): { file: string; material: string }[] =>
    model.elements.map((element, index) => {
      const path = modelAssetPath(model, index);
      if (!assets.has(path)) {
        assets.set(path, writeStl(decodeTriangles(element.triangles), `Kongrade Editor: ${model.name} / ${element.name}`));
      }
      return { file: path, material: element.material };
    });
  for (const { block, label, writes, origin, solids } of writeBlockPieces(solidBlocks, modelsOf(document), orderedModRains(rains))) {
    const cuts = solids.slice(writes);
    operations.push({
      operation: "addVoxelPiece",
      ...map,
      scenarios,
      name: pieceName(namespace, block, 0),
      partsType: pieceTypeOf(cellSizeOf(block)),
      // At its box's lowest corner (terrainPreview.ts `writeBlockPieces`), so that a big piece stays visible.
      position: point(relative(origin)),
      idSeed: `${block.id}/solid`,
      comment: `MOD: ${label}, a Write block${writes === 1 ? "" : ` (${writes} baked together)`}${cuts.length === 0 ? "" : ` cut by ${cuts.length} block(s)`}`,
      solids: {
        solids: solids.map((solid) => ({
          form: solid.form,
          effect: solid.effect,
          center: point(solid.center.map(tidy) as unknown as Vec3),
          size: point(solid.size.map(tidy) as unknown as Vec3),
          rotation: point(solid.rotation),
          material: solid.material,
          ...(solid.model === undefined ? {} : { model: modelAssets(solid.model) }),
          ...(solid.sides === undefined ? {} : { sides: solid.sides }),
          ...(solid.rounding === undefined ? {} : { rounding: tidy(solid.rounding) }),
          ...(solid.relief === undefined ? {} : { relief: { noise: solid.relief.noise, strength: tidy(solid.relief.strength), size: tidy(solid.relief.size), seed: solid.relief.seed, ...(solid.relief.lowerHalf === true ? { lowerHalf: true } : {}) } }),
        })),
        rotation: point([0, 0, 0]),
        scale: point([1, 1, 1]),
        cellSize: cellSizeOf(block),
        rainfalls: paintedOn(block),
      },
      // A Write block a script breaks: the actor and settings of a game piece that breaks.
      ...(scripted.breakable.has(`${block.id}/solid`) ? { objectModel: { ...BREAK_MODEL } } : {}),
      ...(block.priority === undefined && !scripted.breakable.has(`${block.id}/solid`)
        ? {}
        : { set: { ...(block.priority === undefined ? {} : { Priority: { $i32: block.priority } }), ...(scripted.breakable.has(`${block.id}/solid`) ? BREAK_SETTINGS : {}) } }),
      ...palettePart(block.palette),
      ...(removeActorDecor ? { removeActorDecor: true } : {}),
    });
  }
  for (const block of worldResets.filter((reset) => worldResetOf(reset).fog)) {
    operations.push({
      operation: "copyObject",
      fromMap: FOG_ZONE.map,
      fromList: "AreaList",
      objectId: FOG_ZONE.id,
      ...toMap,
      scenarios,
      toList: "AreaList",
      idSeed: `${block.id}/default-environment`,
      moveTo: point(relative(block.position)),
      set: { comment: `MOD: ${block.label} (no height fog inside)`, ...vectorChanges("Rotate", block.rotation), ...vectorChanges("Scale", fogBallAround(block.scale)) },
    });
  }
  // The Trigger areas a script waits for: a zone of the game each, that turns its switch on once DK is inside.
  for (const area of triggerAreasOf(document).filter((placement) => scripted.links.has(triggerAreaSeed(placement)))) {
    const metres = triggerAreaSize(area.scale).map((side) => side / TRIGGER_AREA_MODEL.metres) as unknown as Vec3;
    operations.push({
      operation: "copyObject",
      fromMap: TRIGGER_AREA_MODEL.map,
      fromList: TRIGGER_AREA_MODEL.list,
      objectId: TRIGGER_AREA_MODEL.id,
      ...toMap,
      scenarios,
      toList: TRIGGER_AREA_MODEL.list,
      idSeed: triggerAreaSeed(area),
      remove: [...TRIGGER_AREA_MODEL.remove],
      moveTo: point(relative(area.position)),
      set: { comment: `MOD: ${area.label}`, ...vectorChanges("Rotate", area.rotation), ...vectorChanges("Scale", metres) },
    });
  }
  // The Death zones and the Survive zones: a "DeathArea" of the game each.
  for (const zone of document.placements.filter(isDangerZone)) {
    const units = dangerZoneSize(zone.scale).map((side) => side / DEATH_AREA_MODEL.metres) as unknown as Vec3;
    operations.push({
      operation: "copyObject",
      fromMap: DEATH_AREA_MODEL.map,
      fromList: DEATH_AREA_MODEL.list,
      objectId: DEATH_AREA_MODEL.id,
      ...toMap,
      scenarios,
      toList: DEATH_AREA_MODEL.list,
      idSeed: dangerZoneSeed(zone),
      moveTo: point(relative(zone.position)),
      set: { comment: `MOD: ${zone.label}`, ...(isSurviveZone(zone) ? SURVIVE_CHANGES : {}), ...vectorChanges("Rotate", zone.rotation), ...vectorChanges("Scale", units) },
    });
  }
  // The Water blocks: a swim zone and a water surface of the game each.
  for (const block of waterBlocks) {
    const made = waterOperations(block, relative, toMap, scenarios);
    operations.push(...made.operations);
    for (const line of made.preload) {
      preload.add(line);
    }
  }
  // A RecycleVoxel pair: a copy of a pair of the game (box A, box B in its link), A where Create shows it, B at its
  // offset from A, each with its turn and size.
  for (const pair of recyclePairs) {
    operations.push({
      operation: "copyObject",
      fromMap: RECYCLE_VOXEL_MODEL.map,
      fromScenario: RECYCLE_VOXEL_MODEL.scenario,
      fromList: "ObjectList",
      objectId: RECYCLE_VOXEL_MODEL.id,
      ...toMap,
      scenarios,
      toList: "ObjectList",
      idSeed: `${pair.id}/recycle-voxel`,
      moveTo: point(relative(pair.position)),
      linkedOffsets: { [RECYCLE_TARGET_LINK]: point([pair.target.position[0] - pair.position[0], pair.target.position[1] - pair.position[1], pair.target.position[2] - pair.position[2]]) },
      set: {
        comment: `MOD: ${pair.label} (box A)`,
        ...vectorChanges("Rotate", pair.rotation),
        ...vectorChanges("Scale", pair.scale),
        ...vectorChanges("Rotate", pair.target.rotation, RECYCLE_TARGET_LINK),
        // Box B has box A's size (recycleBox).
        ...vectorChanges("Scale", pair.scale, RECYCLE_TARGET_LINK),
      },
    });
    for (const line of RECYCLE_VOXEL_MODEL.preload) {
      preload.add(line);
    }
  }
  for (const cannon of cannons) {
    operations.push({
      operation: "addReturnCannon",
      scenarios,
      idSeed: `${cannon.id}/return-cannon`,
      position: point(relative(cannon.position)),
      rotationY: tidy(cannon.rotation[1]),
    });
  }
  // The Barrels: each a copy of the Lagoon's cannon, as the return cannon (core/bnzon/cannonRecipe.ts), or of the
  // game's barrel without a base; facing its landing; the landing an offset from the barrel (the placing of a sublayer turns it with the rest), the shot's
  // settings its target's fields. A barrel that shoots into another holds it in the game's link of a chain, so the last
  // barrel of a chain is made first. One with its base leans at it (`flightOf`); straight above it, as the game's only one
  // that does (StormLevelStage 504725e6): upright, not its direct shot. Both seen in game, 2026-12-23. A barrel too low for
  // the base to lean at has DK shot over it.
  const aloneSeed = (id: string): string => `${id}/barrel-alone`;
  for (const barrel of lastOfChainFirst(barrels)) {
    const shot = barrelOf(barrel);
    const flight = flightOf(barrel);
    const offset: Vec3 = [flight.landing[0] - barrel.position[0], flight.landing[1] - barrel.position[1], flight.landing[2] - barrel.position[2]];
    const facing = tidy(facingOf(barrel.position, flight.landing, barrel.rotation[1]));
    const target = shot.to?.kind === "barrel" ? barrels.find((each) => each.id === shot.to?.id) : undefined;
    const next = target !== undefined && barrelOf(target).alone === true && shootsRightAt(barrel, target.position) ? { next: loneBarrelSeed(aloneSeed(target.id)) } : {};
    const isUpright = "next" in next && flight.lean < UPRIGHT_LEAN;
    const { arcHeight, direct } = shot.alone !== true && isUpright ? { arcHeight: flight.arcHeight, direct: false } : gameShotOf(flight);
    const settings = { arcHeight, fast: shot.fast, straight: direct, slow: shot.slow === true, itself: shot.itself === true, ...next };
    for (const line of shot.alone === true ? LONE_BARREL_PRELOAD : CANNON_PRELOAD) {
      preload.add(line);
    }
    if (shot.alone === true) {
      operations.push(loneBarrelCopy(aloneSeed(barrel.id), relative(barrel.position), facing, offset, settings, `MOD: ${barrel.label}`, toMap, scenarios));
      continue;
    }
    operations.push(
      ...cannonCopies(
        `${barrel.id}/barrel`,
        relative(barrel.position),
        facing,
        { landing: { offset, facing }, ...settings, ...(isUpright ? {} : { lean: flight.lean }) },
        { cannon: `MOD: ${barrel.label}`, ground: `MOD: ${barrel.label}'s ground (keeps it open)` },
        toMap,
        scenarios,
      ),
    );
  }
  // The AND blocks: copies of the game's SwitchAnd, its own inputs removed.
  for (const block of andBlocks) {
    operations.push({
      operation: "copyObject",
      fromMap: SWITCH_AND_MODEL.map,
      fromList: SWITCH_AND_MODEL.list,
      objectId: SWITCH_AND_MODEL.id,
      ...toMap,
      scenarios,
      toList: SWITCH_AND_MODEL.list,
      idSeed: `${block.id}/and`,
      remove: [...SWITCH_AND_MODEL.remove],
      moveTo: point(relative(block.position)),
      set: { comment: `MOD: ${block.label}` },
    });
    preload.add(SWITCH_AND_MODEL.preload);
  }
  // The Script blocks' logic objects, timers and their invisible walls.
  for (const object of scripted.objects) {
    operations.push({ ...object, ...toMap, scenarios });
  }
  for (const line of scripted.preload) {
    preload.add(line);
  }
  // Each copy's links to the mod's switches, in the operation that makes it; an enemy a watcher holds never comes back.
  for (const operation of operations as Record<string, unknown>[]) {
    const seed = typeof operation["idSeed"] === "string" ? operation["idSeed"] : "";
    const added: Record<string, unknown> = { ...switchSets.get(seed), ...(scripted.neverBack.has(seed) ? { RecoverType: "Never" } : {}) };
    if (Object.keys(added).length > 0) {
      operation["set"] = { ...((operation["set"] as Record<string, unknown> | undefined) ?? {}), ...added };
    }
  }
  // The switches used, prepared first: the links above name them.
  const switchOperations = document.switches.filter((entry) => usedSwitches.has(entry.id)).map((entry) => ({ ...copySwitchOperation(entry), ...map }));
  operations.unshift(...switchOperations, ...scripted.switches.map((operation) => ({ ...operation, ...map })));
  if (preload.size > 0) {
    operations.push({ operation: "addPreloadEntries", ...map, scenarios, entries: [...preload] });
  }

  const header = {
    format: "bnzon",
    formatVersion: 1,
    ...optional("recompVersion", versions.recompVersion),
    game: "Donkey Kong Bananza",
    ...optional("gameVersion", versions.gameVersion),
    tool: "Kongrade Editor",
    name: withoutUnsafeNameCharacters(info.name),
    author: withoutUnsafeNameCharacters(info.author),
    ...optional("version", info.version === null ? null : withoutUnsafeNameCharacters(info.version)),
    ...optional("description", info.description),
    ...optional("contact", info.contact),
    ...optional("website", info.website),
    ...optional("releaseNotes", info.releaseNotes),
    idNamespace: namespace,
    ...(isSublayer ? { kind: "sublayer" } : { map: document.stage, scenario: document.scenario }),
    ...(tunnels.arrival === null ? {} : { arrival: tunnelJson(tunnels.arrival, origin) }),
    ...(tunnels.exit === null ? {} : { exit: tunnelJson(tunnels.exit, origin) }),
    // The first three or none (a sublayer always has them, with its wall and its death zone).
    ...(floorBoxes.floorArea !== undefined && floorBoxes.mapBorder !== undefined && floorBoxes.landing !== undefined ? floorBoxes : {}),
    ...(introCamera === null ? {} : { introCamera }),
    ...(returnCamera === null ? {} : { returnCamera }),
    // Its settings changed by hand: in the profile's ".bprojgfxbase" file, the picture's in the level's own colour
    // grading (`core/game/moodSettings.ts`).
    ...(mood === undefined && !noGlow ? {} : { environment: { from: mood?.environment ?? OWN_MOOD.environment, profile: mood?.profile ?? OWN_MOOD.profile, ...moodSettingsJson(mood?.settings), ...(noGlow ? { noGlow: true } : {}) } }),
    ...(envEffect === undefined ? {} : { envEffect }),
    layerCount: info.layerCount,
    ...(sublayerNamesOf(info) === undefined ? {} : { sublayerNames: sublayerNamesOf(info)?.map(withoutUnsafeNameCharacters) }),
    // A game layer changes one of the game's maps.
    ...(isRiskyDocument(document) ? { risky: true } : {}),
    operations,
  };
  // Banana givers (of a sublayer) whose three lines are not all written: the patcher needs them.
  const unwritten = isSublayer
    ? document.placements.filter((placement) => placement.dialogue?.kind === "banana" && !bananaLinesWritten(placement.dialogue)).map((placement) => placement.label)
    : [];
  const pending = (Object.entries(counts) as [PendingPart["part"], number][]).filter(([, count]) => count > 0).map(([part, count]) => ({ part, count }));
  // NPCs only: one appear or disappear link each (an NPC that appeared by a switch never disappears).
  const both = appearingThenDisappearing(document.placements)
    .filter((id) => ["npc", "giver"].includes(scriptTargetOf(document, assetOf, id)?.kind ?? ""))
    .map((id) => document.placements.find((placement) => placement.id === id)?.label ?? id);
  const unknownCodes = withUnknownCodes(document);
  const blocker: ModPatchBlocker =
    versions.recompVersion === null || versions.gameVersion === null
      ? { kind: "versions" }
      : !isModInfoValid(info)
        ? { kind: "details" }
        : both.length > 0
          ? { kind: "appearsThenDisappears", labels: both }
          : unwritten.length > 0
            ? { kind: "bananaLines", labels: unwritten }
            : unknownCodes.length > 0
              ? { kind: "unknownCodes", labels: unknownCodes }
              : null;
  // No text of the patch holds a character the patcher refuses, whatever was pasted in a field.
  const clean = (_key: string, value: unknown): unknown => (typeof value === "string" ? withoutUnsafeCharacters(value) : value);
  return { text: `${JSON.stringify(header, clean, 2)}\n`, assets, pending, blocker };
}

function palettePart(palette: string | undefined): { palette?: string } {
  return palette === undefined ? {} : { palette };
}

/**
 * A mood's settings as the patch keeps them, by file: the picture's (brightness, contrast, saturation) in the colour
 * grading, which is then the level's own (`levelGrading`); the others in the ".bprojgfxbase" file.
 */
function moodSettingsJson(settings: MoodValues | undefined): { settings?: Record<string, MoodValues>; levelGrading?: true } {
  const entries = Object.entries(settings ?? {});
  const picture = Object.fromEntries(entries.filter(([hash]) => PICTURE_SETTING_HASHES.includes(hash)));
  const base = Object.fromEntries(entries.filter(([hash]) => !PICTURE_SETTING_HASHES.includes(hash)));
  const byFile: Record<string, MoodValues> = {
    ...(Object.keys(base).length === 0 ? {} : { [MOOD_SETTINGS_KIND]: base }),
    ...(Object.keys(picture).length === 0 ? {} : { [PICTURE_SETTINGS_KIND]: picture }),
  };
  return {
    ...(Object.keys(byFile).length === 0 ? {} : { settings: byFile }),
    ...(Object.keys(picture).length === 0 ? {} : { levelGrading: true }),
  };
}
