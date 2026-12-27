/** The links between the editor and the AI apps of the user, for "AI assistant" in the Parameters. */

import { AI_APPS, type AiApp, type AiAppLinkState, type AiAppsView } from "../../viewer/aiLink/aiAppTypes.ts";
import { claudeCodeCommand, claudeCodeSettings, linkClaudeCode, unlinkClaudeCode } from "./claudeCode.ts";
import { claudeDesktopSettings, linkClaudeDesktop, unlinkClaudeDesktop } from "./claudeDesktop.ts";
import { linkStateIn, SERVER_NAME, type ServerStart } from "./editorEntry.ts";
import type { UserPlaces } from "./userPlaces.ts";

export function aiAppsView(places: UserPlaces, start: ServerStart): AiAppsView {
  return {
    apps: AI_APPS.map((app) => ({ app, state: linkState(app, places, start) })),
    settings: `"${SERVER_NAME}": ${JSON.stringify(start, null, 2)}`,
  };
}

function linkState(app: AiApp, places: UserPlaces, start: ServerStart): AiAppLinkState {
  const isClaudeDesktop = app === "claudeDesktop";
  const settingsFile = isClaudeDesktop ? claudeDesktopSettings(places) : claudeCodeSettings(places);
  const isFound = isClaudeDesktop || claudeCodeCommand(places) !== null;
  return settingsFile === null || !isFound ? "absent" : linkStateIn(settingsFile, start);
}

/** Links an app to the editor, or unlinks it when `start` is null. It throws a sentence for the user when it cannot. */
export async function changeAiAppLink(app: AiApp, places: UserPlaces, start: ServerStart | null, env: NodeJS.ProcessEnv): Promise<void> {
  if (app === "claudeDesktop") {
    changeClaudeDesktop(places, start);
  } else {
    await changeClaudeCode(places, start, env);
  }
}

function changeClaudeDesktop(places: UserPlaces, start: ServerStart | null): void {
  const file = claudeDesktopSettings(places);
  if (file === null) {
    throw new Error("Claude desktop was not found on this computer.");
  }
  if (start === null) {
    unlinkClaudeDesktop(file);
  } else {
    linkClaudeDesktop(file, start);
  }
}

async function changeClaudeCode(places: UserPlaces, start: ServerStart | null, env: NodeJS.ProcessEnv): Promise<void> {
  const command = claudeCodeCommand(places);
  if (command === null) {
    throw new Error("Claude Code was not found on this computer.");
  }
  await (start === null ? unlinkClaudeCode(command, places, env) : linkClaudeCode(command, start, env));
}
