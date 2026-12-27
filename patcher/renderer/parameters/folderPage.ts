/**
 * The folder where the recomp is installed. The user can choose another one.
 */

import { dialogButton } from "../../../ui/dialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { api } from "../patcherApi.ts";
import { shownStatus, takeAnswer } from "../shownStatus.ts";
import { text } from "../strings.ts";

export function folderPage(): HTMLElement {
  const page = makeElement("section", "", "parameter");
  const path = makeElement("div", "", "folder-path");
  const problem = makeElement("p", "", "error-text");
  const showFolder = (): void => {
    const status = shownStatus();
    path.textContent = status?.installFolder ?? text.noFolder;
    problem.textContent = status?.problem ?? "";
    problem.hidden = problem.textContent === "";
  };
  const choose = dialogButton(text.choose);
  choose.addEventListener("click", () => {
    void api.chooseInstallFolder().then((answer) => {
      if (takeAnswer(answer)) {
        showFolder();
      }
    });
  });
  const row = makeElement("div", "", "parameter-row");
  row.append(path, choose);
  page.append(makeElement("h3", text.recompFolder), row, problem);
  showFolder();
  return page;
}
