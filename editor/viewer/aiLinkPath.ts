/**
 * Where the editor's open window waits for the AI's MCP server (editor/viewer/aiLinkTypes.ts): a named pipe on Windows,
 * a socket file in the temporary folder elsewhere. Local only: nothing leaves the PC.
 */

import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";

export function aiLinkPath(platform: NodeJS.Platform = process.platform): string {
  // For checks by developers: BNZ_VIEWER_AI_LINK=<name> links a second editor and its own server, apart from the user's.
  const name = process.env["BNZ_VIEWER_AI_LINK"] ?? "";
  const user = (name === "" ? userInfo().username : name).replace(/[^0-9A-Za-z_-]/g, "_");
  return platform === "win32" ? `\\\\.\\pipe\\kongrade-editor-ai-${user}` : join(tmpdir(), `kongrade-editor-ai-${user}.sock`);
}
