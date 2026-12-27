/**
 * The properties of a Custom rain.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import {
  CUSTOM_RAIN_LIMITS,
  CUSTOM_RAIN_STEPS,
  type CustomRain,
  customRainOf,
  isCustomRain,
  rainTargets,
  withCustomRain,
  withCustomRainModel,
} from "../../viewer/blocks/customRain.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { materialOfSlot } from "../../viewer/materials/paletteSlots.ts";
import { changeMod } from "../create/changeMod.ts";
import { pieceSlotsOf } from "../create/modElements.ts";
import { customRainPalette, paletteCountWith, showWithPalettes } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { choiceButtons, controlLine, controlLines, factList, menu, mutedText, numberField, placeFacts, sliderLine } from "./controls.ts";
import { chooseMaterial, materialButton, materialCell } from "./materialButton.ts";

export function showCustomRainDetails(placement: ModPlacement): void {
  const words = text.customRain;
  const rain = customRainOf(placement);
  createDetails.append(
    mutedText(words.help),
    factList(placeFacts(placement)),
    makeElement("h3", words.area),
    controlLines(shapeLine(placement, rain)),
    makeElement("h3", words.drops),
    dropLines(placement, rain),
    makeElement("h3", words.behaviour),
    behaviourLines(placement, rain),
    makeElement("h3", words.material),
    materialLines(placement, rain),
    makeElement("h3", words.order),
    controlLines(controlLine(words.priority, words.priorityHelp, wholeNumber(placement, rain, "priority"))),
  );
}

function changeRain(placement: ModPlacement, change: Partial<CustomRain>): void {
  changeMod((mod) => withCustomRain(mod, placement.id, { ...customRainOf(placement), ...change }));
}

/** The area where the drops fall. It covers the same space when its shape changes. */
function shapeLine(placement: ModPlacement, rain: CustomRain): HTMLElement {
  const words = text.customRain;
  const shapes = [
    { value: "AreaCubeCenter", name: words.box },
    { value: "AreaCylinderBase", name: words.cylinder },
  ] as const;
  const chooseShape = (model: CustomRain["model"]): void => changeMod((mod) => withCustomRainModel(mod, placement.id, model));
  return controlLine(words.shape, "", choiceButtons(shapes, rain.model, chooseShape));
}

function rainSlider(placement: ModPlacement, rain: CustomRain, key: keyof typeof CUSTOM_RAIN_STEPS, help: string, unit: string): HTMLElement {
  const [low, high] = CUSTOM_RAIN_LIMITS[key];
  const range = { low, high, step: CUSTOM_RAIN_STEPS[key], unit };
  return sliderLine(text.customRain[key], help, rain[key], range, (value) => changeRain(placement, { [key]: value }));
}

function wholeNumber(placement: ModPlacement, rain: CustomRain, key: "seed" | "priority"): HTMLElement {
  const [low, high] = CUSTOM_RAIN_LIMITS[key];
  return numberField(rain[key], { low, high, step: 1 }, (value) => changeRain(placement, { [key]: value }));
}

function dropLines(placement: ModPlacement, rain: CustomRain): HTMLElement {
  const words = text.customRain;
  return controlLines(
    rainSlider(placement, rain, "interval", words.intervalHelp, "m"),
    rainSlider(placement, rain, "intervalJitter", words.intervalJitterHelp, "m"),
    rainSlider(placement, rain, "width", words.widthHelp, "m"),
    rainSlider(placement, rain, "widthJitter", words.widthHelp, "m"),
    rainSlider(placement, rain, "height", words.heightHelp, "m"),
    rainSlider(placement, rain, "heightJitter", words.heightHelp, "m"),
    rainSlider(placement, rain, "slopeLimit", words.slopeLimitHelp, "°"),
    controlLine(words.seed, words.seedHelp, wholeNumber(placement, rain, "seed")),
  );
}

function behaviourLines(placement: ModPlacement, rain: CustomRain): HTMLElement {
  const words = text.customRain;
  const behaviours = [
    { value: "paint", name: words.paint, help: words.paintHelp },
    { value: "onTop", name: words.onTop, help: words.onTopHelp },
    { value: "dig", name: words.dig, help: words.digHelp },
  ] as const;
  return controlLines(
    controlLine(words.behaviourName, "", choiceButtons(behaviours, rain.behaviour, (behaviour) => changeRain(placement, { behaviour }))),
    ...(rain.behaviour === "dig" ? [rainSlider(placement, rain, "digDepth", words.digHelp, "m")] : []),
  );
}

/** The material that the rain leaves, and the one that it falls on. */
function materialLines(placement: ModPlacement, rain: CustomRain): HTMLElement {
  const words = text.customRain;
  const leaves = materialButton({ slot: rain.material, palette: customRainPalette(rain) }, () => void chooseRainMaterial(placement.id));
  return controlLines(
    controlLine(words.leaves, words.leavesHelp, materialCell(leaves)),
    leaves.facts,
    controlLine(words.fallsOn, words.fallsOnHelp, targetMenu(placement, rain)),
  );
}

function targetMenu(placement: ModPlacement, rain: CustomRain): HTMLElement {
  const offered = modState.modDocument === null ? [] : rainTargets(modState.modDocument, pieceSlotsOf);
  // The one chosen stays in the list, even when no piece has it any more.
  const slots = rain.target === null || offered.includes(rain.target) ? offered : [...offered, rain.target];
  const choices = [["", text.customRain.anyMaterial] as const, ...slots.map((slot) => [slot, slot] as const)];
  const targets = menu(choices, rain.target ?? "", (slot) => changeRain(placement, { target: slot === "" ? null : slot }));
  const palette = customRainPalette(rain);
  showWithPalettes((palettes) => {
    for (const option of targets.options) {
      const name = palettes === null || palette === null || option.value === "" ? null : materialOfSlot(palettes, palette, option.value);
      if (name !== null) {
        option.textContent = `${name} (${option.value})`;
      }
    }
  });
  return targets;
}

function chooseRainMaterial(id: string): Promise<void> {
  return chooseMaterial((mod, scenePalettes) => {
    const placement = mod.placements.find((candidate) => candidate.id === id && isCustomRain(candidate));
    if (placement === undefined) {
      return null;
    }
    const rain = customRainOf(placement);
    const palette = customRainPalette(rain);
    return {
      slot: rain.material,
      chosenSlot: rain.material,
      palette,
      // A rain adds no palette to the scene: each piece reads the material in its own palette.
      paletteCountWith: () => paletteCountWith(mod, scenePalettes, id, palette ?? scenePalettes[0] ?? ""),
      withChoice: (choice) => withCustomRain(mod, id, { ...rain, material: choice.slot, palette: choice.palette }),
    };
  });
}
