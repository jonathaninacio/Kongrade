/**
 * What both apps' windows may reach: the files of their own page, and what the page made itself. The editor and the
 * patcher need no connection, so their pages can never load from, send to or be led to another computer, whatever a mod
 * holds. Nor can they read any other file of this computer, save a file by themselves, or use what a page may ask for
 * (camera, microphone, place, notifications…).
 *
 * The pages have addresses of their own, "app://kongrade/<file of the project>", answered here. They are never opened as
 * files ("file://"): Electron would let such a page read every file of this computer.
 */

import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

const SCHEME = "app";
const HOST = "kongrade";

/** Declared before the app is ready (Electron's `registerSchemesAsPrivileged`): our addresses follow a web page's rules. */
export const PAGE_SCHEME = { scheme: SCHEME, privileges: { standard: true, secure: true } };

/** The address of an app's page. */
export function pageAddress(app: "editor" | "patcher"): string {
  return `${SCHEME}://${HOST}/${app}/renderer/index.html`;
}

/** The folders an app's page is made of. */
export function pageFolders(projectRoot: string, app: "editor" | "patcher"): string[] {
  return [join(projectRoot, app, "renderer"), join(projectRoot, "ui"), join(projectRoot, "build"), join(projectRoot, "node_modules", "three")];
}

/** The same file whatever the case of its name (Windows). */
function comparable(path: string): string {
  return process.platform === "win32" ? resolve(path).toLowerCase() : resolve(path);
}

/** The file of the project one of our addresses names, or null: another address, or a name written to mislead. */
export function fileOfAddress(address: string, projectRoot: string): string | null {
  try {
    const url = new URL(address);
    // The address is already cleaned of its ".."; "%2f" and "%5c" (separators in disguise) would bring them back.
    if (url.protocol !== `${SCHEME}:` || url.host !== HOST || /%(?:2f|5c)/i.test(url.pathname)) {
      return null;
    }
    const path = decodeURIComponent(url.pathname);
    // ":" names a drive or a file's hidden part (Windows).
    return /[\\:\0]/.test(path) ? null : join(projectRoot, path);
  } catch {
    return null;
  }
}

/** The file of `folders` an address names, or null. */
function pageFile(address: string, projectRoot: string, folders: readonly string[]): string | null {
  const file = fileOfAddress(address, projectRoot);
  return file !== null && folders.some((folder) => comparable(file).startsWith(comparable(folder) + sep)) ? file : null;
}

/** Whether a page may load an address: a file of `folders`, or data the page made. */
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

/** Answers a page's request for one of its files. */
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

/** The parts of Electron's session used here (the core imports no package). */
interface PageSession {
  setPermissionRequestHandler(handler: (contents: unknown, permission: unknown, done: (granted: boolean) => void) => void): void;
  setPermissionCheckHandler(handler: () => boolean): void;
  on(event: "will-download", listener: (event: { preventDefault(): void }) => void): unknown;
  readonly protocol: { handle(scheme: string, handler: (request: { readonly url: string }) => Promise<Response>): void };
  readonly webRequest: { onBeforeRequest(listener: (request: { readonly url: string }, done: (answer: { cancel: boolean }) => void) => void): void };
}

/** Gives a window's session its page's own files, and closes it to all the rest. */
export function keepLocal(session: PageSession, projectRoot: string, app: "editor" | "patcher"): void {
  const folders = pageFolders(projectRoot, app);
  session.protocol.handle(SCHEME, (request) => answerPage(request.url, projectRoot, folders));
  session.setPermissionRequestHandler((_contents, _permission, done) => done(false));
  session.setPermissionCheckHandler(() => false);
  session.on("will-download", (event) => event.preventDefault());
  session.webRequest.onBeforeRequest((request, done) => done({ cancel: !isOwnAddress(request.url, projectRoot, folders) }));
}

/** An address without the place in the page it leads to ("#…"). */
function withoutMark(address: string): string {
  return address.replace(/#.*$/s, "");
}

/** A request of a page to its app (Electron's IpcMainInvokeEvent). */
interface PageRequest {
  readonly senderFrame: { readonly url: string; readonly parent: unknown } | null;
}

/**
 * How an app answers its page's requests (`ipcMain.handle`): only those of its own page, `page`. Whatever else a window
 * could ever come to show, or a frame inside the page, gets nothing.
 */
export function ownPageRequests<Request extends PageRequest>(
  ipc: { handle(channel: string, listener: (request: Request, ...given: unknown[]) => unknown): void },
  page: string,
): (channel: string, listener: (request: Request, ...given: unknown[]) => unknown) => void {
  return (channel, listener) =>
    ipc.handle(channel, (request, ...given) => {
      const frame = request.senderFrame;
      if (frame === null || frame.parent !== null || withoutMark(frame.url) !== page) {
        throw new Error("This request does not come from the app's own page.");
      }
      return listener(request, ...given);
    });
}
