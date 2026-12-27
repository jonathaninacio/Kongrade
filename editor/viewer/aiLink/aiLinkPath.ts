/**
 * Where the open window of the editor waits for the server of the AI: a named pipe on Windows, and a socket file on the
 * other systems. Both are only for the programs of this computer.
 */

import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";

/** For the developers: a name of its own for a second editor and its server, so that they leave the user's alone. */
const NAME_VARIABLE = "BNZ_VIEWER_AI_LINK";

export function aiLinkPath(platform: NodeJS.Platform = process.platform): string {
  const name = process.env[NAME_VARIABLE] || userInfo().username;
  const link = `kongrade-editor-ai-${name.replace(/[^0-9A-Za-z_-]/g, "_")}`;
  return platform === "win32" ? `\\\\.\\pipe\\${link}` : join(tmpdir(), `${link}.sock`);
}
