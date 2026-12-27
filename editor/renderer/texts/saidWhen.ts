/**
 * When a character says its second line: once a script of the mod asks for it.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacement } from "../../viewer/document/placementList.ts";
import { SCRIPT_KEY, SCRIPT_NAME } from "../../viewer/scripts/scriptBlock.ts";
import { scriptDoing, scriptsActingOn } from "../../viewer/scripts/scriptTargets.ts";
import type { LineKey } from "../../viewer/texts/dialogue/dialogueLines.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { selectCopy } from "../create/selectElement.ts";
import { mutedText } from "../properties/controls.ts";
import { text } from "../strings.ts";
import { setMode } from "../window/actions.ts";
import { statusText } from "../window/pageElements.ts";

/** How far above its character a new Script block stands, in metres. */
const SCRIPT_ABOVE = 3;

/** The scripts that make the character say the line, or a button that adds one. */
export function saidWhen(placement: ModPlacement, key: LineKey): HTMLElement[] {
  if (key !== "TalkBalloon_SwitchOn" && key !== "TalkMessage_SwitchOn") {
    return [mutedText(text.dialogue.noScriptAction)];
  }
  const scripts = scriptsActingOn(modState.modDocument?.placements ?? [], placement.id, "nextLine");
  const row = makeElement("div", "", "dialogue-said-when");
  if (scripts.length > 0) {
    row.append(makeElement("span", text.dialogue.saidBy, "muted"), ...scripts.map(scriptLink));
  } else {
    row.append(makeElement("span", text.dialogue.notSaidYet, "muted"), addScriptButton(placement));
  }
  return [row];
}

function scriptLink(script: ModPlacement): HTMLElement {
  const link = makeElement("button", script.label, "link-button");
  link.type = "button";
  link.title = text.dialogue.openScript;
  link.addEventListener("click", () => openScript(script.id));
  return link;
}

/** Selects a Script block, in the mode that shows it. */
function openScript(id: string): void {
  setMode("action");
  selectCopy(id);
}

function addScriptButton(placement: ModPlacement): HTMLElement {
  const button = makeElement("button", text.dialogue.addScript);
  button.type = "button";
  button.title = text.dialogue.addScriptHelp;
  button.addEventListener("click", () => addScript(placement));
  return button;
}

/** Puts a Script block above the character. It already asks for the line: the user only has to say when. */
function addScript(placement: ModPlacement): void {
  const [x, y, z] = placement.position;
  changeMod((mod) =>
    withPlacement(mod, {
      assetKey: SCRIPT_KEY,
      label: `${SCRIPT_NAME} · ${placement.label}`,
      position: [x, y + SCRIPT_ABOVE, z],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      script: scriptDoing("nextLine", placement.id),
    }),
  );
  const added = modState.modDocument?.placements.at(-1);
  if (added !== undefined) {
    openScript(added.id);
    statusText.textContent = text.dialogue.scriptAdded(placement.label);
  }
}
