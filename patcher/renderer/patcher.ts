/**
 * Kongrade Patcher's window: the top bar
 * (the versions, whether the game is open, Import mod, Install, Parameters), the orange Disclaimer (an install is
 * long), then one chain per game map, each mod a card. A card is dragged by its grey grip to change
 * the order of its chain; the modatory mod, first, has a red padlock instead and never moves. The page has no access to
 * files: it asks the main process (`window.patcher`).
 */

import { askChoice, askConfirm, showMessage } from "../../ui/confirmDialog.ts";
import { icon } from "../../ui/icons.ts";
import { aboutTable } from "../../ui/aboutTable.ts";
import { ABOUT_WORDS, aboutRows, PROJECT_PAGE } from "../../core/about/about.ts";
import type { ImportProposal, InstallProgress, MapChain, ModCard, ModSummary, PatcherApi, PatcherRefusal, PatcherStatus, SaveCopyView } from "../patcherTypes.ts";
import { text } from "./strings.ts";
import { playFailureSound, playSuccessSound } from "./successSound.ts";

declare global {
  interface Window {
    readonly patcher: PatcherApi;
  }
}

function element<T extends HTMLElement>(id: string, kind: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) {
    throw new Error(`The page has no ${kind.name} "${id}".`);
  }
  return found;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, content = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = content;
  return made;
}

const appName = element("app-name", HTMLSpanElement);
const versions = element("versions", HTMLSpanElement);
const importButton = element("import-mod", HTMLButtonElement);
const installButton = element("install", HTMLButtonElement);
const parametersButton = element("parameters", HTMLButtonElement);
const chainsPanel = element("chains", HTMLElement);
const installNotice = element("install-notice", HTMLElement);

appName.textContent = text.appName;
importButton.append(icon("importMod", 17), text.importMod);
installButton.append(icon("install", 17), text.install);
parametersButton.append(icon("gear", 19));
parametersButton.title = text.parameters;
parametersButton.setAttribute("aria-label", text.parameters);
installNotice.append(make("strong", "install-notice-title", text.installNotice.title), make("p", "install-notice-text", text.installNotice.message));

let status: PatcherStatus | null = null;

function isRefusal<T extends object>(answer: T | PatcherRefusal): answer is PatcherRefusal {
  return !Array.isArray(answer) && "refused" in answer;
}

/** Shows the new status, or the message of a request refused (and the status as it was). */
function take(answer: PatcherStatus | PatcherRefusal): void {
  if (isRefusal(answer)) {
    showMessage({ title: text.refusedTitle, message: answer.refused, close: text.ok });
    if (status !== null) {
      render(status);
    }
    return;
  }
  render(answer);
}

// ---------- the top bar ----------

function versionsLine(shown: PatcherStatus): string {
  if (shown.installFolder === null) {
    return `· ${text.noInstallFolder}`;
  }
  return [
    `${text.game} ${shown.gameVersion ?? text.unknownVersion}`,
    `${text.recomp} ${shown.recompVersion ?? text.unknownVersion}`,
    shown.gameRunning ? text.gameOpen : text.gameClosed,
  ]
    .map((part) => `· ${part}`)
    .join(" ");
}

// ---------- the cards ----------

/** A tag of a card, with its meaning in a tooltip. */
function badge(kind: string, words: string, meaning: string): HTMLSpanElement {
  const made = make("span", `badge badge-${kind}`, words);
  made.title = meaning;
  return made;
}

function statusBadge(card: ModCard): HTMLSpanElement {
  switch (card.status) {
    case "installed":
      return badge("installed", text.installed, text.tips.installed);
    case "update":
      return badge("update", text.update(card.installedVersion, card.version), text.tips.update);
    case "notInstalled":
      return badge("neutral", text.notInstalled, text.tips.notInstalled);
  }
}

/** The line under the name: the version and the author ("v1.2 · by Mika"; the modatory mod's author alone). */
function byLine(card: ModCard): string {
  const author = card.mandatory ? card.author : `${text.by} ${card.author}`;
  return card.version === null ? author : `v${card.version} · ${author}`;
}

