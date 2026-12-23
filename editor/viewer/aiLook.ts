/**
 * The AI looks at the mod and goes from one environment to another (the tools should let the AI do all that): what the tools look_at and go_to are asked for, checked, and where the picture is taken
 * from. Plain functions on plain data: the window (editor/renderer/viewer.ts `runAiCommand`) draws and goes.
 */

import { groupOf, idsOf, vectorOf } from "./aiCommands.ts";
import { EDIT_MODES, ENVIRONMENTS, type EditMode, type Environment } from "./editModes.ts";
import { groupMembers, type ModDocument, type Vec3 } from "./modDocument.ts";

/** How many pictures one look gives at most (one for each turn asked). */
export const MOST_LOOKS = 4;
/** The highest and lowest a look comes from, in degrees: straight above, a view has no top. */
const STEEPEST = 85;
const DEFAULT_HEIGHT = 20;
/** The nearest and farthest a picture is taken from, in metres. */
export const LOOK_DISTANCES: readonly [number, number] = [2, 3000];

export interface AskedLook {
  /** What is looked at, as the answer names it. */
  readonly of: string;
  /** The elements looked at; none for a point. */
  readonly ids: readonly string[];
  readonly at: Vec3 | null;
  readonly turns: readonly number[];
  readonly height: number;
  /** Null: as near as shows the whole of it. */
  readonly distance: number | null;
  /** Whether the user's own view goes there too, as a double-click in the Element list. */
  readonly moveView: boolean;
}

function numberWithin(value: unknown, what: string, [low, high]: readonly [number, number]): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < low || value > high) {
    throw new Error(`${what} must be a number from ${low} to ${high}.`);
  }
  return value;
}

/** What look_at was asked for: elements, a group or a point of the mod, and from where. */
export function askedLook(document: ModDocument, input: Readonly<Record<string, unknown>>): AskedLook {
  const { ids, group, at, turns = [0], height = DEFAULT_HEIGHT, distance, moveView = false } = input;
  if ([ids, group, at].filter((given) => given !== undefined).length !== 1) {
    throw new Error("Give ids (elements), group (a group's name) or at (a point), one of the three.");
  }
  if (!Array.isArray(turns) || turns.length === 0 || turns.length > MOST_LOOKS) {
    throw new Error(`turns must be a list of 1 to ${MOST_LOOKS} turns, in degrees.`);
  }
  if (typeof moveView !== "boolean") {
    throw new Error("moveView must be true or false.");
  }
  const from = {
    turns: turns.map((turn) => numberWithin(turn, "Each turn", [-360, 360])),
    height: numberWithin(height, "height", [-STEEPEST, STEEPEST]),
    distance: distance === undefined ? null : numberWithin(distance, "distance", LOOK_DISTANCES),
    moveView,
  };
  if (at !== undefined) {
    const point = vectorOf(at, "at");
    return { of: point.join(", "), ids: [], at: point, ...from };
  }
  if (group !== undefined) {
    const name = groupOf(document, group);
    return { of: name, ids: groupMembers(document, name), at: null, ...from };
  }
  const chosen = idsOf(document, ids);
  return { of: chosen.join(", "), ids: chosen, at: null, ...from };
}

/** Where a picture of `center` is taken from: turn 0 stands on its +Z side, 90 on its +X side; height is above it. */
export function lookFrom(center: Vec3, turn: number, height: number, distance: number): Vec3 {
  const [around, above] = [(turn * Math.PI) / 180, (height * Math.PI) / 180];
  const away = distance * Math.cos(above);
  return [center[0] + away * Math.sin(around), center[1] + distance * Math.sin(above), center[2] + away * Math.cos(around)];
}

/** How far a ball of this radius fits a view of this angle (top to bottom, degrees), a little room left around it. */
export function framingDistance(radius: number, fovy: number): number {
  const [nearest, farthest] = LOOK_DISTANCES;
  return Math.min(farthest, Math.max(nearest, (radius * 1.1) / Math.sin((fovy * Math.PI) / 360)));
}

/** Where go_to was asked to go: an environment of the menu, a mode of the view's bar, the game's textures shown or not. */
export function askedPlace(input: Readonly<Record<string, unknown>>): { readonly environment: Environment | null; readonly mode: EditMode | null; readonly render: boolean | null } {
  const { environment, mode, render = null } = input;
  if (environment === undefined && mode === undefined && render === null) {
    throw new Error("Give environment, mode or render.");
  }
  if (render !== null && typeof render !== "boolean") {
    throw new Error("render must be true or false.");
  }
  const place = environment === undefined ? null : ENVIRONMENTS.find((one) => one === environment);
  if (place === undefined) {
    throw new Error(`environment must be one of ${ENVIRONMENTS.join(", ")}.`);
  }
  const chosen = mode === undefined ? null : EDIT_MODES.find((one) => one === mode);
  if (chosen === undefined) {
    throw new Error(`mode must be one of ${EDIT_MODES.join(", ")}.`);
  }
  return { environment: place, mode: chosen, render };
}
