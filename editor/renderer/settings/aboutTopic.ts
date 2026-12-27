/**
 * The About topic: the versions and the licence of the editor, then the risky mode.
 */

import { ABOUT_WORDS, aboutRows, PROJECT_PAGE } from "../../../core/about/about.ts";
import { aboutTable } from "../../../ui/aboutTable.ts";
import { askConfirm } from "../../../ui/confirmDialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";
import { settingBox } from "./settingControls.ts";
import type { ShownSettings } from "./settingsActions.ts";

export function aboutTopic(shown: ShownSettings): HTMLElement[] {
  const link = { label: ABOUT_WORDS.projectPage, address: PROJECT_PAGE, open: () => shown.actions.openProjectPage() };
  return [aboutTable(aboutRows(shown.view.about), link), riskyMode(shown)];
}

/** The box of the risky mode, in a red frame. The user is asked to confirm before it is turned on. */
function riskyMode({ settings, actions }: ShownSettings): HTMLElement {
  const words = text.settingsPage;
  const zone = makeElement("section", "", "risky-zone");
  const untick = (): void => {
    const box = zone.querySelector("input");
    if (box !== null) {
      box.checked = false;
    }
  };
  const question = { title: words.riskySure, message: words.riskySureText, confirm: words.riskyYes, cancel: text.cancel, danger: true };
  const box = settingBox("risky-mode", words.riskyMode, words.riskyModeHelp, settings.riskyMode, (isWanted) => {
    if (isWanted) {
      askConfirm(question, (yes) => (yes ? actions.change({ riskyMode: true }) : untick()));
    } else {
      actions.change({ riskyMode: false });
    }
  });
  zone.append(makeElement("h3", words.riskyZone), box);
  return zone;
}
