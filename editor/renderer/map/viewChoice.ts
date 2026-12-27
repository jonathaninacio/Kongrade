/**
 * What the user chose to load in View: a map, a scenario of this map, and a sublayer.
 */

import type { GameWorld, MapKind } from "../../../core/game/gameWorldTypes.ts";
import type { SessionCamera } from "../../viewer/document/editorSession.ts";
import { gameLayerScenarios } from "../../viewer/document/gameLayer.ts";
import type { GameLayerDocument } from "../../viewer/document/modDocument.ts";
import type { Sublayer } from "../../viewer/gameMap/sublayers.ts";
import { translateStepLabel } from "../../viewer/lists/stepLabels.ts";
import { showMapInCreate } from "../create/creatorView.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { updateCameraButtons } from "../scene/cameraButtons.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { text } from "../strings.ts";
import { openScene, putCamera, showViewButtons } from "../window/actions.ts";
import { userSettings } from "../window/userSettings.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";
import { hideOutsideSublayer, shownSublayer, sublayerPlanes } from "./loadedSublayer.ts";
import { mapState, type ViewChoice } from "./mapState.ts";
import { updateSaveButton } from "./modEdits.ts";

export function worldOf(stage: string): GameWorld | undefined {
  return mapState.worlds.find((world) => world.stage === stage);
}

/** The kind of map that the list opens on. */
export function chosenKind(): MapKind {
  const choice = mapState.viewChoice;
  return (choice === null ? undefined : worldOf(choice.stage)?.kind) ?? "layers";
}

/** The scenarios of a map of the game. The list of the maps may not be read yet: the open map then tells its own. */
export function scenarioNumbersOf(stage: string): readonly number[] {
  const world = worldOf(stage);
  if (world !== undefined) {
    return world.scenarios.map(({ number }) => number);
  }
  const count = mapState.current?.stage === stage ? mapState.current.scenarioCount : 1;
  return Array.from({ length: count }, (_, index) => index + 1);
}

/** The scenarios to show in "Present in": the ones of the map, and the ones that the mod is already in. */
export function scenariosToOffer(mod: GameLayerDocument): number[] {
  return [...new Set([...scenarioNumbersOf(mod.stage), ...gameLayerScenarios(mod)])].sort((first, second) => first - second);
}

/** When a scenario comes in the game. Only the layers have a story, so there is nothing to say for the other maps. */
export function scenarioWhen(world: GameWorld | undefined, number: number): string {
  const scenario = world?.scenarios.find((entry) => entry.number === number);
  if (world === undefined || scenario === undefined || world.kind !== "layers") {
    return "";
  }
  if (number === 1) {
    return text.scenarioFirst;
  }
  const { step, openedBy } = scenario;
  return step === null || openedBy === null ? text.scenarioUnknown : text.scenarioOpenedAt(step, world.steps, translateStepLabel(openedBy));
}

/** The sublayer to load when the user did not choose one. Null: all of them. */
export function defaultSublayer(sublayers: readonly Sublayer[]): number | null {
  return userSettings.showAllSublayers || sublayers.length < 2 ? null : (sublayers[0]?.index ?? null);
}

/** Whether the choice is not what View shows now. */
export function hasChoiceToLoad(): boolean {
  const { viewChoice, current, chosenSublayer } = mapState;
  return viewChoice !== null && (viewChoice.stage !== current?.stage || viewChoice.scenario !== current.scenario || viewChoice.sublayer !== chosenSublayer);
}

/** Changes the choice. The sublayers of another map, or of another scenario, are read in the game. */
export async function choose(next: ViewChoice): Promise<void> {
  const before = mapState.viewChoice;
  mapState.viewChoice = next;
  showViewButtons();
  if (before?.stage === next.stage && before.scenario === next.scenario) {
    return;
  }
  // Without the game's files, there is no sublayer to choose.
  const sublayers = await api.sublayers(next.stage, next.scenario).catch(() => []);
  if (mapState.viewChoice === next) {
    mapState.choiceSublayers = sublayers;
    const isKept = sublayers.some(({ index }) => index === next.sublayer);
    mapState.viewChoice = { ...next, sublayer: isKept ? next.sublayer : defaultSublayer(sublayers) };
    showViewButtons();
  }
}

/** After a map is loaded, the buttons say what it is. */
export function chooseLoaded(): void {
  const { current, openGameMap, chosenSublayer, sublayers } = mapState;
  if (current !== null) {
    const { stage, scenario } = current;
    mapState.viewChoice = { stage, key: worldOf(stage)?.key ?? openGameMap?.key ?? stage, scenario, sublayer: chosenSublayer };
    mapState.choiceSublayers = sublayers;
    showViewButtons();
  }
}

/** The map of the game becomes the one of View. If a mod is open there, it closes. */
export function openGameMapOf({ stage, key, scenario }: { readonly stage: string; readonly key: string; readonly scenario: number }): void {
  mapState.openMod = null;
  mapState.modEdits = null;
  mapState.openGameMap = { key, stage, scenario };
  updateSaveButton();
  showMod();
}

/** Loads the map that a session had in View. `place` is where its camera was. */
export async function loadViewMap(map: ViewChoice, place: SessionCamera | null): Promise<void> {
  mapState.chosenSublayer = map.sublayer;
  mapState.viewChoice = map;
  openGameMapOf(map);
  await openScene(map.stage, map.scenario, place !== null);
  if (place !== null && windowState.environment === "view") {
    putCamera(place);
  }
}

export function showMod(): void {
  updateCameraButtons();
  showViewButtons();
}

/** Cuts the whole view at the heights of the chosen sublayer. */
export function applySublayer(): void {
  if (shownSublayer() === undefined) {
    mapState.chosenSublayer = defaultSublayer(mapState.sublayers);
  }
  const chosen = shownSublayer();
  hideOutsideSublayer();
  if (chosen !== undefined) {
    const [above, below] = sublayerPlanes;
    above.constant = -chosen.bottom;
    below.constant = chosen.top;
  }
  mapState.viewClipping = chosen === undefined ? [] : [...sublayerPlanes];
  showMapInCreate();
  updateLabels();
  requestRender();
}
