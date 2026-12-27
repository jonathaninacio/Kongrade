/**
 * What the windows of the two apps can reach: the files of their own page, and what the page made itself.
 *
 * The editor and the patcher need no connection. So their pages can never load something from another computer, or send
 * something to it, whatever a mod holds. They cannot read another file of this computer or save a file by themselves.
 * They cannot use the camera, the microphone, the place of the user or the notifications. The editor can only hold the
 * mouse.
 *
 * The addresses of the pages are "app://kongrade/<file of the project>", and this file answers them. ⚠️ A page is never
 * opened as a file ("file://"), because Electron would let it read every file of this computer.
 */

import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

const SCHEME = "app";
const HOST = "kongrade";

/**
 * Electron must know this before the app is ready (`registerSchemesAsPrivileged`). Our addresses then follow the rules
 * of a web page.
 */
export const PAGE_SCHEME = { scheme: SCHEME, privileges: { standard: true, secure: true } };

/** The address of an app's page. */
export function pageAddress(app: "editor" | "patcher"): string {
  return `${SCHEME}://${HOST}/${app}/renderer/index.html`;
}

/** The folders an app's page is made of. */
export function pageFolders(projectRoot: string, app: "editor" | "patcher"): string[] {
  return [join(projectRoot, app, "renderer"), join(projectRoot, "ui"), join(projectRoot, "build"), join(projectRoot, "node_modules", "three")];
}

/** Windows ignores the capitals of a name, so two spellings can be the same file. */
function comparable(path: string): string {
  return process.platform === "win32" ? resolve(path).toLowerCase() : resolve(path);
}

/**
 * The file of the project that an address names. Null: the address is not one of ours, or its name is written to
 * mislead.
 */
function fileOfAddress(address: string, projectRoot: string): string | null {
  try {
    const url = new URL(address);
    // The address has no ".." any more. But "%2f" and "%5c" are hidden separators, and they would bring some back.
    if (url.protocol !== `${SCHEME}:` || url.host !== HOST || /%(?:2f|5c)/i.test(url.pathname)) {
      return null;
    }
    const path = decodeURIComponent(url.pathname);
    // On Windows, ":" names a drive, or a hidden part of a file.
    return /[\\:\0]/.test(path) ? null : join(projectRoot, path);
  } catch {
    return null;
  }
}

/** The file that an address names, when it is in one of `folders`. Null when it is not. */
function pageFile(address: string, projectRoot: string, folders: readonly string[]): string | null {
  const file = fileOfAddress(address, projectRoot);
  return file !== null && folders.some((folder) => comparable(file).startsWith(comparable(folder) + sep)) ? file : null;
}

/** A page can load a file of `folders`, or what it made itself. */
export function isOwnAddress(address: string, projectRoot: string, folders: readonly string[]): boolean {
  return pageFile(address, projectRoot, folders) !== null || /^(?:data|blob|devtools):/i.test(address);
}

/** The kinds of files a page is made of. */
const FILE_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

/** Answers a page that asks for one of its files. */
async function answerPage(address: string, projectRoot: string, folders: readonly string[]): Promise<Response> {
  const file = pageFile(address, projectRoot, folders);
  const type = file === null ? undefined : FILE_TYPES[extname(file).toLowerCase()];
  if (file === null || type === undefined) {
    return new Response(null, { status: 403 });
  }
  try {
    return new Response(new Uint8Array(await readFile(file)), { headers: { "content-type": type, "x-content-type-options": "nosniff" } });
  } catch {
    return new Response(null, { status: 404 });
  }
}

/** What this file uses of a session of Electron. The core imports no package, so it describes them itself. */
interface PageSession {
  setPermissionRequestHandler(handler: (contents: unknown, permission: unknown, done: (granted: boolean) => void) => void): void;
  setPermissionCheckHandler(handler: () => boolean): void;
  on(event: "will-download", listener: (event: { preventDefault(): void }) => void): unknown;
  readonly protocol: { handle(scheme: string, handler: (request: { readonly url: string }) => Promise<Response>): void };
  readonly webRequest: { onBeforeRequest(listener: (request: { readonly url: string }, done: (answer: { cancel: boolean }) => void) => void): void };
}

/**
 * What a page can use of the computer. The first person view of the editor holds the mouse: without this right, the
 * mouse could not turn the view. Every other right is refused.
 */
function isAllowed(permission: unknown, app: "editor" | "patcher"): boolean {
  return app === "editor" && permission === "pointerLock";
}

/** Lets a window read the files of its own page, and nothing else. */
export function keepLocal(session: PageSession, projectRoot: string, app: "editor" | "patcher"): void {
  const folders = pageFolders(projectRoot, app);
  session.protocol.handle(SCHEME, (request) => answerPage(request.url, projectRoot, folders));
  session.setPermissionRequestHandler((_contents, permission, done) => done(isAllowed(permission, app)));
  session.setPermissionCheckHandler(() => false);
  session.on("will-download", (event) => event.preventDefault());
  session.webRequest.onBeforeRequest((request, done) => done({ cancel: !isOwnAddress(request.url, projectRoot, folders) }));
}
