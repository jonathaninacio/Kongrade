/**
 * The small tags of a card: mandatory, risky, installed... A tooltip says what each one means.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ModCard } from "../../patcherTypes.ts";
import { text } from "../strings.ts";

export function badgesOf(card: ModCard, isLeftOut: boolean): HTMLElement[] {
  const { tips, leftOut } = text;
  return [
    card.mandatory ? badge("mandatory", text.mandatory, tips.mandatory) : null,
    isLeftOut ? badge("neutral", leftOut.badge, leftOut.tip) : null,
    card.risky ? badge("mod", text.risky, tips.risky) : null,
    card.noStack ? badge("neutral", text.noStack, tips.noStack) : null,
    card.layerCount > 1 ? badge("mod", text.strata(card.layerCount), tips.strata) : null,
    statusBadge(card),
  ].filter((made) => made !== null);
}

function badge(kind: string, words: string, meaning: string): HTMLElement {
  const made = makeElement("span", words, `badge badge-${kind}`);
  made.title = meaning;
  return made;
}

function statusBadge({ status, version, installedVersion }: ModCard): HTMLElement {
  switch (status) {
    case "installed":
      return badge("installed", text.installed, text.tips.installed);
    case "update":
      return badge("update", text.update(installedVersion, version), text.tips.update);
    case "notInstalled":
      return badge("neutral", text.notInstalled, text.tips.notInstalled);
  }
}
