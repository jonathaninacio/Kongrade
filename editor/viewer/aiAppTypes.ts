/**
 * The AI apps the editor links to in one click (Parameters, "AI assistant"; editor/ai/aiAppLinks.ts): what the window
 * shows of them. Only the apps tested on a real computer are offered (Claude desktop and Claude
 * Code); any other AI app gets the settings to copy.
 */

export const AI_APPS = ["claudeDesktop", "claudeCode"] as const;
export type AiApp = (typeof AI_APPS)[number];

/**
 * "linked": its settings start this copy of the editor's server; "elsewhere": they start another copy's (a former folder,
 * an earlier install), and Link takes its place; "found": on this computer, not linked; "absent": not found.
 */
export type AiAppLinkState = "linked" | "elsewhere" | "found" | "absent";

export interface AiAppView {
  readonly app: AiApp;
  readonly state: AiAppLinkState;
}

export interface AiAppsView {
  readonly apps: readonly AiAppView[];
  /** The entry to paste in another AI app's MCP servers, as text. */
  readonly settings: string;
}

export function isAiApp(value: unknown): value is AiApp {
  return typeof value === "string" && (AI_APPS as readonly string[]).includes(value);
}
