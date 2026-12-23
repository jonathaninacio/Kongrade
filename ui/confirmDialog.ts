/**
 * A window in the middle of the screen (design charter, docs/DESIGN.md "Confirmation"): its title, its message, then its
 * buttons at the right.
 *   - `askConfirm` asks one question: Cancel and the action. Cancel is focused first; Escape and a click beside the
 *     window answer as Cancel does. A dangerous action is the red button.
 *   - `askChoice` asks with more than two answers, or with more than a sentence (rows, a warning): what it shows is given.
 *   - `showMessage` tells one thing (a mod refused, an error): one button, which closes it, as Escape and a click beside
 *     the window do.
 */

export interface ConfirmAsk {
  readonly title: string;
  readonly message: string;
  /** The action's words ("Yes", "Open Parameters"…). */
  readonly confirm: string;
  readonly cancel: string;
  /** The action as the red button (it may break something). */
  readonly danger: boolean;
}

export interface ChoiceAsk {
  readonly title: string;
  /** What the window shows between its title and its buttons. */
  readonly body: readonly HTMLElement[];
  /** The buttons, from the left; the first one (Cancel) is focused. `primary`: the one most people want. */
  readonly buttons: readonly { readonly words: string; readonly primary?: true }[];
}

export interface MessageShown {
  readonly title: string;
  /** Its lines, one under the other. */
  readonly message: string | readonly string[];
  /** The words of the one button ("OK"…). */
  readonly close: string;
  /** Something apart from the message, to be seen (what was left out…): its own box, under the message. */
  readonly note?: { readonly title: string; readonly text: string };
}

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, content = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = content;
  return made;
}

/** Lines of text, each its own paragraph. */
function paragraphs(message: string | readonly string[]): HTMLElement[] {
  return (typeof message === "string" ? [message] : message).map((line) => makeElement("p", "", line));
}

/**
 * Opens the window with its title, what it says and its buttons (the first one focused). `answer` gets the index of the
 * button clicked, or -1 for Escape and a click beside the window.
 */
function openDialog(
  title: string,
  body: readonly HTMLElement[],
  buttons: readonly HTMLButtonElement[],
  answer: (index: number) => void,
  note: MessageShown["note"] = undefined,
): void {
  const backdrop = makeElement("div", "dialog-backdrop");
  const card = makeElement("div", "card dialog confirm-dialog");
  card.setAttribute("role", "alertdialog");
  card.setAttribute("aria-modal", "true");
  const heading = makeElement("h2", "", title);
  heading.id = "confirm-dialog-title";
  card.setAttribute("aria-labelledby", heading.id);
  const row = makeElement("div", "dialog-buttons");
  row.append(...buttons);
  card.append(heading, ...body);
  if (note !== undefined) {
    const box = makeElement("section", "dialog-note");
    box.append(makeElement("strong", "", note.title), makeElement("p", "", note.text));
    card.append(box);
  }
  card.append(row);
  backdrop.append(card);
  document.body.append(backdrop);
  const close = (index: number): void => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
    answer(index);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close(-1);
    }
  };
  document.addEventListener("keydown", onKey, true);
  buttons.forEach((button, index) => button.addEventListener("click", () => close(index)));
  backdrop.addEventListener("pointerdown", (event) => {
    if (event.target === backdrop) {
      close(-1);
    }
  });
  buttons[0]?.focus();
}

function dialogButton(className: string, words: string): HTMLButtonElement {
  const button = makeElement("button", className, words);
  button.type = "button";
  return button;
}

/** Asks `ask`; `answer` gets true for the action, false for Cancel (and Escape, and a click beside). */
export function askConfirm(ask: ConfirmAsk, answer: (yes: boolean) => void): void {
  const cancel = dialogButton("", ask.cancel);
  const confirm = dialogButton(ask.danger ? "danger" : "primary", ask.confirm);
  // Cancel is focused first: it comes first in the list, and it stays at the left of the action.
  openDialog(ask.title, paragraphs(ask.message), [cancel, confirm], (index) => answer(index === 1));
}

/** Asks `ask`; `answer` gets the index of the button clicked (Escape and a click beside: the first one's). */
export function askChoice(ask: ChoiceAsk, answer: (index: number) => void): void {
  const buttons = ask.buttons.map(({ words, primary }) => dialogButton(primary === true ? "primary" : "", words));
  openDialog(ask.title, ask.body, buttons, (index) => answer(Math.max(0, index)));
}

/** Shows `shown`; `closed` is called once it is closed. */
export function showMessage(shown: MessageShown, closed: () => void = () => {}): void {
  openDialog(shown.title, paragraphs(shown.message), [dialogButton("primary", shown.close)], () => closed(), shown.note);
}
