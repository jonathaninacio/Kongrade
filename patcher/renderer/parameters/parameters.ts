/**
 * The window "Parameters": its topics on the left, the page of the chosen one on the right.
 */

import { dialogButton, dialogCard, openDialog } from "../../../ui/dialog.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";
import { aboutPage } from "./aboutPage.ts";
import { disclaimerPage } from "./disclaimerPage.ts";
import { folderPage } from "./folderPage.ts";
import { savesPage } from "./savesPage.ts";

type Topic = keyof typeof text.topics;

/** The pages in their order. The window opens on the first one. */
const PAGES: readonly (readonly [Topic, () => HTMLElement])[] = [
  ["disclaimer", disclaimerPage],
  ["saves", savesPage],
  ["install", folderPage],
  ["about", aboutPage],
];

export function openParameters(): void {
  const card = dialogCard("div", { title: text.parameters, className: "parameters-dialog" });
  const closeButton = dialogButton("", "icon-button");
  closeButton.title = text.close;
  closeButton.setAttribute("aria-label", text.close);
  closeButton.append(icon("close", 18));
  const header = makeElement("header");
  header.append(...card.children, closeButton);
  card.append(header, topicsAndPage());
  const close = openDialog(card, () => close());
  closeButton.addEventListener("click", close);
  closeButton.focus();
}

function topicsAndPage(): HTMLElement {
  const layout = makeElement("div", "", "parameters-layout");
  const topics = makeElement("nav", "", "parameters-topics");
  const body = makeElement("div", "", "parameters-body");
  const buttons = PAGES.map(([topic, makePage]) => {
    const button = dialogButton(text.topics[topic]);
    button.id = `parameters-topic-${topic}`;
    button.addEventListener("click", () => {
      buttons.forEach((other) => markChosen(other, other === button));
      body.replaceChildren(makePage());
    });
    return button;
  });
  topics.append(...buttons);
  layout.append(topics, body);
  buttons[0]?.click();
  return layout;
}

function markChosen(button: HTMLButtonElement, isChosen: boolean): void {
  button.classList.toggle("selected", isChosen);
  button.setAttribute("aria-current", String(isChosen));
}
