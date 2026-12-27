/**
 * The lists opened by the buttons of the menu: one at a time.
 */

import { mapPopover, scenarioPopover, sublayerPopover } from "./pageElements.ts";

export const viewPopovers = [mapPopover, scenarioPopover, sublayerPopover];

export function closeViewPopovers(except: HTMLElement | null = null): void {
  for (const popover of viewPopovers) {
    if (popover !== except) {
      popover.hidden = true;
    }
  }
}
