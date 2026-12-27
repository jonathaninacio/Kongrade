/**
 * The scripts and the characters that use an element, each with a button that opens it.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { usersOfCamera } from "../../viewer/scripts/sceneOfScript.ts";
import { isScriptBlock } from "../../viewer/scripts/scriptBlock.ts";
import { setCreateInfoTab } from "../create/createTabs.ts";
import { modState } from "../create/modState.ts";
import { selectCopy } from "../create/selectElement.ts";
import { text } from "../strings.ts";
import { setEnvironment } from "../window/actions.ts";
import { scriptPage } from "../window/pages.ts";
import { mutedText } from "./controls.ts";

/** The scripts and the conversations that show a Camera. */
export function cameraUsers(camera: ModPlacement): HTMLElement[] {
  const words = text.cameraBlock;
  const users = modState.modDocument === null ? [] : usersOfCamera(modState.modDocument, camera.id);
  const lines = users.map((user) => (isScriptBlock(user) ? scriptLine(user) : characterLine(user)));
  return [makeElement("h3", words.usedBy), ...(lines.length === 0 ? [mutedText(words.unused)] : lines)];
}

/** A script. Its button opens it in the Script environment, with its Camera card chosen. */
export function scriptLine(script: ModPlacement): HTMLElement {
  return userLine("script", script.label, text.dialogue.showScriptHelp, () => {
    setEnvironment("script");
    scriptPage.showCamera(script.id);
  });
}

/** A character that talks. Its button opens its Dialogue tab. */
function characterLine(character: ModPlacement): HTMLElement {
  return userLine("message", character.label, "", () => {
    selectCopy(character.id);
    setCreateInfoTab("dialogue");
  });
}

function userLine(picture: IconName, name: string, help: string, open: () => void): HTMLElement {
  const show = makeElement("button", text.cameraBlock.show);
  show.type = "button";
  show.title = help;
  show.addEventListener("click", open);
  const line = makeElement("div", "", "scene-script");
  line.append(icon(picture, 15), makeElement("span", name), show);
  return line;
}
