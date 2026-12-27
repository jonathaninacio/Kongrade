/**
 * The alert shown while the folder of the game is not known.
 */

import type { ViewerStatus } from "../../viewer/api/viewerApi.ts";
import { installPanel, installProblem } from "./pageElements.ts";

export function useStatus(status: ViewerStatus): boolean {
  const ready = status.installFolder !== null && status.problem === null && status.stages.length > 0;
  installPanel.hidden = ready;
  installProblem.textContent = status.problem ?? status.installFolder ?? "";
  return ready;
}
