/**
 * The window that asks for a name: of a category, a group, an element or a switch.
 */

import { dialogButton, dialogButtons, dialogCard, openDialog } from "../../../ui/dialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";

export interface NameAsk {
  readonly title: string;
  /** The words of the button that takes the name. */
  readonly action: string;
  /** The name that the window opens with. */
  readonly initial: string;
  readonly placeholder: string;
  readonly maxLength: number;
  /** The names that are refused because something else has them. */
  readonly taken: readonly string[];
  /** Why such a name is refused. */
  readonly takenHelp: string;
  /** Gives the name as it is kept, or null when it cannot be a name. */
  readonly clean: (typed: string) => string | null;
}

export function askName(ask: NameAsk, use: (name: string) => void): void {
  const input = makeElement("input", "", "category-name");
  input.type = "text";
  input.maxLength = ask.maxLength;
  input.placeholder = ask.placeholder;
  input.spellcheck = false;
  input.value = ask.initial;
  const cancel = dialogButton(text.cancel);
  const accept = makeElement("button", ask.action, "primary");
  accept.type = "submit";
  const card = dialogCard("form", { title: ask.title, className: "category-dialog" });
  card.append(input, dialogButtons(cancel, accept));
  const close = openDialog(card, () => close());

  const checkName = (): void => {
    const name = ask.clean(input.value);
    const isTaken = name !== null && ask.taken.includes(name);
    accept.disabled = name === null || isTaken;
    accept.title = isTaken ? ask.takenHelp : "";
  };
  checkName();
  input.addEventListener("input", checkName);
  cancel.addEventListener("click", close);
  card.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = ask.clean(input.value);
    if (name !== null && !ask.taken.includes(name)) {
      close();
      use(name);
    }
  });
  // The whole name is selected, so that typing replaces it.
  input.focus();
  input.select();
}