function modCard(card: ModCard, last: boolean): HTMLElement {
  const leftOut = card.mandatory && status?.modatoryLeftOut === true;
  const article = make("article", card.mandatory ? (leftOut ? "mod-card mandatory left-out" : "mod-card mandatory") : "mod-card");
  article.dataset["id"] = card.id;
  const grip = make("div", "mod-grip");
  if (card.mandatory) {
    grip.append(icon("lock", 17));
    grip.title = text.locked;
  } else {
    grip.append(icon("grip", 18));
    grip.title = text.grip;
  }
  const body = make("div", "mod-body");
  const title = make("div", "mod-title");
  title.append(make("span", "mod-name", card.name), make("span", "muted", byLine(card)));
  if (card.mandatory) {
    title.append(badge("mandatory", text.mandatory, text.tips.mandatory));
  }
  if (leftOut) {
    title.append(badge("neutral", text.leftOut.badge, text.leftOut.tip));
  }
  if (card.risky) {
    title.append(badge("mod", text.risky, text.tips.risky));
  }
  if (card.noStack) {
    title.append(badge("neutral", text.noStack, text.tips.noStack));
  }
  if (card.layerCount > 1) {
    title.append(badge("mod", text.strata(card.layerCount), text.tips.strata));
  }
  title.append(statusBadge(card));
  if (!card.mandatory) {
    title.append(removeButton(card));
  } else if (status?.riskyMode === true) {
    title.append(activeCheckbox(card, leftOut));
  }
  const description = make("div", card.description === null ? "mod-description muted" : "mod-description", card.description ?? text.noDescription);
  // An update: what is new in it first, in the same box.
  if (card.status === "update" && card.releaseNotes !== null && card.releaseNotes !== "") {
    const notes = make("div", "mod-release-notes");
    notes.append(make("div", "mod-release-title", text.releaseNotes(card.version)), make("div", "", card.releaseNotes));
    description.prepend(notes);
  }
  body.append(title, description);
  if (last) {
    const end = make("div", "mod-end muted");
    end.append(icon("barrier", 15), text.endOfChain);
    body.append(end);
  }
  const picture = make("div", "mod-picture");
  if (card.preview === null) {
    picture.append(icon("scene", 28));
  } else {
    // The mod's own preview (its .bnzmap's preview.png), filling the frame.
    const image = make("img", "mod-preview");
    image.src = card.preview;
    image.alt = card.name;
    picture.append(image);
  }
  article.append(grip, body, picture);
  if (!card.mandatory) {
    makeDraggable(article, grip);
  }
  return article;
}

/** The bin, at the end of the name's line (left of the picture): asks, then takes the mod off the list (not the modatory mod's: it has none). */
function removeButton(card: ModCard): HTMLButtonElement {
  const button = make("button", "icon-button mod-remove");
  button.type = "button";
  button.title = text.remove;
  button.setAttribute("aria-label", text.remove);
  button.append(icon("trash", 18));
  button.addEventListener("click", () => {
    askConfirm({ title: text.removeTitle, message: text.removeMessage(card.name), confirm: text.removeConfirm, cancel: text.cancel, danger: true }, (yes) => {
      if (yes) {
        void window.patcher.removeMod(card.id).then(take);
      }
    });
  });
  return button;
}

/**
 * The risky mode only: the mandatory mod's "Active" checkbox. Unticked (after "Are you sure?"), the mod is left out of
 * the install (its file stays); ticked again, it is back.
 */
