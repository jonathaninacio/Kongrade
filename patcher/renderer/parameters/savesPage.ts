/**
 * The copies of the saves of the game. The user can put one back.
 */

import { askConfirm, showMessage } from "../../../ui/confirmDialog.ts";
import { dialogButton } from "../../../ui/dialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { PatcherRefusal, SaveCopyView } from "../../patcherTypes.ts";
import { api, isRefusal } from "../patcherApi.ts";
import { text } from "../strings.ts";

/** Shows the copies that the main program answers, or why it refused. */
type ShowCopies = (answer: readonly SaveCopyView[] | PatcherRefusal) => void;

export function savesPage(): HTMLElement {
  const page = makeElement("section", "", "parameter");
  const list = makeElement("div", "", "save-copies");
  const problem = makeElement("p", "", "error-text");
  problem.hidden = true;
  const showCopies: ShowCopies = (answer) => {
    problem.hidden = !isRefusal(answer);
    if (isRefusal(answer)) {
      problem.textContent = answer.refused;
      return;
    }
    list.replaceChildren(...(answer.length === 0 ? [makeElement("p", text.saves.none, "muted")] : answer.map((copy) => copyRow(copy, showCopies))));
  };
  void api.saveCopies().then(showCopies);
  page.append(makeElement("h3", text.saves.title), makeElement("p", text.saves.intro, "muted"), list, problem);
  return page;
}

function copyRow({ name, made, reason, first }: SaveCopyView, showCopies: ShowCopies): HTMLElement {
  const words = text.saves;
  const when = new Date(made).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const facts = makeElement("div", "", "save-copy-facts");
  facts.append(makeElement("span", when, "save-copy-date"), makeElement("span", first ? words.first : words.reason[reason], "muted"));
  const restore = dialogButton(words.restore);
  restore.addEventListener("click", () => {
    askConfirm({ title: words.restoreTitle, message: words.restoreMessage(when), confirm: words.restore, cancel: text.cancel, danger: true }, (yes) => {
      if (yes) {
        restore.disabled = true;
        void restoreCopy(name, when, showCopies);
      }
    });
  });
  const row = makeElement("div", "", first ? "save-copy first" : "save-copy");
  row.append(facts, restore);
  return row;
}

async function restoreCopy(name: string, when: string, showCopies: ShowCopies): Promise<void> {
  const answer = await api.restoreSaves(name);
  showCopies(answer);
  if (!isRefusal(answer)) {
    showMessage({ title: text.saves.restoredTitle, message: text.saves.restored(when), close: text.close });
  }
}
