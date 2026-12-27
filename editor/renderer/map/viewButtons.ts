/**
 * The buttons of View's menu: the map, its scenario, its sublayer, Load, Bake and Risk it.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { newGameLayer } from "../../viewer/document/newMod.ts";
import { bakeTerrain } from "../create/terrainBake.ts";
import { text } from "../strings.ts";
import { openScene, setEnvironment, setModDocument } from "../window/actions.ts";
import { cameraNow, cameras } from "../window/environmentCameras.ts";
import { bakeButton, chooseMapButton, chooseScenarioButton, chooseSublayerButton, riskItButton, statusText, viewLoadButton } from "../window/pageElements.ts";
import { closeViewPopovers } from "../window/popovers.ts";
import { userSettings } from "../window/userSettings.ts";
import { api } from "../window/viewerApi.ts";
import { windowState } from "../window/windowState.ts";
import { mapState } from "./mapState.ts";
import { hasChoiceToLoad, openGameMapOf, worldOf } from "./viewChoice.ts";

/** Runs once, when the window opens. */
export function setUpViewButtons(): void {
  bakeButton.append(icon("cake", 19));
  bakeButton.addEventListener("click", () => void bakeTerrain());
  viewLoadButton.textContent = text.load;
  viewLoadButton.title = text.loadHelp;
  viewLoadButton.addEventListener("click", loadChoice);
  riskItButton.textContent = text.risky.riskIt;
  riskItButton.title = text.risky.riskItHelp;
  riskItButton.addEventListener("click", riskIt);
  chooseMapButton.title = text.mapHelp;
  chooseScenarioButton.title = text.scenarioHelpButton;
  chooseSublayerButton.title = text.sublayerHelp;
}

/** Shows the choice on the buttons, and which of them can be used. */
export function fillViewButtons(): void {
  const { viewChoice: choice, choiceSublayers } = mapState;
  const hasSublayers = choiceSublayers.length > 1;
  fillViewButton(chooseMapButton, "earth", text.mapButton, choice === null ? "" : (worldOf(choice.stage)?.key ?? choice.key));
  fillViewButton(chooseScenarioButton, "clapper", text.scenarioButton, choice === null ? "" : String(choice.scenario));
  fillViewButton(chooseSublayerButton, "sublayers", text.sublayerButton, choice === null || !hasSublayers ? "" : String(choice.sublayer ?? text.allSublayers));
  chooseScenarioButton.disabled = choice === null;
  chooseSublayerButton.disabled = !hasSublayers;
  const canLoad = hasChoiceToLoad();
  viewLoadButton.disabled = !canLoad;
  viewLoadButton.classList.toggle("primary", canLoad);
  for (const button of [chooseMapButton, chooseScenarioButton, chooseSublayerButton]) {
    button.classList.toggle("not-loaded", canLoad);
  }
  riskItButton.hidden = !canRiskIt();
}

/** A button with its picture, its name, what is chosen, and a small arrow. */
function fillViewButton(button: HTMLButtonElement, picture: IconName, name: string, value: string): void {
  const chevron = icon("chevronDown", 14);
  chevron.classList.add("chevron");
  const valueText = makeElement("span", value, "view-button-value");
  valueText.hidden = value === "";
  button.replaceChildren(icon(picture, 18), makeElement("span", name, "view-button-name"), valueText, chevron);
}

/** Loads the choice. The open mod closes, unless the choice is in the map of this mod. */
function loadChoice(): void {
  const choice = mapState.viewChoice;
  if (choice === null || !hasChoiceToLoad()) {
    return;
  }
  closeViewPopovers();
  mapState.chosenSublayer = choice.sublayer;
  if (mapState.openMod?.map !== choice.stage) {
    openGameMapOf(choice);
  }
  void openScene(choice.stage, choice.scenario);
}

/** "Risk it" needs the risky mode, and a map that is completely loaded. */
function canRiskIt(): boolean {
  return userSettings.riskyMode && mapState.current !== null && windowState.sceneComplete;
}

/** Opens in Create the sublayer that View shows, as a new mod that changes it. The camera stays where it is. */
function riskIt(): void {
  const { current, chosenSublayer } = mapState;
  if (current === null || !canRiskIt()) {
    return;
  }
  closeViewPopovers();
  cameras.create = cameraNow();
  void api.forgetSession();
  setModDocument(newGameLayer(current.stage, current.scenario, chosenSublayer), "load");
  setEnvironment("create");
  statusText.textContent = text.risky.riskItDone(current.stage);
}
