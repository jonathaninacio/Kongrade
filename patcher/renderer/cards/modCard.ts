/**
 * The card of a mod: its grip, its name, its tags, its description, its picture.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModCard } from "../../patcherTypes.ts";
import { shownStatus } from "../shownStatus.ts";
import { text } from "../strings.ts";
import { badgesOf } from "./badges.ts";
import { activeCheckbox, removeButton } from "./cardButtons.ts";
import { makeDraggable } from "./cardDrag.ts";

export function modCard(card: ModCard, isLast: boolean): HTMLElement {
  const isLeftOut = card.mandatory && shownStatus()?.modatoryLeftOut === true;
  const article = makeElement("article", "", ["mod-card", card.mandatory ? "mandatory" : "", isLeftOut ? "left-out" : ""].filter(Boolean).join(" "));
  article.dataset["id"] = card.id;
  const grip = cardGrip(card);
  const body = makeElement("div", "", "mod-body");
  body.append(titleLine(card, isLeftOut), description(card), ...(isLast ? [endOfChain()] : []));
  article.append(grip, body, picture(card));
  if (!card.mandatory) {
    makeDraggable(article, grip);
  }
  return article;
}

/** The mandatory mod has a padlock instead of a grip. */
function cardGrip({ mandatory }: ModCard): HTMLElement {
  const grip = makeElement("div", "", "mod-grip");
  grip.append(mandatory ? icon("lock", 17) : icon("grip", 18));
  grip.title = mandatory ? text.locked : text.grip;
  return grip;
}

function titleLine(card: ModCard, isLeftOut: boolean): HTMLElement {
  const line = makeElement("div", "", "mod-title");
  line.append(makeElement("span", card.name, "mod-name"), makeElement("span", versionAndAuthor(card), "muted"), ...badgesOf(card, isLeftOut));
  if (!card.mandatory) {
    line.append(removeButton(card));
  } else if (shownStatus()?.riskyMode === true) {
    line.append(activeCheckbox(card, isLeftOut));
  }
  return line;
}

function versionAndAuthor({ version, author, mandatory }: ModCard): string {
  const by = mandatory ? author : `${text.by} ${author}`;
  return version === null ? by : `v${version} · ${by}`;
}

/** An update first says what is new in it. */
function description({ description: words, status, releaseNotes, version }: ModCard): HTMLElement {
  const box = makeElement("div", words ?? text.noDescription, words === null ? "mod-description muted" : "mod-description");
  if (status === "update" && releaseNotes !== null && releaseNotes !== "") {
    const notes = makeElement("div", "", "mod-release-notes");
    notes.append(makeElement("div", text.releaseNotes(version), "mod-release-title"), makeElement("div", releaseNotes));
    box.prepend(notes);
  }
  return box;
}

function endOfChain(): HTMLElement {
  const end = makeElement("div", "", "mod-end muted");
  end.append(icon("barrier", 15), text.endOfChain);
  return end;
}

/** A mod without a picture of its own shows an icon. */
function picture({ preview, name }: ModCard): HTMLElement {
  const frame = makeElement("div", "", "mod-picture");
  if (preview === null) {
    frame.append(icon("scene", 28));
    return frame;
  }
  const image = makeElement("img", "", "mod-preview");
  image.src = preview;
  image.alt = name;
  frame.append(image);
  return frame;
}
