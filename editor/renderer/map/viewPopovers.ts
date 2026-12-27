/**
 * The lists that the buttons of View's menu open: the maps, the scenarios and the sublayers.
 */

import { MAP_KINDS, type MapKind } from "../../../core/game/gameWorldTypes.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";
import { showViewButtons } from "../window/actions.ts";
import { useStatus } from "../window/installAlert.ts";
import {
  chooseMapButton,
  chooseScenarioButton,
  chooseSublayerButton,
  mapPopover,
  scenarioPopover,
  statusText,
  sublayerPopover,
} from "../window/pageElements.ts";
import { closeViewPopovers, viewPopovers } from "../window/popovers.ts";
import { errorText } from "../window/statusLine.ts";
import { userSettings } from "../window/userSettings.ts";
import { api } from "../window/viewerApi.ts";
import { mapState, type ViewChoice } from "./mapState.ts";
import { choose, chosenKind, scenarioNumbersOf, scenarioWhen, worldOf } from "./viewChoice.ts";

/** Runs once, when the window opens. */
export function setUpViewPopovers(): void {
  document.addEventListener("pointerdown", closeWhenOutside);
  opens(chooseMapButton, mapPopover, () => void openMapList());
  opens(chooseScenarioButton, scenarioPopover, () => openWithChoice(scenarioPopover, scenarioButtons));
  opens(chooseSublayerButton, sublayerPopover, () => openWithChoice(sublayerPopover, sublayerButtons));
}

/** A click on the button opens the list, and closes the others. A second click closes it. */
function opens(button: HTMLButtonElement, popover: HTMLElement, open: () => void): void {
  button.addEventListener("click", () => {
    const wasOpen = !popover.hidden;
    closeViewPopovers();
    if (!wasOpen) {
      open();
    }
  });
}

function closeWhenOutside(event: PointerEvent): void {
  const { target } = event;
  for (const popover of viewPopovers) {
    // The button of a list is beside it, in the same parent.
    if (target instanceof Node && popover.parentElement?.contains(target) === false) {
      popover.hidden = true;
    }
  }
}

/** The list of the maps is read in the game the first time. It opens on the kind of the chosen map. */
async function openMapList(): Promise<void> {
  if (!useStatus(await api.status())) {
    return;
  }
  mapPopover.replaceChildren(makeElement("p", text.loadingWorlds, "muted"));
  mapPopover.hidden = false;
  try {
    mapState.worlds = await api.worlds();
    fillMapList(chosenKind());
    showViewButtons();
  } catch (error: unknown) {
    mapPopover.hidden = true;
    statusText.textContent = errorText(error);
  }
}

function fillMapList(kind: MapKind): void {
  const maps = mapState.worlds
    .filter((world) => world.kind === kind)
    .map((world) => {
      const isChosen = world.stage === mapState.viewChoice?.stage;
      return choiceButton(mapPopover, world.key, text.mapOfLayers(world.stage, world.layers), isChosen, () => {
        if (!isChosen) {
          void choose({ stage: world.stage, key: world.key, scenario: 1, sublayer: null });
        }
      });
    });
  mapPopover.replaceChildren(kindChoice(kind), ...maps);
}

function kindChoice(kind: MapKind): HTMLElement {
  const label = makeElement("label", text.mapKind, "map-kind");
  const kinds = makeElement("select", undefined, "script-select");
  kinds.append(
    ...MAP_KINDS.map((offered) => {
      const option = makeElement("option", text.mapKinds[offered]);
      option.value = offered;
      return option;
    }),
  );
  kinds.value = kind;
  kinds.addEventListener("change", () => {
    fillMapList(MAP_KINDS.find((offered) => offered === kinds.value) ?? kind);
    mapPopover.scrollTop = 0;
    mapPopover.querySelector("select")?.focus();
  });
  label.append(kinds);
  return label;
}

function openWithChoice(popover: HTMLElement, buttonsOf: (choice: ViewChoice) => readonly HTMLElement[]): void {
  if (mapState.viewChoice !== null) {
    popover.replaceChildren(...buttonsOf(mapState.viewChoice));
    popover.hidden = false;
  }
}

function scenarioButtons(choice: ViewChoice): readonly HTMLElement[] {
  const world = worldOf(choice.stage);
  return scenarioNumbersOf(choice.stage).map((scenario) =>
    choiceButton(scenarioPopover, text.scenarioNumber(scenario), scenarioWhen(world, scenario), scenario === choice.scenario, () => {
      if (scenario !== choice.scenario) {
        void choose({ ...choice, scenario });
      }
    }),
  );
}

function sublayerButtons(choice: ViewChoice): readonly HTMLElement[] {
  const button = (name: string, detail: string, sublayer: number | null): HTMLElement =>
    choiceButton(sublayerPopover, name, detail, sublayer === choice.sublayer, () => void choose({ ...choice, sublayer }));
  const each = mapState.choiceSublayers.map(({ index, bottom, top }) => button(text.sublayerNumber(index), text.sublayerHeights(bottom, top), index));
  return userSettings.showAllSublayers ? [button(text.allSublayersChoice, "", null), ...each] : each;
}

/** One line of a list: a name, and a lighter text under it. A click closes the list. */
function choiceButton(popover: HTMLElement, name: string, detail: string, isChosen: boolean, pick: () => void): HTMLButtonElement {
  const button = makeElement("button", "", isChosen ? "menu-item choice pressed" : "menu-item choice");
  button.setAttribute("role", "menuitem");
  button.append(makeElement("span", name, "choice-name"));
  if (detail !== "") {
    button.append(makeElement("span", detail, "choice-detail"));
  }
  button.addEventListener("click", () => {
    popover.hidden = true;
    pick();
  });
  return button;
}
