/**
 * The properties of a Water block.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { type Water, WATER_LOOKS, waterOf, withWater } from "../../viewer/blocks/waterBlock.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { changeMod } from "../create/changeMod.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { choiceButtons, controlLine, controlLines, factList, menu, mutedText, placeFacts } from "./controls.ts";

export function showWaterDetails(placement: ModPlacement): void {
  const words = text.water;
  const water = waterOf(placement);
  const change = (next: Partial<Water>): void => changeMod((mod) => withWater(mod, placement.id, { ...waterOf(placement), ...next }));
  const types = [
    { value: "normal", name: words.normal },
    { value: "poison", name: words.poison },
    { value: "icy", name: words.icy },
  ] as const;
  const looks = WATER_LOOKS.map((look) => [look, words.looks[look]] as const);
  createDetails.append(
    mutedText(words.help),
    factList(placeFacts(placement)),
    makeElement("h3", words.section),
    controlLines(
      controlLine(words.type, "", choiceButtons(types, water.type, (type) => change({ type }))),
      mutedText(words.typeNote),
      controlLine(words.look, "", menu(looks, water.look, (look) => change({ look }))),
      mutedText(words.lookNote),
    ),
  );
}
