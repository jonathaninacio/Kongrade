/**
 * The Transparency topic: how the parts that are not of the current mode are seen through.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { DITHER_SIZES, SEE_THROUGH_PERCENTS } from "../../viewer/settings/appSettings.ts";
import { text } from "../strings.ts";
import { ditherPreview } from "./ditherPreview.ts";
import { settingChoices, settingHelp } from "./settingControls.ts";
import type { ShownSettings } from "./settingsActions.ts";

export function transparencyTopic({ settings, actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const sizes = DITHER_SIZES.map((size) => ({ value: size, name: `${size} × ${size}` }));
  const percents = SEE_THROUGH_PERCENTS.map((percent) => ({ value: percent, name: `${percent} %` }));
  const controls = makeElement("div", "", "transparency-controls");
  controls.append(
    settingChoices(words.ditherSize, sizes, settings.ditherSize, (ditherSize) => actions.change({ ditherSize })),
    settingChoices(words.seeThrough, percents, settings.seeThrough, (seeThrough) => actions.change({ seeThrough })),
    settingHelp(words.transparencyHelp),
  );
  const line = makeElement("div", "", "transparency-line");
  line.append(controls, ditherPreview(settings.ditherSize, settings.seeThrough));
  // The pictures of the fruits are only used here, so their credits are here too.
  return [line, makeElement("h3", words.credits), ...words.fruitCredits.map(settingHelp)];
}
