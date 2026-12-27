/**
 * Does in the window what the linked AI asks, and sends back the answer or the refusal.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import { runTool } from "../../viewer/aiTools/allTools.ts";
import { api } from "../window/viewerApi.ts";
import { windowHost } from "./windowHost.ts";

/** Runs once, when the window opens. */
export function setUpAiLink(): void {
  api.onAiCommand(({ id, tool, input }) => {
    void runTool(windowHost, tool, input).then(
      (result) => api.aiAnswer({ id, ok: true, result }),
      (error: unknown) => api.aiAnswer({ id, ok: false, error: errorMessage(error) }),
    );
  });
}
