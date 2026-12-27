/**
 * The parts of the patcher's page that are always there. They are written in `index.html`.
 */

function element<T extends HTMLElement>(id: string, kind: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) {
    throw new Error(`The page has no ${kind.name} "${id}".`);
  }
  return found;
}

function partOf(parent: HTMLElement, className: string): HTMLElement {
  const found = parent.querySelector<HTMLElement>(`.${className}`);
  if (found === null) {
    throw new Error(`The page has no "${className}" in "${parent.id}".`);
  }
  return found;
}

export const appName = element("app-name", HTMLSpanElement);
export const versions = element("versions", HTMLSpanElement);
export const importButton = element("import-mod", HTMLButtonElement);
export const installButton = element("install", HTMLButtonElement);
export const parametersButton = element("parameters", HTMLButtonElement);
export const installNotice = element("install-notice", HTMLElement);
export const chainsPanel = element("chains", HTMLElement);
export const statusText = element("status-text", HTMLElement);

export const progressBar = element("install-progress", HTMLElement);
export const progressFill = partOf(progressBar, "fill");
export const progressPercent = partOf(progressBar, "percent");
export const progressTime = partOf(progressBar, "elapsed");
