/**
 * The AI apps that the editor can link to in one click, and what the Parameters show of them.
 *
 * Only the apps that were tested are here. For another app, the user copies the settings.
 */

export const AI_APPS = ["claudeDesktop", "claudeCode"] as const;
export type AiApp = (typeof AI_APPS)[number];

/**
 * - "linked": the app starts the server of this editor;
 * - "elsewhere": the app starts the server of another copy of the editor, such as an older one;
 * - "found": the app is on this computer, but it is not linked;
 * - "absent": the app is not on this computer.
 */
export type AiAppLinkState = "linked" | "elsewhere" | "found" | "absent";

export interface AiAppView {
  readonly app: AiApp;
  readonly state: AiAppLinkState;
}

export interface AiAppsView {
  readonly apps: readonly AiAppView[];
  /** The text to paste in the settings of another AI app. */
  readonly settings: string;
}
