/**
 * All the tools of the AI, by subject.
 *
 * Each one is an action that the user can do in the window, with the same refusals: the AI has no power of its own. The
 * Parameters have no tool, so only the user turns the risky mode on.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import type { AiHost } from "./aiHost.ts";
import type { AiTool } from "./aiTool.ts";
import { BLOCK_TOOLS } from "./blockTools.ts";
import { CATALOGUE_TOOLS } from "./catalogueTools.ts";
import { ELEMENT_TOOLS } from "./elementTools.ts";
import { EXPORT_TOOLS } from "./exportTools.ts";
import { GAME_MAP_TOOLS } from "./gameMapTools.ts";
import { GROUP_TOOLS } from "./groupTools.ts";
import { MATERIAL_TOOLS } from "./materialTools.ts";
import { MOD_TOOLS } from "./modTools.ts";
import { REGION_TOOLS } from "./regionTools.ts";
import { SCRIPT_TOOLS } from "./scriptTools.ts";
import { SURROUNDINGS_TOOLS } from "./surroundingsTools.ts";
import { TEXT_TOOLS } from "./textTools.ts";
import { VIEW_TOOLS } from "./viewTools.ts";

export const AI_TOOLS: readonly AiTool[] = [
  ...MOD_TOOLS,
  ...CATALOGUE_TOOLS,
  ...VIEW_TOOLS,
  ...GAME_MAP_TOOLS,
  ...ELEMENT_TOOLS,
  ...GROUP_TOOLS,
  ...BLOCK_TOOLS,
  ...SURROUNDINGS_TOOLS,
  ...REGION_TOOLS,
  ...TEXT_TOOLS,
  ...SCRIPT_TOOLS,
  ...MATERIAL_TOOLS,
  ...EXPORT_TOOLS,
];

export function toolNamed(name: string): AiTool | undefined {
  return AI_TOOLS.find((tool) => tool.name === name);
}

/** Runs a tool by its name. Always waits for it, so that a refusal always comes the same way. */
export async function runTool(host: AiHost, name: string, input: JsonObject): Promise<JsonObject> {
  const tool = toolNamed(name);
  if (tool === undefined) {
    throw new Error(`The editor has no action ${name}.`);
  }
  return await tool.run(host, input);
}
