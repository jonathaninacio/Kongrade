/**
 * The decor of the materials, such as tall grass, flowers and pebbles.
 *
 * The game places some of it while playing, and some of it ahead of time in its own levels. Both are read from the
 * game's files, so these blocks first say that they are being read.
 */

import type { MaterialDecor } from "../../../core/voxel/decor/decorTypes.ts";
import type { DecorArea } from "../../../core/voxel/rain/rainfallAreas.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { factList, mutedText } from "../properties/controls.ts";
import { text } from "../strings.ts";
import { api } from "../window/viewerApi.ts";

type DecorPlacement = MaterialDecor["placements"][number];
type GrowingDecor = NonNullable<DecorPlacement["growing"]>;

/** The decor of each material, asked once. */
const decorOf = new Map<string, Promise<MaterialDecor>>();

/** The decor that the game gives to a material, wherever this material is. */
export function decorOfMaterial(material: string): HTMLElement {
  const words = text.materialDecor;
  const block = makeElement("div", "", "material-decor");
  block.append(mutedText(words.loading(material)));
  const asked = decorOf.get(material) ?? api.materialDecor(material);
  decorOf.set(material, asked);
  asked.then(
    ({ placements }) => {
      const ahead = [...new Set(placements.flatMap(({ fixed }) => fixed))].sort((first, second) => first.localeCompare(second));
      const facts = factList([
        [words.grows, valueOf(placements.flatMap(growingLines))],
        [words.ahead, valueOf(ahead.length === 0 ? [] : [makeElement("div", ahead.join(", "))])],
      ]);
      block.replaceChildren(mutedText(words.help(material)), facts);
    },
    () => block.replaceChildren(mutedText(words.failed)),
  );
  return block;
}

function valueOf(lines: readonly HTMLElement[]): HTMLElement {
  const value = makeElement("dd");
  value.append(...(lines.length === 0 ? [makeElement("span", text.materialDecor.none, "muted")] : lines));
  return value;
}

/** The models that grow, then how often they do. */
function growingLines({ name, growing }: DecorPlacement): HTMLElement[] {
  if (growing === null || growing.models.length === 0) {
    return [];
  }
  const models = makeElement("div", modelNames(growing));
  models.title = name;
  return [models, makeElement("div", text.materialDecor.chance(growing.chance, growing.most), "muted")];
}

function modelNames({ models }: GrowingDecor): string {
  return models.map(({ name, share }) => (share === null ? name : text.materialDecor.share(name, share))).join(", ");
}

/** The decor that the game placed ahead inside the area of a rain. It belongs to the pieces there, not to the rain. */
export function decorInArea(stage: string, scenario: number, area: DecorArea): HTMLElement {
  const words = text.materialDecor;
  const value = makeElement("dd", words.counting, "muted");
  const facts = factList([[words.under(stage, scenario), value]]);
  facts.className = "material-decor";
  api.decorUnder(stage, scenario, area).then(
    (counts) => {
      value.classList.toggle("muted", counts === null || counts.length === 0);
      value.replaceChildren(...(counts === null ? [words.noFile] : countLines(counts)));
    },
    () => {
      value.textContent = words.failed;
    },
  );
  const block = makeElement("div", "", "decor-under");
  block.append(facts, mutedText(words.underHelp));
  return block;
}

/** How many there are in all, then how many of each model. */
function countLines(counts: readonly { readonly model: string; readonly count: number }[]): HTMLElement[] {
  const total = counts.reduce((sum, { count }) => sum + count, 0);
  const models = counts.map(({ model, count }) => text.materialDecor.modelCount(model, count)).join(", ");
  return [makeElement("div", text.materialDecor.total(total)), ...(counts.length === 0 ? [] : [makeElement("div", models, "muted")])];
}