function activeCheckbox(card: ModCard, leftOut: boolean): HTMLLabelElement {
  const line = make("label", "mod-active");
  line.title = leftOut ? text.leftOut.putBackTip : text.leftOut.leaveTip;
  const box = make("input", "");
  box.type = "checkbox";
  box.id = "modatory-active";
  box.checked = !leftOut;
  box.addEventListener("change", () => {
    if (box.checked) {
      void window.patcher.setModatoryLeftOut(false).then(take);
      return;
    }
    askConfirm({ title: text.leftOut.title, message: text.leftOut.message(card.name), confirm: text.leftOut.confirm, cancel: text.cancel, danger: true }, (yes) => {
      if (yes) {
        void window.patcher.setModatoryLeftOut(true).then(take);
      } else {
        box.checked = true;
      }
    });
  });
  line.append(box, make("span", "", text.leftOut.active));
  return line;
}

function chainSection(chain: MapChain): HTMLElement {
  const section = make("section", "map-chain");
  section.dataset["map"] = chain.map;
  const header = make("div", "map-header");
  header.append(make("span", "map-mark"), make("span", "map-name", chain.map), make("span", "muted", text.entryTube));
  const list = make("div", "mod-list");
  chain.mods.forEach((card, index) => list.append(modCard(card, index === chain.mods.length - 1)));
  watchDrops(list, chain.map);
  section.append(header, list);
  return section;
}

function render(shown: PatcherStatus): void {
  status = shown;
  versions.textContent = versionsLine(shown);
  const parts: HTMLElement[] = [];
  if (shown.problem !== null) {
    parts.push(make("p", "problem error-text", shown.problem));
  }
  if (shown.chains.length === 0) {
    parts.push(make("p", "empty muted", text.empty));
  }
  parts.push(...shown.chains.map(chainSection));
  chainsPanel.replaceChildren(...parts);
}

// ---------- changing the order: a card is dragged by its grip, within its own chain ----------

let dragged: { readonly card: HTMLElement; readonly map: string } | null = null;

function makeDraggable(card: HTMLElement, grip: HTMLElement): void {
  // Only the grip starts a drag: the description can still be scrolled and read.
  grip.addEventListener("pointerdown", () => {
    card.draggable = true;
  });
  grip.addEventListener("pointerup", () => {
    card.draggable = false;
  });
  card.addEventListener("dragstart", (event) => {
    const map = card.closest<HTMLElement>(".map-chain")?.dataset["map"];
    if (map === undefined) {
      event.preventDefault();
      return;
    }
    dragged = { card, map };
    card.classList.add("dragging");
    if (event.dataTransfer !== null) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", card.dataset["id"] ?? "");
    }
  });
  card.addEventListener("dragend", () => {
    card.draggable = false;
    card.classList.remove("dragging");
    // Dropped outside its chain (or cancelled): the cards go back to their places.
    if (dragged !== null) {
      dragged = null;
      if (status !== null) {
        render(status);
      }
    }
  });
}

/** The movable card the dragged one goes before, at the height `y` of the pointer; null for the end of the list. */
function cardBelow(list: HTMLElement, y: number): HTMLElement | null {
  for (const card of list.querySelectorAll<HTMLElement>(".mod-card:not(.mandatory):not(.dragging)")) {
    const box = card.getBoundingClientRect();
    if (y < box.top + box.height / 2) {
      return card;
    }
  }
  return null;
}

function watchDrops(list: HTMLElement, map: string): void {
  list.addEventListener("dragover", (event) => {
    if (dragged === null || dragged.map !== map) {
      return;
    }
    event.preventDefault();
    const before = cardBelow(list, event.clientY);
    if (before === null) {
      list.append(dragged.card);
    } else if (before !== dragged.card.nextElementSibling) {
      list.insertBefore(dragged.card, before);
    }
  });
  list.addEventListener("drop", (event) => {
    if (dragged === null || dragged.map !== map) {
      return;
    }
    event.preventDefault();
    dragged = null;
    const ids = [...list.querySelectorAll<HTMLElement>(".mod-card:not(.mandatory)")].map((card) => card.dataset["id"] ?? "");
    void window.patcher.reorder(map, ids).then(take);
  });
}

// ---------- Parameters: a table of contents on the left (as the editor's), the topic's page on the right ----------

