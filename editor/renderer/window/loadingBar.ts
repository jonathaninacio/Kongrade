/**
 * The loading bar of the status bar: how much of a map, or of a preview, is ready.
 * The bar slides back and forth while the main program reads the map. Then it counts the pieces of work of the load:
 * terrain, models, sinkholes. The textures are not counted, because they load later, when they are needed.
 * A new load starts the bar again. The work of an older load no longer counts.
 */

import { hideOutsideSublayer } from "../map/loadedSublayer.ts";
import { mapState } from "../map/mapState.ts";
import { showViewButtons } from "./actions.ts";
import { element } from "./pageElements.ts";
import { api } from "./viewerApi.ts";
import { windowState } from "./windowState.ts";

const loadProgressElement = element("load-progress", HTMLElement);
const loadProgressFill = loadProgressElement.querySelector<HTMLElement>(".fill");
const loadProgressPercent = loadProgressElement.querySelector<HTMLElement>(".percent");
const loadProgress = { number: 0, total: 0, done: 0 };

/** The map is whole once all the work of its load is done. The button "Risk it" can then show. */
export function checkLoadComplete(number: number): void {
  if (
    !windowState.sceneComplete &&
    number === mapState.loadNumber &&
    number === windowState.loadCounted &&
    number === loadProgress.number &&
    loadProgress.done >= loadProgress.total
  ) {
    windowState.sceneComplete = true;
    showViewButtons();
  }
}

/** `share` goes from 0 to 1. Null: nothing can be counted yet, so the bar slides back and forth. */
function showProgressBar(share: number | null): void {
  loadProgressElement.hidden = false;
  loadProgressElement.classList.toggle("waiting", share === null);
  if (loadProgressFill !== null) {
    loadProgressFill.style.width = share === null ? "" : `${Math.round(share * 100)}%`;
  }
  if (loadProgressPercent !== null) {
    loadProgressPercent.textContent = share === null ? "" : `${Math.round(share * 100)} %`;
  }
}

function showLoadProgress(): void {
  const waiting = loadProgress.total === 0;
  showProgressBar(waiting ? null : Math.min(1, loadProgress.done / loadProgress.total));
  if (!waiting && loadProgress.done >= loadProgress.total) {
    loadProgressElement.hidden = windowState.bakeShare === null;
    if (windowState.bakeShare !== null) {
      showProgressBar(windowState.bakeShare);
    }
  }
}

/** Whether a map is loading. Its bar then has priority over the others. */
function mapLoading(): boolean {
  return loadProgress.number !== -1 && (loadProgress.total === 0 || loadProgress.done < loadProgress.total);
}

/** Shows how much of a bake is done, from 0 to 1. Null: no bake is running. A map that is loading keeps the bar. */
export function showBakeProgress(share: number | null): void {
  windowState.bakeShare = share;
  if (mapLoading()) {
    return;
  }
  if (share === null) {
    loadProgressElement.hidden = true;
  } else {
    showProgressBar(share);
  }
}

export function startLoadProgress(number: number): void {
  loadProgress.number = number;
  loadProgress.total = 0;
  loadProgress.done = 0;
  showLoadProgress();
}

/** Adds `count` pieces of work to the load `number`. */
export function addLoadWork(number: number, count: number): void {
  if (number === loadProgress.number && count > 0) {
    loadProgress.total += count;
    showLoadProgress();
  }
}

/** A piece of work of the load `number` is done. */
export function finishLoadWork(number: number): void {
  if (number === loadProgress.number) {
    loadProgress.done += 1;
    showLoadProgress();
    if (loadProgress.done >= loadProgress.total) {
      hideOutsideSublayer();
    }
  }
  checkLoadComplete(number);
}

/** Counts a piece of work. It is done when `work` ends, also when it fails. */
export function trackLoadWork(number: number, work: Promise<void>): void {
  addLoadWork(number, 1);
  void work.finally(() => finishLoadWork(number));
}

export function stopLoadProgress(): void {
  loadProgress.number = -1;
  // A bake that is not finished keeps the bar.
  if (windowState.bakeShare !== null) {
    showProgressBar(windowState.bakeShare);
  } else {
    loadProgressElement.hidden = true;
  }
}

/** Runs once, when the window opens. */
export function setUpLoadingBar(): void {
  api.onBakeProgress((share) => {
    if (windowState.bakeShare !== null) {
      showBakeProgress(share);
    }
  });
}
