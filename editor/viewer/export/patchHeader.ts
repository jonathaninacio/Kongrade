/**
 * What a patch says before its operations: what the mod is, its tunnels, and the settings of its floor.
 */

import { sublayerNamesOf } from "../../../core/bnzon/sublayerShared.ts";
import type { WrittenFloorBox, WrittenMood, WrittenMovingCamera, WrittenPatch, WrittenSublayer, WrittenTunnel } from "../../../core/bnzon/writtenPatch.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import { withoutUnsafeNameCharacters } from "../../../core/formats/unsafeCharacters.ts";
import {
  MOOD_SETTINGS_KIND,
  type MoodSettingsByFile,
  type MoodValues,
  OWN_MOOD,
  PICTURE_SETTING_HASHES,
  PICTURE_SETTINGS_KIND,
} from "../../../core/game/moodSettings.ts";
import { type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import type { FloorBoxName } from "../blocks/blockKeys.ts";
import { introCamerasOf, type IntroKey, isReturnCamera, showsIntroView } from "../blocks/cameras/movingCameras.ts";
import { floorBoxOf } from "../blocks/sublayer/floorBoxes.ts";
import { placementTunnel, tunnelOfPlacement } from "../blocks/sublayer/tunnels.ts";
import { gameLayerScenarios, isRiskyDocument } from "../document/gameLayer.ts";
import type { ModDocument, ModPlacement, Tunnel } from "../document/modDocument.ts";
import { EMPTY_MOD_INFO, type ModInfo } from "../document/modInfo.ts";
import { type WorldResetMood, worldResetOf } from "../mood/worldMood.ts";
import type { AppVersions } from "./exportTypes.ts";
import type { PatchDraft } from "./patchDraft.ts";
import { roundedPoint } from "./writtenPlaces.ts";

export type PatchHeader = Omit<WrittenPatch, "operations">;

export function patchHeader(draft: PatchDraft, versions: AppVersions): PatchHeader {
  const { document } = draft;
  const info = document.info ?? EMPTY_MOD_INFO;
  const { arrival, exit } = tunnelsOf(document);
  return {
    format: "bnzon",
    formatVersion: 1,
    recompVersion: given(versions.recompVersion),
    game: "Donkey Kong Bananza",
    gameVersion: given(versions.gameVersion),
    tool: "Kongrade Editor",
    ...detailsOf(info),
    idNamespace: draft.namespace,
    ...(document.kind === "sublayer" ? { kind: "sublayer" } : { map: document.stage, scenario: gameLayerScenarios(document) }),
    arrival: arrival === undefined ? undefined : tunnelAt(draft, arrival),
    exit: exit === undefined ? undefined : tunnelAt(draft, exit),
    ...(draft.isSublayer ? floorOf(draft) : {}),
    layerCount: info.layerCount,
    sublayerNames: sublayerNamesOf(info)?.map(withoutUnsafeNameCharacters),
    risky: isRiskyDocument(document) ? true : undefined,
  };
}

/** A text, or nothing when it is empty. */
function given(text: string | null): string | undefined {
  return text === null || text.trim() === "" ? undefined : text;
}

function detailsOf(info: ModInfo): Pick<WrittenPatch, "name" | "author" | "version" | "description" | "contact" | "website" | "releaseNotes"> {
  return {
    name: withoutUnsafeNameCharacters(info.name),
    author: withoutUnsafeNameCharacters(info.author),
    version: given(info.version === null ? null : withoutUnsafeNameCharacters(info.version)),
    description: given(info.description),
    contact: given(info.contact),
    website: given(info.website),
    releaseNotes: given(info.releaseNotes),
  };
}

/** The tunnels of a mod. A sublayer has both. A game layer has at most one, the tunnel OUT that its author placed. */
function tunnelsOf(document: ModDocument): { readonly arrival?: Tunnel; readonly exit?: Tunnel } {
  if (document.kind === "sublayer") {
    return { arrival: document.arrival, exit: document.exit };
  }
  const exit = document.placements.find(isTunnelOut);
  return exit === undefined ? {} : { exit: placementTunnel(exit) };
}

const isTunnelOut = (placement: ModPlacement): boolean => tunnelOfPlacement(placement) === "exit";

/** How many placed tunnels the patch leaves out. */
export function leftOutTunnels({ isSublayer, placements }: PatchDraft): number {
  const written = !isSublayer && placements.tunnel.some(isTunnelOut) ? 1 : 0;
  return placements.tunnel.length - written;
}

function tunnelAt(draft: PatchDraft, { position, direction, radius }: Tunnel): WrittenTunnel {
  return { position: draft.point(position), direction: dataNumber(direction), radius: dataNumber(radius) };
}

/** What a sublayer says of its floor. */
function floorOf(draft: PatchDraft): WrittenSublayer {
  const { movingCamera, worldMood } = draft.placements;
  // A return camera that shows the view of the intro is not written: the patcher gives it that view by itself.
  const written = movingCamera.filter((camera) => !showsIntroView(camera));
  const intro = written.find((camera) => !isReturnCamera(camera));
  const back = written.find(isReturnCamera);
  return {
    ...floorBoxes(draft),
    introCamera: intro === undefined ? undefined : cameraPath(draft, intro),
    returnCamera: back === undefined ? undefined : cameraPath(draft, back),
    environment: moodOf(draft),
    envEffect: worldMood.map((block) => worldResetOf(block).envEffect).find((effect) => effect !== undefined),
  };
}

/** The boxes that make a sublayer a floor of its level. The first three only work together. */
function floorBoxes(draft: PatchDraft): Partial<Record<FloorBoxName, WrittenFloorBox>> {
  const boxes: Partial<Record<FloorBoxName, WrittenFloorBox>> = {};
  for (const placement of draft.placements.floorBox) {
    const name = floorBoxOf(placement);
    if (name !== null) {
      boxes[name] ??= { position: draft.point(placement.position), scale: roundedPoint(placement.scale) };
    }
  }
  const isComplete = boxes.floorArea !== undefined && boxes.mapBorder !== undefined && boxes.landing !== undefined;
  return isComplete ? boxes : {};
}

function cameraPath(draft: PatchDraft, placement: ModPlacement): WrittenMovingCamera {
  const { start, end, duration } = introCamerasOf(placement);
  const keyOf = ({ camera, target }: IntroKey) => ({ camera: draft.point(from(placement, camera)), target: draft.point(from(placement, target)) });
  return { position: draft.point(placement.position), rail: { keys: [keyOf(start), keyOf(end)], duration } };
}

/** The place at an offset from an element. */
function from({ position }: ModPlacement, offset: Vector3): Vector3 {
  return vectorFrom((axis) => position[axis] + offset[axis]);
}

/** The mood that the World mood blocks give to a sublayer. Undefined when they leave it as it is in its level. */
function moodOf({ placements }: PatchDraft): WrittenMood | undefined {
  const resets = placements.worldMood.map(worldResetOf);
  const borrowed = resets.map(({ mood }) => mood).find((mood) => mood !== undefined);
  const noGlow = resets.some(({ glow }) => glow === true);
  if (borrowed === undefined && !noGlow) {
    return undefined;
  }
  // Taking the glow away changes a mood. Without a borrowed one, it is the mood of the level itself.
  const { environment, profile, settings }: WorldResetMood = borrowed ?? OWN_MOOD;
  return { from: environment, profile, ...changedMood(settings), noGlow: noGlow ? true : undefined };
}

/** The settings of a mood that the author changed, by file of the game. */
function changedMood(settings: MoodValues = {}): Pick<WrittenMood, "settings" | "levelGrading"> {
  const entries = Object.entries(settings);
  const light = entries.filter(([hash]) => !PICTURE_SETTING_HASHES.includes(hash));
  const picture = entries.filter(([hash]) => PICTURE_SETTING_HASHES.includes(hash));
  const byFile: MoodSettingsByFile = {
    ...(light.length === 0 ? {} : { [MOOD_SETTINGS_KIND]: Object.fromEntries(light) }),
    ...(picture.length === 0 ? {} : { [PICTURE_SETTINGS_KIND]: Object.fromEntries(picture) }),
  };
  return {
    settings: entries.length === 0 ? undefined : byFile,
    // The settings of the picture only mean something in the colours of the level itself.
    levelGrading: picture.length === 0 ? undefined : true,
  };
}
