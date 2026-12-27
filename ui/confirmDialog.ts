/**
 * The windows that ask one question or tell one thing. Both apps use them.
 */

import { dialogButton, dialogButtons, dialogCard, openDialog } from "./dialog.ts";
import { makeElement } from "./makeElement.ts";

export interface ConfirmAsk {
  readonly title: string;
  readonly message: string;
  /** The words of the action, such as "Yes" or "Open Parameters". */
  readonly confirm: string;
  readonly cancel: string;
  /** True for a red button, when the action can break something. */
  readonly danger: boolean;
}

export interface ChoiceAsk {
  readonly title: string;
  /** What the window shows between its title and its buttons. */
  readonly body: readonly HTMLElement[];
  /** The buttons from the left. The first one gives up. `primary` is the answer that most people want. */
  readonly buttons: readonly { readonly words: string; readonly primary?: true }[];
}

export interface MessageShown {
  readonly title: string;
  /** The lines of the message, one under the other. */
  readonly message: string | readonly string[];
  /** The words of its only button. */
  readonly close: string;
  /** Something important, in a box of its own under the message. */
  readonly note?: { readonly title: string; readonly text: string };
}

/** What Escape and a click beside the window answer. */
const DISMISSED = -1;

/** Asks a question with two answers. Escape and a click beside the window answer "no". */
export function askConfirm(ask: ConfirmAsk, answer: (yes: boolean) => void): void {
  const buttons = [dialogButton(ask.cancel), dialogButton(ask.confirm, ask.danger ? "danger" : "primary")];
  askWithButtons(ask.title, paragraphs(ask.message), buttons, (index) => answer(index === 1));
}

/** Asks a question with several answers. The answer is the place of the button. Escape answers as the first button. */
export function askChoice(ask: ChoiceAsk, answer: (index: number) => void): void {
  const buttons = ask.buttons.map(({ words, primary }) => dialogButton(words, primary === true ? "primary" : ""));
  askWithButtons(ask.title, ask.body, buttons, (index) => answer(Math.max(0, index)));
}

/** Tells one thing. `closed` is called once the window is closed. */
export function showMessage(shown: MessageShown, closed: () => void = () => undefined): void {
  const body = [...paragraphs(shown.message), ...(shown.note === undefined ? [] : [noteBox(shown.note)])];
  askWithButtons(shown.title, body, [dialogButton(shown.close, "primary")], () => closed());
}

/** The first button has the focus, so that the key Enter never does anything dangerous. */
function askWithButtons(title: string, body: readonly HTMLElement[], buttons: readonly HTMLButtonElement[], answer: (index: number) => void): void {
  const card = dialogCard("div", { title, className: "confirm-dialog", role: "alertdialog" });
  card.append(...body, dialogButtons(...buttons));
  const end = (index: number): void => {
    close();
    answer(index);
  };
  const close = openDialog(card, () => end(DISMISSED));
  buttons.forEach((button, index) => button.addEventListener("click", () => end(index)));
  buttons[0]?.focus();
}

function paragraphs(message: string | readonly string[]): HTMLElement[] {
  return (typeof message === "string" ? [message] : message).map((line) => makeElement("p", line));
}

function noteBox({ title, text }: NonNullable<MessageShown["note"]>): HTMLElement {
  const box = makeElement("section", "", "dialog-note");
  box.append(makeElement("strong", title), makeElement("p", text));
  return box;
}
