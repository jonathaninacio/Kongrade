/**
 * "Not affected by rain", for a Write block, a copied piece and an imported model.
 */

import { bakedGroupOf } from "../../viewer/bake/bakedGroups.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withNotAffectedByRain } from "../../viewer/document/placementSettings.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { tickBox } from "./controls.ts";

export function rainChoice(placement: ModPlacement): HTMLElement {
  const words = text.createInfo;
  const bakedWith = bakedGroupOf(modState.modDocument?.placements ?? [], placement.id)?.members.length ?? 0;
  const box = {
    name: words.notAffectedByRain,
    note: words.notAffectedByRainHelp(bakedWith),
    isTicked: placement.notAffectedByRain === true,
    className: "rain-choice",
  };
  return tickBox(box, (isTicked) => changeMod((mod) => withNotAffectedByRain(mod, placement.id, isTicked)));
}