/** The topics, in their order: the disclaimer first (the page opened), About last. */
const PARAMETER_TOPICS = ["disclaimer", "saves", "install", "about"] as const;
type ParameterTopic = (typeof PARAMETER_TOPICS)[number];

/** The recomp's save folder, under its install folder (`profile\save`); null when no install folder is known. */
function saveFolderOf(shown: PatcherStatus | null): string | null {
  return shown === null || shown.installFolder === null ? null : `${shown.installFolder}\\profile\\save`;
}

/** The disclaimer: what mods can do to the game and its saves, and the advice to copy the saves first. */
function disclaimerPage(): HTMLElement {
  const page = make("section", "parameter disclaimer");
  page.append(make("h3", "", text.disclaimer.title));
  for (const line of text.disclaimer.risks) {
    page.append(make("p", "", line));
  }
  const advice = make("div", "disclaimer-advice");
  advice.append(make("strong", "", text.disclaimer.adviceTitle), make("p", "", text.disclaimer.advice));
  const saves = saveFolderOf(status);
  advice.append(make("p", saves === null ? "muted" : "folder-path", saves === null ? text.disclaimer.noSaveFolder : text.disclaimer.saveFolder(saves)));
  page.append(advice);
  const accept = make("div", "disclaimer-accept");
  if (status?.disclaimerAccepted === true) {
    accept.append(make("p", "muted", text.disclaimer.accepted));
  } else {
    const button = make("button", "primary", text.disclaimer.accept);
    button.type = "button";
    button.id = "disclaimer-accept";
    button.addEventListener("click", () => {
      button.disabled = true;
      void window.patcher.acceptDisclaimer().then((answer) => {
        take(answer);
        if (!isRefusal(answer)) {
          page.replaceWith(disclaimerPage());
        } else {
          button.disabled = false;
        }
      });
    });
    accept.append(button, make("p", "muted", text.disclaimer.acceptFirst));
  }
  page.append(accept);
  return page;
}

/**
 * Saves: the copies of the game's saves made before each install (and each test in game of Kongrade Editor), the
 * latest first, the very first one marked; Restore puts one back (asked first; the saves as they are copied before).
 */
function savesPage(): HTMLElement {
  const page = make("section", "parameter");
  page.append(make("h3", "", text.saves.title), make("p", "muted", text.saves.intro));
  const list = make("div", "save-copies");
  const problem = make("p", "error-text");
  problem.hidden = true;
  const fill = (answer: SaveCopyView[] | PatcherRefusal): void => {
    if (isRefusal(answer)) {
      problem.textContent = answer.refused;
      problem.hidden = false;
      return;
    }
    problem.hidden = true;
    if (answer.length === 0) {
      list.replaceChildren(make("p", "muted", text.saves.none));
      return;
    }
    list.replaceChildren(
      ...answer.map((copy) => {
        const row = make("div", copy.first ? "save-copy first" : "save-copy");
        const when = new Date(copy.made).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
        const facts = make("div", "save-copy-facts");
        facts.append(make("span", "save-copy-date", when), make("span", "muted", copy.first ? text.saves.first : text.saves.reason[copy.reason]));
        const restore = make("button", "", text.saves.restore);
        restore.type = "button";
        restore.addEventListener("click", () => {
          askConfirm({ title: text.saves.restoreTitle, message: text.saves.restoreMessage(when), confirm: text.saves.restore, cancel: text.cancel, danger: true }, (yes) => {
            if (yes) {
              restore.disabled = true;
              void window.patcher.restoreSaves(copy.name).then((next) => {
                fill(next);
                if (!isRefusal(next)) {
                  showMessage({ title: text.saves.restoredTitle, message: text.saves.restored(when), close: text.close });
                }
              });
            }
          });
        });
        row.append(facts, restore);
        return row;
      }),
    );
  };
  void window.patcher.saveCopies().then(fill);
  page.append(list, problem);
  return page;
}

/** While the disclaimer is not accepted: says to read it, and opens it on "Read the disclaimer". */
function askToReadDisclaimer(): void {
  askConfirm({ title: text.readFirst.title, message: text.readFirst.message, confirm: text.readFirst.open, cancel: text.readFirst.later, danger: false }, (yes) => {
    if (yes) {
      openParameters();
    }
  });
}

