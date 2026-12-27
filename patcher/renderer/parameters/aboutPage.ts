/**
 * "About": the versions, the page of the project, and the risky mode.
 */

import { ABOUT_WORDS, aboutRows, PROJECT_PAGE } from "../../../core/about/about.ts";
import { aboutTable } from "../../../ui/aboutTable.ts";
import { askConfirm } from "../../../ui/confirmDialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { api } from "../patcherApi.ts";
import { shownStatus, takeAnswer } from "../shownStatus.ts";
import { text } from "../strings.ts";

export function aboutPage(): HTMLElement {
  const { appVersion = "?", recompVersion = null, gameVersion = null } = shownStatus() ?? {};
  const page = makeElement("section", "", "parameter");
  const project = { label: ABOUT_WORDS.projectPage, address: PROJECT_PAGE, open: () => void api.openProjectPage() };
  page.append(makeElement("h3", text.topics.about), aboutTable(aboutRows({ appVersion, recompVersion, gameVersion }), project), riskyZone());
  return page;
}

/** The checkbox of the risky mode. Turning it on asks "Are you sure?" first. */
function riskyZone(): HTMLElement {
  const words = text.riskyMode;
  const zone = makeElement("section", "", "risky-zone");
  const line = makeElement("label", "", "risky-check");
  const box = makeElement("input");
  box.type = "checkbox";
  box.id = "risky-mode";
  box.checked = shownStatus()?.riskyMode === true;
  const setMode = async (isOn: boolean): Promise<void> => {
    const isAccepted = takeAnswer(await api.setRiskyMode(isOn));
    box.checked = isAccepted ? isOn : !isOn;
  };
  box.addEventListener("change", () => {
    if (!box.checked) {
      void setMode(false);
      return;
    }
    askConfirm({ title: words.sure, message: words.sureText, confirm: words.yes, cancel: text.cancel, danger: true }, (yes) => {
      if (yes) {
        void setMode(true);
      } else {
        box.checked = false;
      }
    });
  });
  line.append(box, makeElement("span", words.mode));
  zone.append(makeElement("h3", words.zone), line, makeElement("p", words.help, "muted"));
  return zone;
}
