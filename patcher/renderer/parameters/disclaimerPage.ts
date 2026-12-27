/**
 * The disclaimer: what a mod can do to the game and to its saves. Nothing is installed before the user accepts it.
 */

import { dialogButton } from "../../../ui/dialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { api } from "../patcherApi.ts";
import { shownStatus, takeAnswer } from "../shownStatus.ts";
import { text } from "../strings.ts";

export function disclaimerPage(): HTMLElement {
  const words = text.disclaimer;
  const page = makeElement("section", "", "parameter disclaimer");
  const accept = shownStatus()?.disclaimerAccepted === true ? [makeElement("p", words.accepted, "muted")] : acceptLine(page);
  const bottom = makeElement("div", "", "disclaimer-accept");
  bottom.append(...accept);
  page.append(makeElement("h3", words.title), ...words.risks.map((risk) => makeElement("p", risk)), adviceBox(), bottom);
  return page;
}

function adviceBox(): HTMLElement {
  const words = text.disclaimer;
  const installFolder = shownStatus()?.installFolder ?? null;
  // The recomp keeps the saves in this folder.
  const saves = installFolder === null ? null : `${installFolder}\\profile\\save`;
  const box = makeElement("div", "", "disclaimer-advice");
  box.append(
    makeElement("strong", words.adviceTitle),
    makeElement("p", words.advice),
    saves === null ? makeElement("p", words.noSaveFolder, "muted") : makeElement("p", words.saveFolder(saves), "folder-path"),
  );
  return box;
}

/** The button "I have read and I accept". Then the page is shown again, as accepted. */
function acceptLine(page: HTMLElement): readonly HTMLElement[] {
  const button = dialogButton(text.disclaimer.accept, "primary");
  button.id = "disclaimer-accept";
  button.addEventListener("click", () => {
    button.disabled = true;
    void api.acceptDisclaimer().then((answer) => {
      if (takeAnswer(answer)) {
        page.replaceWith(disclaimerPage());
      } else {
        button.disabled = false;
      }
    });
  });
  return [button, makeElement("p", text.disclaimer.acceptFirst, "muted")];
}