/** The risky mode, last in About, in a red frame (as the editor's): turning it on asks "Are you sure?" first. */
function riskyZone(): HTMLElement {
  const zone = make("section", "risky-zone");
  const line = make("label", "risky-check");
  const box = make("input", "");
  box.type = "checkbox";
  box.id = "risky-mode";
  box.checked = status?.riskyMode === true;
  const set = (on: boolean): void => {
    void window.patcher.setRiskyMode(on).then((answer) => {
      take(answer);
      box.checked = isRefusal(answer) ? !on : on;
    });
  };
  box.addEventListener("change", () => {
    if (!box.checked) {
      set(false);
      return;
    }
    askConfirm({ title: text.riskyMode.sure, message: text.riskyMode.sureText, confirm: text.riskyMode.yes, cancel: text.cancel, danger: true }, (yes) => {
      if (yes) {
        set(true);
      } else {
        box.checked = false;
      }
    });
  });
  line.append(box, make("span", "", text.riskyMode.mode));
  zone.append(make("h3", "", text.riskyMode.zone), line, make("p", "muted", text.riskyMode.help));
  return zone;
}

/** The recomp's install folder, with Choose…; `fill` is called again when the folder changes. */
function installPage(): { page: HTMLElement; fill: (shown: PatcherStatus) => void } {
  const page = make("section", "parameter");
  const folderPath = make("div", "folder-path");
  const folderProblem = make("p", "error-text");
  const chooseButton = make("button", "", text.choose);
  chooseButton.type = "button";
  const fill = (shown: PatcherStatus): void => {
    folderPath.textContent = shown.installFolder ?? text.noFolder;
    folderProblem.textContent = shown.problem ?? "";
    folderProblem.hidden = shown.problem === null;
  };
  if (status !== null) {
    fill(status);
  }
  chooseButton.addEventListener("click", () => {
    void window.patcher.chooseInstallFolder().then((answer) => {
      take(answer);
      if (!isRefusal(answer)) {
        fill(answer);
      }
    });
  });
  const row = make("div", "parameter-row");
  row.append(folderPath, chooseButton);
  page.append(make("h3", "", text.recompFolder), row, folderProblem);
  return { page, fill };
}

/** About: the same lines as the editor's (ui/aboutTable.ts). */
function aboutPage(): HTMLElement {
  const page = make("section", "parameter");
  page.append(make("h3", "", text.topics.about));
  const about = { appVersion: status?.appVersion ?? "?", recompVersion: status?.recompVersion ?? null, gameVersion: status?.gameVersion ?? null };
  const project = { label: ABOUT_WORDS.projectPage, address: PROJECT_PAGE, open: () => void window.patcher.openProjectPage() };
  page.append(aboutTable(aboutRows(about), project), riskyZone());
  return page;
}

