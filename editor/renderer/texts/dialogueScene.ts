/**
 * What the player sees after a conversation: a Camera of the mod, while the scripts of the character play.
 *
 * The Camera card of these scripts shows the same setting, so changing one also changes the other.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { onScreenSeconds, type SceneShot } from "../../viewer/blocks/cameras/sceneShot.ts";
import { scriptsOfTalk, talkSeconds } from "../../viewer/scripts/sceneOfScript.ts";
import { withDialogueScene } from "../../viewer/texts/dialogue/npcDialogue.ts";
import { modState } from "../create/modState.ts";
import { mutedText } from "../properties/controls.ts";
import { cameraMenu, comesBackForm } from "../properties/sceneShotForm.ts";
import { scriptLine } from "../properties/usedBy.ts";
import { text } from "../strings.ts";
import { changeDialogue } from "./elementTexts.ts";

export function sceneBlock(id: string, shot: SceneShot): HTMLElement {
  const mod = modState.modDocument;
  const change = (next: SceneShot): void => changeDialogue(id, (dialogue) => withDialogueScene(dialogue, next));
  const scripts = mod === null ? [] : scriptsOfTalk(mod, id);
  const plays = makeElement("div");
  plays.append(...(scripts.length === 0 ? [mutedText(text.dialogue.playsNothing)] : scripts.map(scriptLine)));
  const fields = makeElement("div", "", "dialogue-scene");
  fields.append(
    makeElement("span", text.sceneShot.camera, "muted"),
    cameraMenu(mod, shot, "dialogue-language", (camera) => change({ ...shot, camera })),
    makeElement("span", text.sceneShot.back, "muted"),
    comesBackForm(shot, mod === null ? null : onScreenSeconds(shot, talkSeconds(mod, id)), change),
    makeElement("span", text.dialogue.plays, "muted"),
    plays,
  );
  const block = makeElement("div", "", "dialogue-line");
  block.append(makeElement("h3", text.dialogue.scene), fields);
  return block;
}
