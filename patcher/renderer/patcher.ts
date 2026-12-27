/**
 * The window of Kongrade Patcher. This file starts it.
 *
 * The user imports mods, puts them in order, then installs them in the game.
 */

import { showMessage } from "../../ui/confirmDialog.ts";
import { icon } from "../../ui/icons.ts";
import { makeElement } from "../../ui/makeElement.ts";
import { isDragging } from "./cards/cardDrag.ts";
import { drawStatus } from "./cards/chains.ts";
import { setUpImport } from "./importMod.ts";
import { setUpInstall } from "./install/installButton.ts";
import { askToReadDisclaimer } from "./install/readFirst.ts";
import { appName, importButton, installButton, installNotice, parametersButton } from "./pageElements.ts";
import { openParameters } from "./parameters/parameters.ts";
import { api } from "./patcherApi.ts";
import { setUpStatus, showStatus } from "./shownStatus.ts";
import { text } from "./strings.ts";

appName.textContent = text.appName;
importButton.append(icon("importMod", 17), text.importMod);
installButton.append(icon("install", 17), text.install);
parametersButton.append(icon("gear", 19));
parametersButton.title = text.parameters;
parametersButton.setAttribute("aria-label", text.parameters);
installNotice.append(makeElement("strong", text.installNotice.title, "install-notice-title"), makeElement(
  "p",
  text.installNotice.message,
  "install-notice-text",
));

setUpStatus(drawStatus);
setUpImport();
setUpInstall();
parametersButton.addEventListener("click", openParameters);

// The game may have been opened or closed while another window was in front.
api.onRefresh(() => {
  if (!isDragging()) {
    void api.status().then(showStatus);
  }
});

void api.status().then((status) => {
  showStatus(status);
  if (!status.gameFilesFound) {
    showMessage({ title: text.noGameFiles.title, message: text.noGameFiles.message, close: text.ok });
  } else if (!status.disclaimerAccepted) {
    askToReadDisclaimer();
  }
});
