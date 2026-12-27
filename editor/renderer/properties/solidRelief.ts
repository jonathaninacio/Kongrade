/**
 * The relief of a Write, Erase or Dig block: the bumps on its surface. They show once the block is baked.
 */

import { SOLID_RELIEF_LIMITS, type SolidRelief } from "../../../core/voxel/solids/solidTypes.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { hasRelief, reliefOf, visibleRelief, withRelief, withReliefOn } from "../../viewer/blocks/solidRelief.ts";
import { RELIEF_SIZES, RELIEF_STRENGTHS, type VoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { setFoldShut } from "../propertyFolds.ts";
import { text } from "../strings.ts";
import { changeSolid } from "./changeSolid.ts";
import { choiceButtons, controlLine, controlLines, numberField, stopsLine } from "./controls.ts";

export function reliefSection(placement: ModPlacement, solid: VoxelSolid): HTMLElement[] {
  const words = text.solid;
  const isOn = hasRelief(solid);
  const title = makeElement("h3", words.relief);
  title.prepend(reliefSwitch(placement, solid, isOn));
  const help = makeElement("p", words.reliefHelp, isOn ? "muted" : "muted off");
  const lines = reliefLines(placement, solid);
  if (!isOn) {
    title.dataset["foldShut"] = "true";
    disable(lines);
  }
  return [title, help, lines];
}

function disable(lines: HTMLElement): void {
  lines.classList.add("off");
  for (const control of lines.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")) {
    control.disabled = true;
  }
}

/** Turns the relief on or off. A relief that is off keeps its settings, but it is neither baked nor exported. */
function reliefSwitch(placement: ModPlacement, solid: VoxelSolid, isOn: boolean): HTMLInputElement {
  const words = text.solid;
  const box = makeElement("input", "", "fold-check");
  box.type = "checkbox";
  box.checked = isOn;
  box.title = words.reliefOnHelp;
  box.setAttribute("aria-label", words.reliefOn);
  box.addEventListener("change", () => {
    setFoldShut(words.relief, !box.checked);
    changeSolid(placement, withReliefOn(solid, box.checked));
  });
  return box;
}

/** A setting that is chosen on a smooth block also gives it bumps. Without them, nothing would show. */
function reliefLines(placement: ModPlacement, solid: VoxelSolid): HTMLElement {
  const words = text.solid;
  const relief = reliefOf(solid);
  const change = (next: SolidRelief): void => changeSolid(placement, withRelief(solid, next));
  const noises = [
    { value: "value", name: words.noiseValue, help: words.noiseValueHelp },
    { value: "perlin", name: words.noisePerlin, help: words.noisePerlinHelp },
    { value: "worley", name: words.noiseWorley, help: words.noiseWorleyHelp },
  ] as const;
  const [low, high] = SOLID_RELIEF_LIMITS.seed;
  const seed = numberField(relief.seed, { low, high, step: 1 }, (read) => change({ ...relief, seed: read }));
  return controlLines(
    controlLine(words.reliefNoise, "", choiceButtons(noises, relief.noise, (noise) => change(visibleRelief({ ...relief, noise })))),
    stopsLine(words.reliefStrength, words.reliefStrengthHelp, relief.strength, RELIEF_STRENGTHS, (strength) => change({ ...relief, strength })),
    stopsLine(words.reliefSize, words.reliefSizeHelp, relief.size, RELIEF_SIZES, (size) => change({ ...relief, size })),
    controlLine(words.reliefSeed, words.reliefSeedHelp, seed),
    controlLine(words.reliefLowerHalf, words.reliefLowerHalfHelp, lowerHalfBox(relief, change)),
  );
}

/** Keeps the top of the block smooth. The bumps start at its middle and grow down to its bottom. */
function lowerHalfBox(relief: SolidRelief, change: (relief: SolidRelief) => void): HTMLInputElement {
  const box = makeElement("input");
  box.type = "checkbox";
  box.checked = relief.lowerHalf === true;
  box.addEventListener("change", () => change(visibleRelief({ ...relief, lowerHalf: box.checked ? true : undefined })));
  return box;
}
