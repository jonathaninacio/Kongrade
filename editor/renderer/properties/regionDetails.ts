/**
 * The properties of a region: its name, its description, its To do list, its colour, its place, and what is inside it.
 */

import type { Placement } from "../../../core/geometry/affine.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type ElementInside, elementsInside } from "../../viewer/blocks/region/elementsInside.ts";
import {
  REGION_COLOR_NAMES,
  REGION_COLORS,
  regionOf,
  type RegionTask,
  withRegionColor,
  withRegionDescription,
  withRegionNamed,
} from "../../viewer/blocks/region/regionBlock.ts";
import {
  REGION_DESCRIPTION_MAX,
  REGION_NAME_MAX,
  REGION_REFUSALS,
  REGION_TASK_MAX,
  regionNameRefusal,
  type RegionRefusal,
} from "../../viewer/blocks/region/regionRefusals.ts";
import { withRegionTaskAdded, withRegionTaskDone, withRegionTaskRemoved } from "../../viewer/blocks/region/regionTasks.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../viewer/document/movePlacements.ts";
import { changeMod } from "../create/changeMod.ts";
import { focusCopy } from "../create/elementUnderMouse.ts";
import { isTunnel } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { selectCopy } from "../create/selectElement.ts";
import { copyKind } from "../lists/copyKind.ts";
import { inListOrder } from "../lists/modList.ts";
import { text } from "../strings.ts";
import { setModDocument } from "../window/actions.ts";
import { createDetails } from "../window/pageElements.ts";
import { colourSquares, factList, mutedText } from "./controls.ts";
import { captioned, fieldForm, keepingFocus, nameField, vectorFields } from "./fields.ts";

export function showRegionDetails(placement: ModPlacement): void {
  const words = text.region;
  const inside = elementsIn(placement);
  createDetails.append(
    mutedText(words.help),
    fieldForm(captioned(words.name, regionName(placement)), captioned(words.description, descriptionField(placement))),
    makeElement("h3", words.tasks),
    taskList(placement),
    newTaskField(placement),
    mutedText(tasksSummary(regionOf(placement).tasks)),
    makeElement("h3", words.colour),
    regionColours(placement),
    regionPlace(placement),
    mutedText(words.straight),
    makeElement("h3", words.inside),
    mutedText(words.insideCount(inside.length)),
    insideList(inside),
  );
}

/** Changes the region. A refused change turns the field red, and the help of the field says why. */
function changeRegion(change: (mod: ModDocument) => ModDocument | RegionRefusal, field: HTMLInputElement | HTMLTextAreaElement | null = null): void {
  if (modState.modDocument === null) {
    return;
  }
  const changed = change(modState.modDocument);
  if (typeof changed !== "string") {
    setModDocument(changed);
  } else if (field !== null) {
    field.classList.add("invalid");
    field.title = REGION_REFUSALS[changed];
  }
}

function regionName(placement: ModPlacement): HTMLInputElement {
  return nameField({
    id: "region-name",
    name: placement.label,
    longest: REGION_NAME_MAX,
    refusalOf: (typed) => {
      const refusal = regionNameRefusal(typed);
      return refusal === null ? null : REGION_REFUSALS[refusal];
    },
    rename: (typed) => changeRegion((mod) => withRegionNamed(mod, placement.id, typed)),
  });
}

/**
 * The description is kept when the user leaves the field, so that it is one step of Undo and not one for each letter.
 */
function descriptionField(placement: ModPlacement): HTMLTextAreaElement {
  const { description } = regionOf(placement);
  const field = makeElement("textarea");
  field.id = "region-description";
  field.rows = 4;
  field.maxLength = REGION_DESCRIPTION_MAX;
  field.value = description;
  field.addEventListener("change", () =>
    keepingFocus(() => {
      if (field.value !== description) {
        changeRegion((mod) => withRegionDescription(mod, placement.id, field.value), field);
      }
    }),
  );
  return field;
}

// ---------- The To do list ----------

function taskList(placement: ModPlacement): HTMLElement {
  const list = makeElement("ul", "", "todo-list");
  list.append(...regionOf(placement).tasks.map((task, index) => taskRow(placement, task, index)));
  return list;
}

