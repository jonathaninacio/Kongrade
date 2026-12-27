/**
 * The mods, map by map. The mods of a map make a chain: DK goes down from one to the next.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { MapChain, PatcherStatus } from "../../patcherTypes.ts";
import { chainsPanel, versions } from "../pageElements.ts";
import { text } from "../strings.ts";
import { acceptDrops } from "./cardDrag.ts";
import { modCard } from "./modCard.ts";

export function drawStatus(status: PatcherStatus): void {
  versions.textContent = versionsLine(status);
  chainsPanel.replaceChildren(
    ...(status.problem === null ? [] : [makeElement("p", status.problem, "problem error-text")]),
    ...(status.chains.length === 0 ? [makeElement("p", text.empty, "empty muted")] : []),
    ...status.chains.map(chainSection),
  );
}

function versionsLine({ installFolder, gameVersion, recompVersion, gameRunning }: PatcherStatus): string {
  const parts =
    installFolder === null
      ? [text.noInstallFolder]
      : [
        `${text.game} ${gameVersion ?? text.unknownVersion}`,
        `${text.recomp} ${recompVersion ?? text.unknownVersion}`,
        gameRunning ? text.gameOpen : text.gameClosed,
      ];
  return parts.map((part) => `· ${part}`).join(" ");
}

function chainSection({ map, mods }: MapChain): HTMLElement {
  const section = makeElement("section", "", "map-chain");
  section.dataset["map"] = map;
  const header = makeElement("div", "", "map-header");
  header.append(makeElement("span", "", "map-mark"), makeElement("span", map, "map-name"), makeElement("span", text.entryTube, "muted"));
  const list = makeElement("div", "", "mod-list");
  list.append(...mods.map((card, index) => modCard(card, index === mods.length - 1)));
  acceptDrops(list, map);
  section.append(header, list);
  return section;
}
