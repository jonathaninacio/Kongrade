/**
 * The AI assistant topic: the AI apps of this computer that can work in the editor, and the settings for any other one.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { AiAppsView } from "../../viewer/aiLink/aiAppTypes.ts";
import { text } from "../strings.ts";
import { requestErrorText } from "../window/requestError.ts";
import { settingHelp } from "./settingControls.ts";
import type { SettingsActions, ShownSettings } from "./settingsActions.ts";

/** How long the button says that the settings are copied, in milliseconds. */
const COPIED_TIME = 2000;

/** The apps are read when the topic opens, and again after each click. */
export function aiTopic({ actions }: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const list = makeElement("div", "", "ai-apps");
  const problem = makeElement("p", "", "ai-problem");
  problem.hidden = true;
  const settingsText = makeElement("code", "", "ai-settings-text");
  const show = (view: AiAppsView): void => {
    settingsText.textContent = view.settings;
    list.replaceChildren(...view.apps.map((app) => appRow(app, actions, problem, show)));
  };
  void actions.aiApps().then(show);
  const settings = makeElement("div", "", "ai-settings");
  settings.append(settingsText, copyButton(actions));
  return [
    makeElement("h3", words.aiLinkTitle),
    settingHelp(words.aiLinkHelp),
    list,
    problem,
    settingHelp(words.aiLinkNote),
    makeElement("h3", words.aiOtherTitle),
    settingHelp(words.aiOtherHelp),
    settings,
    settingHelp(words.aiRisky),
  ];
}

/** An app with its button: "Link" or "Unlink". An app that is not on this computer has no button. */
function appRow({ app, state }: AiAppsView["apps"][number], actions: SettingsActions, problem: HTMLElement, show: (view: AiAppsView) => void): HTMLElement {
  const words = text.settingsPage;
  const row = makeElement("div", "", `ai-app ${state}`);
  row.id = `ai-app-${app}`;
  row.append(makeElement("span", words.aiAppNames[app]), makeElement("span", words.aiStates[state], "ai-app-state"));
  if (state === "absent") {
    row.append(makeElement("span"));
    return row;
  }
  const button = makeElement("button", state === "linked" ? words.aiUnlink : words.aiLink);
  button.addEventListener("click", () => {
    button.disabled = true;
    problem.hidden = true;
    actions.linkAiApp(app, state !== "linked").then(show, (error: unknown) => {
      button.disabled = false;
      problem.textContent = requestErrorText(error);
      problem.hidden = false;
    });
  });
  row.append(button);
  return row;
}

function copyButton(actions: SettingsActions): HTMLElement {
  const { aiCopy, aiCopied } = text.settingsPage;
  const button = makeElement("button", "");
  const say = (words: string): void => button.replaceChildren(icon("copy", 16), document.createTextNode(` ${words}`));
  say(aiCopy);
  button.addEventListener("click", () => {
    void actions.copyAiSettings().then(() => {
      say(aiCopied);
      window.setTimeout(() => say(aiCopy), COPIED_TIME);
    });
  });
  return button;
}
