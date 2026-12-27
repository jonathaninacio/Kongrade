/**
 * The button "Import mod". A window first says what the chosen mod changes. The user then adds it or not.
 */

import { askChoice } from "../../ui/confirmDialog.ts";
import { makeElement } from "../../ui/makeElement.ts";
import type { ImportChoice, ImportProposal, ModSummary } from "../patcherTypes.ts";
import { importButton } from "./pageElements.ts";
import { api } from "./patcherApi.ts";
import { takeAnswer } from "./shownStatus.ts";
import { text } from "./strings.ts";

const words = text.proposal;

interface ChoiceButton {
  readonly words: string;
  readonly choice: ImportChoice;
}

/** What the user can answer. The last button is the answer that most people want. */
const CHOICES: Readonly<Record<ImportProposal["kind"], readonly ChoiceButton[]>> = {
  new: [{ words: words.add, choice: "add" }],
  update: [{ words: words.update, choice: "add" }],
  otherAuthor: [
    { words: words.replace, choice: "add" },
    { words: words.copy, choice: "copy" },
  ],
};

const TITLES: Readonly<Record<ImportProposal["kind"], (name: string) => string>> = {
  new: words.addTitle,
  update: words.updateTitle,
  otherAuthor: words.otherTitle,
};

/** Runs once, when the window opens. */
export function setUpImport(): void {
  importButton.addEventListener("click", () => {
    void api.importMod().then((answer) => {
      if ("proposal" in answer) {
        askAboutMod(answer.proposal);
      } else {
        takeAnswer(answer);
      }
    });
  });
}

function askAboutMod(proposal: ImportProposal): void {
  const { kind, summary } = proposal;
  const buttons: readonly ChoiceButton[] = [{ words: text.cancel, choice: "cancel" }, ...CHOICES[kind]];
  const shown = buttons.map((button, index) => (index === buttons.length - 1 ? { words: button.words, primary: true as const } : { words: button.words }));
  askChoice({ title: TITLES[kind](summary.name), body: proposalBody(proposal), buttons: shown }, (index) => {
    void api.finishImport(buttons[index]?.choice ?? "cancel").then(takeAnswer);
  });
}

function proposalBody({ kind, inList, summary }: ImportProposal): HTMLElement[] {
  const isOtherAuthor = kind === "otherAuthor";
  const thisFile = words.mod(summary.version, summary.author);
  const rows = makeElement("dl", "", "mod-summary");
  if (inList !== null) {
    rows.append(...summaryRow(words.inList, words.mod(inList.version, inList.author)), ...summaryRow(words.thisFile, thisFile));
  }
  rows.append(...summaryRows(summary));
  return [
    ...(isOtherAuthor ? [makeElement("section", words.otherAuthor, "dialog-note")] : []),
    ...(inList === null ? [makeElement("p", thisFile, "muted")] : []),
    rows,
    ...(isOtherAuthor ? [makeElement("p", words.otherHelp, "muted")] : []),
  ];
}

/** What a mod adds and changes, line by line. */
function summaryRows(summary: ModSummary): HTMLElement[] {
  const { layers, under, changedMaps, changesGameData, land, objects, bananas, characters } = summary;
  const changed = changedMaps.length > 0 ? words.changed(changedMaps) : changesGameData ? words.changedData : null;
  return [
    ...summaryRow(words.layers, layers === 0 ? words.noLayer : words.layersUnder(layers, under)),
    ...(changed === null ? summaryRow(words.gameLayers, words.unchanged, "good") : summaryRow(words.gameLayers, changed, "bad")),
    ...summaryRow(words.holds, words.contents(land, objects, bananas, characters)),
    ...versionsRow(summary),
  ];
}

/** The versions that the mod was made for. Other versions here only give a warning: the mod can still be added. */
function versionsRow({ madeFor, yours }: ModSummary): HTMLElement[] {
  const otherGame = yours.game === madeFor.game ? null : yours.game;
  const otherRecomp = yours.recomp === madeFor.recomp ? null : yours.recomp;
  const versions = words.versions(madeFor.game, madeFor.recomp);
  if (otherGame !== null || otherRecomp !== null) {
    return summaryRow(words.madeFor, versions, "warning", words.otherVersion(otherGame, otherRecomp));
  }
  const isUnknown = yours.game === null && yours.recomp === null;
  return summaryRow(words.madeFor, versions, "", isUnknown ? words.unknownVersions : words.sameVersions);
}

/** A name, what is said of it, and a smaller line under it. */
function summaryRow(name: string, value: string, kind: "" | "good" | "bad" | "warning" = "", under: string | null = null): HTMLElement[] {
  const said = makeElement("dd", value, kind);
  if (under !== null) {
    said.append(makeElement("span", under, kind === "" ? "muted" : ""));
  }
  return [makeElement("dt", name), said];
}
