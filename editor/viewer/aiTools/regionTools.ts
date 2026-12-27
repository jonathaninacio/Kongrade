/**
 * The tools for the regions: the places of the map that the user named.
 */

import { withRegionChanged } from "../aiActions/changeRegion.ts";
import { regionElementsView } from "../aiActions/describe/regionView.ts";
import {
  type AiTool,
  changeElement,
  described,
  inputs,
  listOf,
  OTHERS_STAY,
  sentences,
  TEXT,
  WHOLE_NUMBER,
} from "./aiTool.ts";

export const REGION_TOOLS: readonly AiTool[] = [
  {
    name: "set_region",
    description: sentences(
      "Changes the Properties of a region (card builtin:Region).",
      "A region gives a name to a place of the map. It is only for building, and it is never exported.",
      OTHERS_STAY,
      "add_element places a region. transform_element moves it and gives it its size. A region cannot be turned.",
      "A region has a To do list. Its tasks are numbered from 0, as they were before this change.",
      "When you finish a task that the user asked you to do there, tick it.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        name: described(TEXT, "1 to 60 characters."),
        color: described(TEXT, "blue, teal, green, amber, red, pink, purple or slate."),
        description: described(TEXT, "Up to 2000 characters."),
        done: described(listOf(WHOLE_NUMBER), "The numbers of the tasks to tick."),
        undone: described(listOf(WHOLE_NUMBER), "The numbers of the tasks to untick."),
        removeTasks: described(listOf(WHOLE_NUMBER), "The numbers of the tasks to remove."),
        addTasks: described(listOf(TEXT), "New tasks, added at the end. Each has 1 to 300 characters. A region has 100 tasks at most."),
      },
      ["id"],
    ),
    run: (host, input) => changeElement(host, input, withRegionChanged(host.session.mod(), input["id"], input)),
  },
  {
    name: "list_region_elements",
    description: sentences(
      "Lists the elements of the mod that are in a region, with their id, their name and their card.",
      "An element is in a region when its place is inside the box of the region.",
      "The tunnels come first.",
    ),
    inputSchema: inputs({ id: described(TEXT, "The id of the region.") }, ["id"]),
    run: ({ session }, input) => regionElementsView(session.mod(), input["id"]),
  },
];