/** A task: a box to tick, its text, and a cross that takes it away. */
function taskRow(placement: ModPlacement, task: RegionTask, index: number): HTMLElement {
  const words = text.region;
  const row = makeElement("li", "", task.done ? "todo-item done" : "todo-item");
  const box = makeElement("input");
  box.type = "checkbox";
  box.checked = task.done;
  box.setAttribute("aria-label", words.done);
  box.addEventListener("change", () => changeRegion((mod) => withRegionTaskDone(mod, placement.id, index, box.checked)));
  const remove = makeElement("button", "", "todo-remove");
  remove.append(icon("close", 12));
  remove.title = words.removeTask;
  remove.addEventListener("click", () => changeRegion((mod) => withRegionTaskRemoved(mod, placement.id, index)));
  row.append(box, makeElement("span", task.text, "todo-text"), remove);
  return row;
}

/** The field for a new task. Enter adds it to the list. */
function newTaskField(placement: ModPlacement): HTMLInputElement {
  const field = makeElement("input", "", "todo-add");
  field.type = "text";
  field.id = "region-task-add";
  field.maxLength = REGION_TASK_MAX;
  field.placeholder = text.region.addTask;
  field.addEventListener("input", () => field.classList.remove("invalid"));
  field.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") {
      return;
    }
    event.preventDefault();
    keepingFocus(() => {
      if (field.value.trim() !== "") {
        changeRegion((mod) => withRegionTaskAdded(mod, placement.id, field.value), field);
      }
    });
  });
  return field;
}

function tasksSummary(tasks: readonly RegionTask[]): string {
  const doneCount = tasks.filter((task) => task.done).length;
  return tasks.length === 0 ? text.region.noTask : text.region.tasksDone(doneCount, tasks.length);
}

// ---------- The region on the map ----------

function regionColours(placement: ModPlacement): HTMLElement {
  const colours = REGION_COLOR_NAMES.map((name) => ({ name, colour: REGION_COLORS[name], title: text.region.colours[name] }));
  return colourSquares(colours, regionOf(placement).color, (name) => changeMod((mod) => withRegionColor(mod, placement.id, name)));
}

/** Where the region is and how large it is, in metres. A region is never turned. */
function regionPlace(placement: ModPlacement): HTMLElement {
  const move = (change: Partial<Placement>): void => changeMod((mod) => withPlacementTransformed(mod, placement.id, change));
  return factList([
    [text.position, vectorFields(placement.position, (position) => move({ position }))],
    [text.region.size, vectorFields(placement.scale, (scale) => move({ scale }))],
  ]);
}

/** What is inside the region: the tunnels first, then the elements in the order of the list of Create. */
function elementsIn(region: ModPlacement): ElementInside[] {
  const mod = modState.modDocument;
  if (mod === null) {
    return [];
  }
  const places = new Map(inListOrder(mod, mod.placements).map((element, index) => [element.id, index]));
  const placeOf = ({ id }: ElementInside): number => places.get(id) ?? -1;
  return [...elementsInside(mod, region.id)].sort((first, second) => placeOf(first) - placeOf(second));
}

function insideList(inside: readonly ElementInside[]): HTMLElement {
  const list = makeElement("div", "", "region-inside");
  list.title = text.region.insideHelp;
  list.append(...inside.map(insideRow));
  return list;
}

/** An element inside the region. A click selects it, and a double click brings the view close to it. */
function insideRow({ id, name }: ElementInside): HTMLElement {
  const placement = modState.modDocument?.placements.find((candidate) => candidate.id === id);
  const row = makeElement("div", "", "list-row");
  row.append(
    makeElement("span", isTunnel(id) ? text.createInfo[id] : name, "row-name"),
    makeElement("span", placement === undefined ? text.tunnelKind : copyKind(placement), "element-kind"),
  );
  row.addEventListener("click", (event) => selectCopy(id, true, undefined, event.shiftKey));
  row.addEventListener("dblclick", () => focusCopy(id));
  return row;
}