function openParameters(): void {
  const backdrop = make("div", "dialog-backdrop");
  const card = make("div", "card dialog parameters-dialog");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  const header = make("header", "");
  const title = make("h2", "", text.parameters);
  title.id = "parameters-title";
  card.setAttribute("aria-labelledby", title.id);
  const closeButton = make("button", "icon-button");
  closeButton.type = "button";
  closeButton.title = text.close;
  closeButton.setAttribute("aria-label", text.close);
  closeButton.append(icon("close", 18));
  header.append(title, closeButton);

  const layout = make("div", "parameters-layout");
  const topics = make("nav", "parameters-topics");
  const body = make("div", "parameters-body");
  const buttons = new Map<ParameterTopic, HTMLButtonElement>();
  const show = (topic: ParameterTopic): void => {
    for (const [name, button] of buttons) {
      button.classList.toggle("selected", name === topic);
      button.setAttribute("aria-current", String(name === topic));
    }
    body.replaceChildren(topic === "disclaimer" ? disclaimerPage() : topic === "saves" ? savesPage() : topic === "install" ? installPage().page : aboutPage());
  };
  for (const topic of PARAMETER_TOPICS) {
    const button = make("button", "", text.topics[topic]);
    button.type = "button";
    button.id = `parameters-topic-${topic}`;
    button.addEventListener("click", () => show(topic));
    topics.append(button);
    buttons.set(topic, button);
  }
  layout.append(topics, body);
  card.append(header, layout);
  backdrop.append(card);
  document.body.append(backdrop);
  show("disclaimer");

  const close = (): void => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", onKey, true);
  closeButton.addEventListener("click", close);
  backdrop.addEventListener("pointerdown", (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  closeButton.focus();
}

// ---------- the buttons ----------

importButton.addEventListener("click", () => {
  void window.patcher.importMod().then((answer) => {
    if ("proposal" in answer) {
      showProposal(answer.proposal);
    } else {
      take(answer);
    }
  });
});

/** A line of a mod's summary: its name at the left, what it says at the right, and a smaller line under it. */
function summaryRow(name: string, value: string, kind: "" | "good" | "bad" | "warning" = "", under: string | null = null): HTMLElement[] {
  const said = make("dd", kind, value);
  if (under !== null) {
    said.append(make("span", kind === "" ? "muted" : "", under));
  }
  return [make("dt", "", name), said];
}

/** What a mod changes (patcher/modSummary.ts), line by line. */
function summaryRows(summary: ModSummary): HTMLElement[] {
  const words = text.proposal;
  const { madeFor, yours } = summary;
  const changed = summary.changedMaps.length > 0 ? words.changed(summary.changedMaps) : summary.changesGameData ? words.changedData : null;
  const otherGame = yours.game !== null && yours.game !== madeFor.game;
  const otherRecomp = yours.recomp !== null && yours.recomp !== madeFor.recomp;
  const versions = words.versions(madeFor.game, madeFor.recomp);
  return [
    ...summaryRow(words.layers, summary.layers === 0 ? words.noLayer : words.layersUnder(summary.layers, summary.under)),
    ...(changed === null ? summaryRow(words.gameLayers, words.unchanged, "good") : summaryRow(words.gameLayers, changed, "bad")),
    ...summaryRow(words.holds, words.contents(summary.land, summary.objects, summary.bananas, summary.characters)),
    // Another version is said, in colour, and never stops the import.
    ...(otherGame || otherRecomp
      ? summaryRow(words.madeFor, versions, "warning", words.otherVersion(otherGame ? yours.game : null, otherRecomp ? yours.recomp : null))
      : summaryRow(words.madeFor, versions, "", yours.game === null && yours.recomp === null ? words.unknownVersions : words.sameVersions)),
  ];
}

/**
 * The mod chosen, before it is added: what it changes, and what it does to the list (added, an update, or another
 * author's mod that says it is one of the list: replace that one, or add this one below it).
 */
function showProposal({ kind, inList, summary }: ImportProposal): void {
  const words = text.proposal;
  const rows = make("dl", "mod-summary");
  const body: HTMLElement[] = [];
  if (kind === "otherAuthor") {
    body.push(make("section", "dialog-note", words.otherAuthor));
  }
  if (inList === null) {
    body.push(make("p", "muted", words.mod(summary.version, summary.author)));
  } else {
    rows.append(...summaryRow(words.inList, words.mod(inList.version, inList.author)), ...summaryRow(words.thisFile, words.mod(summary.version, summary.author)));
  }
  rows.append(...summaryRows(summary));
  body.push(rows);
  if (kind === "otherAuthor") {
    body.push(make("p", "muted", words.otherHelp));
  }
  const cancel = { words: text.cancel };
  const finish = (choice: "add" | "copy" | "cancel"): void => void window.patcher.finishImport(choice).then(take);
  if (kind === "otherAuthor") {
    askChoice({ title: words.otherTitle(summary.name), body, buttons: [cancel, { words: words.replace }, { words: words.copy, primary: true }] }, (index) =>
      finish((["cancel", "add", "copy"] as const)[index] ?? "cancel"),
    );
    return;
  }
  const isNew = kind === "new";
  askChoice(
    { title: isNew ? words.addTitle(summary.name) : words.updateTitle(summary.name), body, buttons: [cancel, { words: isNew ? words.add : words.update, primary: true }] },
    (index) => finish(index === 1 ? "add" : "cancel"),
  );
}

// ---------- the status bar: the progress of an install, then what it did ----------

const progressElement = element("install-progress", HTMLElement);
const progressFill = progressElement.querySelector<HTMLElement>(".fill");
const progressPercent = progressElement.querySelector<HTMLElement>(".percent");
const progressElapsed = progressElement.querySelector<HTMLElement>(".elapsed");
const statusText = element("status-text", HTMLElement);

/** Counts the time of an install, shown every second beside the bar; `stop` gives it in words. */
function startTimer(): { readonly stop: () => string } {
  const from = performance.now();
  const passed = (): string => text.duration((performance.now() - from) / 1000);
  const show = (): void => {
    if (progressElapsed !== null) {
      progressElapsed.textContent = passed();
    }
  };
  show();
  const timer = window.setInterval(show, 1000);
  return {
    stop: () => {
      window.clearInterval(timer);
      return passed();
    },
  };
}

/** Shows how far an install has gone (null: hides the bar). */
function showProgress(progress: InstallProgress | null): void {
  progressElement.hidden = progress === null;
  if (progress === null) {
    return;
  }
  const percent = Math.round(progress.fraction * 100);
  if (progressFill !== null) {
    progressFill.style.width = `${percent}%`;
  }
  if (progressPercent !== null) {
    progressPercent.textContent = `${percent} %`;
  }
  const { step } = progress;
  if (step.kind === "mod") {
    statusText.textContent =
      step.piece === null ? text.progressMod(step.name, step.index, step.count) : text.progressPiece(step.name, step.index, step.count, step.piece.done, step.piece.count);
  } else {
    statusText.textContent = step.kind === "compress" ? text.progressCompress(step.done, step.count) : text.progressWrite(step.count);
  }
}
window.patcher.onInstallProgress(showProgress);

installButton.addEventListener("click", () => {
  if (status !== null && !status.disclaimerAccepted) {
    askToReadDisclaimer();
    return;
  }
  installButton.disabled = true;
  const original = installButton.title;
  installButton.title = text.installing;
  showProgress({ fraction: 0, step: { kind: "compress", done: 0, count: 0 } });
  statusText.textContent = text.installingTitle;
  const timer = startTimer();
  void window.patcher.install().then((answer) => {
    const duration = timer.stop();
    installButton.disabled = false;
    installButton.title = original;
    showProgress(null);
    if ("refused" in answer) {
      statusText.textContent = text.installFailed;
      playFailureSound();
      take(answer);
      return;
    }
    statusText.textContent = text.installDone(answer.installed.length);
    playSuccessSound(answer.successSound);
    render(answer.status);
    const lines = [text.installedReport(answer.installed, answer.files)];
    if (answer.setAside !== null) {
      lines.push(text.setAside(answer.setAside));
    }
    lines.push(text.startGame);
    showMessage({ title: text.installedTitle(duration), message: lines, close: text.ok });
  });
});

parametersButton.addEventListener("click", openParameters);

window.patcher.onRefresh(() => {
  // Not while a card is dragged: the new cards would end the drag.
  if (dragged === null) {
    void window.patcher.status().then(render);
  }
});

// At the start: without game files, an error message says that Kongrade Patcher needs them; else, while the disclaimer
// is not accepted, a message says to read it first.
void window.patcher.status().then((shown) => {
  render(shown);
  if (!shown.gameFilesFound) {
    showMessage({ title: text.noGameFiles.title, message: text.noGameFiles.message, close: text.ok });
  } else if (!shown.disclaimerAccepted) {
    askToReadDisclaimer();
  }
});
