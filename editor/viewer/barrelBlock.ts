/**
 * The catalogue's Barrel (DESIGN.md, "Barrel"): a barrel that shoots DK to a landing point its author places. The barrel and its landing are a pair, as a
 * RecycleVoxel's boxes A and B: the placement is the barrel, `barrel.landing` the point DK lands on (in the mod's frame,
 * as the placement's position). The barrel always faces its landing (its turn around the vertical, never another) and is
 * never stretched. Its other settings are its shot's: the arc's height, fast, a straight line, slow at the top. The game's
 * cameras of a shot are not offered: away from their own place they were wrong from start to end.
 *
 * It shoots to a place, to another barrel or to an element (`to`): its landing is then that
 * barrel's place, or a point of the element, and follows it (`withBarrelsFollowing`). A barrel that shoots into the next
 * one makes a chain. Once DK is inside, it waits for the player, as the game's, or shoots by itself (`itself`).
 * A base only starts a chain, and never shoots by itself (tried in game): in the game's maps none of
 * the 51 barrels with a base does, and DK who flies to one lands beside its barrel, on the base. DK leaves a barrel along its
 * axis: the one on a base leans at its landing, 45° at most, and shoots straight (`flightOf`; curves looked wrong there).
 *
 * It stands on its base, which DK climbs on to start it, or is the barrel alone (`alone`), floating where its author puts it, which DK jumps into.
 *
 * At export it is a copy of the Lagoon's cannon, or of a barrel the game has without a base (core/bnzon/cannonRecipe.ts, the return cannon's recipe validated in
 * game), the landing an offset from the barrel, the settings its target's fields (editor/viewer/modExport.ts).
 */

import { LAGOON_CANNON } from "../../core/bnzon/cannonRecipe.ts";
import { dataNumber } from "../../core/formats/numbers.ts";
import { pointFrom, pointOn } from "./groupTransform.ts";
import type { ModDocument, ModPlacement, Vec3 } from "./modDocument.ts";

export const BARREL_KEY = "builtin:Barrel";
export const BARREL_NAME = "Barrel";
/** The model of the barrel alone (its base's is the return cannon's). */
export const LONE_BARREL_MODEL = "CannonBarrel";

/** What a barrel shoots to besides a place: another barrel, or a point of an element (in the element's own frame). */
export type BarrelTarget = { readonly kind: "barrel"; readonly id: string } | { readonly kind: "element"; readonly id: string; readonly point: Vec3 };

/** A barrel's shot. */
export interface BarrelShot {
  /** Where DK lands, in the mod's frame (kept on what it shoots to by `withBarrelsFollowing`). */
  readonly landing: Vec3;
  /** How high the arc goes above the higher of its two ends, in metres (the game's `ParabolaHeight`). */
  readonly arcHeight: number;
  /** The game's `IsFast`. */
  readonly fast: boolean;
  /** A straight line: the game's `IsDirect`. */
  readonly straight: boolean;
  /** DK slows down at the top (the game's `IsFukan`); absent: not. */
  readonly slow?: boolean;
  /** The barrel alone, without its base; absent: with its base. */
  readonly alone?: true;
  /** What it shoots to; absent: the place `landing`. */
  readonly to?: BarrelTarget;
  /** It shoots by itself once DK is inside (the game's `IsShootNoWait`; the barrel alone only); absent: it waits for the player. */
  readonly itself?: true;
}

/** What the move tool moves on a barrel: the barrel itself, or its landing (the Properties' "Barrel / Landing"). */
export type BarrelPart = "barrel" | "landing";

/** The arc's height, in metres: the game's barrels use 5 to 60. */
export const BARREL_ARC_LIMITS: readonly [number, number] = [0, 200];
/** A new barrel's arc: the Lagoon cannon's (the return cannon's, proven in game). */
export const DEFAULT_ARC_HEIGHT = 5;
/** A new barrel's landing: this far in front of it (along +Z, where it faces at first). */
export const LANDING_AHEAD = 30;

/** The arc written with a straight shot, in metres, which the game does not use: its own barrels'. */
export const FLAT_ARC_HEIGHT = 5;

/**
 * How the game flies an arc (seen in game: arcs of 10, 40 and 100 m over 150 m, one of 100 m over
 * 186 m): DK climbs in a curve whose top is almost over the landing, this far along the way, then goes down to it in a
 * straight line, a little slanted. The share is read off a drawing, not measured. To a landing farther
 * below the barrel than its arc is high, DK goes straight (arcs of 5 and 40 m over 226 m, 63 m down).
 */
export const ARC_TOP_ALONG = 0.94;

/** How far above its base a barrel floats, in metres (its base is the placement's place). */
export const BARREL_ABOVE_BASE = LAGOON_CANNON.barrelAbove;
/**
 * How far from straight up a barrel with a base leans at most, in degrees: seen in game at 32° and 45° (2026-12-23). Lying
 * down (102°, 34 m away), DK touched the ground halfway.
 */
export const BASE_LEAN_LIMIT = 45;
/** How far above its barrel a barrel with a base shoots at least, in metres. */
const BASE_SHOT_RISE = 5;
/** A landing this little too low for a barrel with a base is left where it is, in metres. */
const LOW_LANDING_SLACK = 0.05;

/** A shot's line: where it lands, its arc, and whether it is straight. */
export type ShotLine = Pick<BarrelShot, "landing" | "arcHeight" | "straight">;

/**
 * What the game is told to do for a shot: its arc's height, and whether it is its direct shot (`IsDirect`). A straight line
 * is direct however far: in game on 2026-12-23, 122, 150, 212 and 300 m along the ground. (There was a limit of 38 m, after a
 * shot of 250 m that let DK fall halfway: that was the barrel with a base, which stood upright then.)
 */
export function gameShotOf(shot: ShotLine): { readonly arcHeight: number; readonly direct: boolean } {
  return { arcHeight: shot.straight ? FLAT_ARC_HEIGHT : shot.arcHeight, direct: shot.straight };
}

export function isBarrel(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === BARREL_KEY;
}

/** A barrel's shot (one saved without it: the new barrel's, its landing in front of it). */
export function barrelOf(placement: Pick<ModPlacement, "position" | "barrel">): BarrelShot {
  return placement.barrel ?? newShot(placement.position);
}

/** A barrel's shot as DK flies it: where from, its line, and how far the barrel leans from straight up (degrees). */
export interface BarrelFlight extends ShotLine {
  readonly from: Vec3;
  readonly lean: number;
}

/**
 * The flight of a barrel. Alone, it turns to its landing by itself: its shot, as its author set it. With its base, it leans
 * at its landing and shoots straight, `BASE_LEAN_LIMIT` from straight up at most: a landing too low for that is raised over
 * its place (what the author chose stays in the shot: the barrel alone, or nearer, lands there again).
 */
export function flightOf(placement: Pick<ModPlacement, "position" | "barrel">): BarrelFlight {
  const { landing, arcHeight, straight, alone } = barrelOf(placement);
  const [x, y, z] = placement.position;
  if (alone === true) {
    return { from: [x, y, z], landing, arcHeight, straight, lean: 0 };
  }
  const from: Vec3 = [x, dataNumber(y + BARREL_ABOVE_BASE), z];
  const along = Math.hypot(landing[0] - x, landing[2] - z);
  const lowest = dataNumber(from[1] + lowestRise(along));
  const height = landing[1] >= lowest - LOW_LANDING_SLACK ? landing[1] : lowest;
  return { from, landing: [landing[0], height, landing[2]], arcHeight: FLAT_ARC_HEIGHT, straight: true, lean: (Math.atan2(along, height - from[1]) * 180) / Math.PI };
}

/** How far above its barrel a barrel with a base shoots at least, to a landing `along` metres away along the ground. */
function lowestRise(along: number): number {
  return Math.max(BASE_SHOT_RISE, along / Math.tan((BASE_LEAN_LIMIT * Math.PI) / 180));
}

/** Whether a barrel shoots right at `point`: a barrel alone, anywhere; with its base, only high enough above it. */
export function shootsRightAt(placement: Pick<ModPlacement, "position" | "barrel">, point: Vec3): boolean {
  return flightOf({ position: placement.position, barrel: { ...barrelOf(placement), landing: point } }).landing[1] === point[1];
}

function newShot(at: Vec3): BarrelShot {
  return { landing: [at[0], at[1], at[2] + LANDING_AHEAD], arcHeight: DEFAULT_ARC_HEIGHT, fast: false, straight: false };
}

/** The first "Barrel n" no barrel of the document is named yet: "Next barrel" lists them by name. */
export function nextBarrelName(document: Pick<ModDocument, "placements">): string {
  const used = new Set(document.placements.filter(isBarrel).map((placement) => placement.label));
  let number = 1;
  while (used.has(`${BARREL_NAME} ${number}`)) {
    number++;
  }
  return `${BARREL_NAME} ${number}`;
}

/** A new barrel standing on `at`, its landing in front of it. */
export function newBarrel(at: Vec3): Omit<ModPlacement, "id" | "pinned"> {
  return { assetKey: BARREL_KEY, label: BARREL_NAME, position: at, rotation: [0, 0, 0], scale: [1, 1, 1], barrel: newShot(at) };
}

/**
 * The turn around the vertical (degrees, 0 to 360) of something at `position` facing `landing`: its +Z towards it, as the
 * game's Rotate Y turns it. Straight above or below it: `previous`.
 */
export function facingOf(position: Vec3, landing: Vec3, previous: number): number {
  const dx = landing[0] - position[0];
  const dz = landing[2] - position[2];
  if (Math.hypot(dx, dz) < 1e-3) {
    return previous;
  }
  const degrees = (Math.atan2(dx, dz) * 180) / Math.PI;
  return ((degrees % 360) + 360) % 360;
}

/** A barrel turned to face its landing, unstretched (anything else is given back as it is). */
export function aimedBarrel<P extends ModPlacement>(placement: P): P {
  if (!isBarrel(placement)) {
    return placement;
  }
  const facing = facingOf(placement.position, barrelOf(placement).landing, placement.rotation[1]);
  return { ...placement, rotation: [0, facing, 0], scale: [1, 1, 1] };
}

/** A barrel's shot with its base (it then waits for the player), or the barrel alone. */
export function withAlone(shot: BarrelShot, alone: boolean): BarrelShot {
  const { alone: _, itself, ...rest } = shot;
  return alone ? { ...rest, alone: true, ...(itself === true ? { itself } : {}) } : rest;
}

/** A barrel's shot that shoots by itself (the barrel alone only), or waits for the player. */
export function withItself(shot: BarrelShot, itself: boolean): BarrelShot {
  const { itself: _, ...rest } = shot;
  return itself && shot.alone === true ? { ...rest, itself: true } : rest;
}

/** A barrel's shot to another barrel, to a point of an element, or (null) to a place: where it lands now. */
export function withTarget(shot: BarrelShot, to: BarrelTarget | null): BarrelShot {
  const { to: _, ...rest } = shot;
  return to === null ? rest : { ...rest, to };
}

/** The document with a barrel shooting to `point` (in the mod's frame) of the element `element`, wherever that goes. */
export function withBarrelToElement(document: ModDocument, id: string, element: Pick<ModPlacement, "id" | "position" | "rotation" | "scale">, point: Vec3): ModDocument {
  const barrel = document.placements.find((placement) => placement.id === id);
  if (barrel === undefined || !isBarrel(barrel)) {
    return document;
  }
  const kept = { kind: "element", id: element.id, point: pointFrom(element, point) } as const;
  return withBarrel(document, id, { ...withTarget(barrelOf(barrel), kept), landing: point });
}

/** The barrel `id` shoots into, or null. */
function nextOf(placements: ReadonlyMap<string, ModPlacement>, id: string): string | null {
  const to = placements.get(id)?.barrel?.to;
  return to?.kind === "barrel" ? to.id : null;
}

/** Whether a chain started at `from` comes to `to` (a loop already there ends the search). */
function chainReaches(placements: ReadonlyMap<string, ModPlacement>, from: string, to: string): boolean {
  const seen = new Set<string>();
  for (let id: string | null = from; id !== null && !seen.has(id); id = nextOf(placements, id)) {
    if (id === to) {
      return true;
    }
    seen.add(id);
  }
  return false;
}

/** Whether a barrel can shoot into `target`: a barrel without a base (on a base, DK lands and has to start it himself). */
function takesDkIn(target: ModPlacement): boolean {
  return isBarrel(target) && barrelOf(target).alone === true;
}

/**
 * The barrels a barrel can shoot into: all the others without a base, but those whose chain comes back to it (the game
 * keeps each next barrel inside the one before it: a loop has no end) and, from a base, those it cannot shoot right at
 * (the one it shoots into already stays in the list, wherever it was moved).
 */
export function nextBarrels(document: ModDocument, id: string): ModPlacement[] {
  const placements = new Map(document.placements.map((placement) => [placement.id, placement]));
  const from = placements.get(id);
  const inReach = (target: ModPlacement): boolean => from === undefined || nextOf(placements, id) === target.id || shootsRightAt(from, target.position);
  return document.placements.filter((placement) => takesDkIn(placement) && !chainReaches(placements, placement.id, id) && inReach(placement));
}

/** The barrels in the order the patch makes them: each after the one it shoots into, which it then holds. */
export function lastOfChainFirst<P extends Pick<ModPlacement, "id" | "barrel">>(barrels: readonly P[]): P[] {
  const byId = new Map(barrels.map((barrel) => [barrel.id, barrel]));
  const ordered = new Set<P>();
  const add = (barrel: P, chain: ReadonlySet<string>): void => {
    const to = barrel.barrel?.to;
    const next = to?.kind === "barrel" && !chain.has(to.id) ? byId.get(to.id) : undefined;
    if (next !== undefined && !ordered.has(next)) {
      add(next, new Set([...chain, next.id]));
    }
    ordered.add(barrel);
  };
  for (const barrel of barrels) {
    add(barrel, new Set([barrel.id]));
  }
  return [...ordered];
}

/**
 * The document with each barrel's landing on what it shoots to, wherever that was moved, turned or stretched. A barrel
 * whose target is gone (deleted, or now on a base), or whose chain would come back to it, shoots to the place where it
 * landed. A barrel already right stays the same object, and so does the document (the history compares them).
 */
export function withBarrelsFollowing(document: ModDocument): ModDocument {
  if (!document.placements.some((placement) => placement.barrel?.to !== undefined)) {
    return document;
  }
  const placements = new Map(document.placements.map((placement) => [placement.id, placement]));
  let changed = false;
  for (const { id } of document.placements) {
    const placement = placements.get(id);
    const shot = placement?.barrel;
    const to = shot?.to;
    if (placement === undefined || shot === undefined || to === undefined) {
      continue;
    }
    const target = placements.get(to.id);
    let next: BarrelShot;
    if (target === undefined || (to.kind === "barrel" ? !takesDkIn(target) || chainReaches(placements, to.id, id) : isBarrel(target))) {
      next = withTarget(shot, null);
    } else {
      const [x, y, z] = to.kind === "barrel" ? target.position : pointOn(target, to.point);
      const landing: Vec3 = [dataNumber(x), dataNumber(y), dataNumber(z)];
      if (landing.every((axis, index) => axis === shot.landing[index])) {
        continue;
      }
      next = { ...shot, landing };
    }
    placements.set(id, aimedBarrel({ ...placement, barrel: next }));
    changed = true;
  }
  return changed ? { ...document, placements: document.placements.map((placement) => placements.get(placement.id) ?? placement) } : document;
}

/** The document with a barrel's shot changed (by its id; anything else changes nothing), the barrel facing its landing. */
export function withBarrel(document: ModDocument, id: string, shot: BarrelShot): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => (placement.id === id && isBarrel(placement) ? aimedBarrel({ ...placement, barrel: shot }) : placement)),
  };
}

/**
 * The document with a barrel or its landing moved to `position` (the other stays), the barrel facing its landing. A
 * landing put somewhere by hand is a place: the barrel no longer follows a barrel or an element.
 */
export function withBarrelPartMoved(document: ModDocument, id: string, part: BarrelPart, position: Vec3): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id || !isBarrel(placement)) {
        return placement;
      }
      return aimedBarrel(part === "barrel" ? { ...placement, position } : { ...placement, barrel: { ...withTarget(barrelOf(placement), null), landing: position } });
    }),
  };
}

/** How far a barrel shoots: its horizontal distance to its landing, and how much higher the landing is (below: negative). */
export function barrelReach(placement: Pick<ModPlacement, "position" | "barrel">): { readonly distance: number; readonly rise: number } {
  const { landing } = flightOf(placement);
  const { position } = placement;
  return { distance: Math.hypot(landing[0] - position[0], landing[2] - position[2]), rise: landing[1] - position[1] };
}

/** The distance written on a shot's tag, in metres: along the ground, or its height when it goes straight up or down. */
export function shotLength(from: Vec3, landing: Vec3): number {
  const along = Math.hypot(landing[0] - from[0], landing[2] - from[2]);
  return along < 1 ? Math.abs(landing[1] - from[1]) : along;
}

/**
 * The shot's line, from the barrel to its landing, as `count` + 1 points: a straight line, or the game's arc: a curve up to
 * its top, the arc height above the higher end, almost over the landing (`ARC_TOP_ALONG`), then a straight line down.
 */
export function shotPoints(position: Vec3, shot: ShotLine, count = 48): Vec3[] {
  const [x0, y0, z0] = position;
  const [x1, y1, z1] = shot.landing;
  const { top, curved } = arcOf(position, shot);
  const down = curved ? Math.max(1, Math.round(count / 8)) : 0;
  const points: Vec3[] = [];
  for (let step = 0; step <= count; step++) {
    // The curve's points, then those of the way down (the arc's top is one of them).
    const climb = curved ? Math.min(1, step / (count - down)) : 0;
    const drop = curved ? Math.max(0, step - (count - down)) / down : 0;
    const t = curved ? ARC_TOP_ALONG * climb + (1 - ARC_TOP_ALONG) * drop : step / count;
    const y = !curved ? y0 + (y1 - y0) * t : drop > 0 ? top + (y1 - top) * drop : top - (top - y0) * (1 - climb) ** 2;
    points.push([x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t]);
  }
  // Its ends exactly at the barrel and at its landing (rounding).
  points[0] = [x0, y0, z0];
  points[points.length - 1] = [x1, y1, z1];
  return points;
}

/** The arc of a shot: its top's height, and whether it is curved (never to a landing farther below than the arc is high). */
function arcOf(position: Vec3, shot: ShotLine): { top: number; curved: boolean } {
  const y0 = position[1];
  const y1 = shot.landing[1];
  const { arcHeight, direct } = gameShotOf(shot);
  const top = Math.max(y0, y1) + (direct ? 0 : Math.max(0, arcHeight));
  return { top, curved: !direct && 2 * top - y0 - y1 > 1e-6 && y0 - y1 <= arcHeight };
}

/** Whether DK flies a shot in a curve, or straight: each has its colour. */
export function isCurvedShot(position: Vec3, shot: ShotLine): boolean {
  return arcOf(position, shot).curved;
}

/** The shot's highest point (its arc's top; a straight line's middle), where its distance tag goes. */
export function shotTop(position: Vec3, shot: ShotLine): Vec3 {
  const { top, curved } = arcOf(position, shot);
  const along = curved ? ARC_TOP_ALONG : 0.5;
  const at = (axis: 0 | 1 | 2): number => position[axis] + (shot.landing[axis] - position[axis]) * along;
  return [at(0), curved ? top : at(1), at(2)];
}

/** A barrel's shot from a session file. */
export function readBarrel(value: unknown, where: string): BarrelShot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${where} must be an object.`);
  }
  const record = value as Record<string, unknown>;
  const landing = record["landing"];
  if (!Array.isArray(landing) || landing.length !== 3 || !landing.every((axis) => typeof axis === "number" && Number.isFinite(axis))) {
    throw new Error(`${where}.landing must be [x, y, z] (metres).`);
  }
  const arcHeight = record["arcHeight"];
  const [low, high] = BARREL_ARC_LIMITS;
  if (typeof arcHeight !== "number" || !Number.isFinite(arcHeight) || arcHeight < low || arcHeight > high) {
    throw new Error(`${where}.arcHeight must be a number from ${low} to ${high} (metres).`);
  }
  // A session saved before 2026-12-23 also has "cameras": left out.
  const flag = (key: "fast" | "straight" | "slow" | "alone" | "itself"): boolean => {
    const read = record[key];
    if (typeof read !== "boolean") {
      throw new Error(`${where}.${key} must be true or false.`);
    }
    return read;
  };
  const shot: BarrelShot = {
    landing: [landing[0] as number, landing[1] as number, landing[2] as number],
    arcHeight,
    fast: flag("fast"),
    straight: flag("straight"),
    ...(record["slow"] !== undefined && flag("slow") ? { slow: true } : {}),
  };
  const whole = withItself(withAlone(shot, record["alone"] !== undefined && flag("alone")), record["itself"] !== undefined && flag("itself"));
  return record["to"] === undefined ? whole : withTarget(whole, readTarget(record["to"], `${where}.to`));
}

/** What a barrel shoots to, from a session file (whether it is there: `withBarrelsFollowing`). */
function readTarget(value: unknown, where: string): BarrelTarget {
  const { kind, id, point } = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  if (typeof id !== "string" || id === "") {
    throw new Error(`${where}.id must be the id of an element.`);
  }
  if (kind === "barrel") {
    return { kind, id };
  }
  if (kind !== "element") {
    throw new Error(`${where}.kind must be "barrel" or "element".`);
  }
  if (!Array.isArray(point) || point.length !== 3 || !point.every((axis) => typeof axis === "number" && Number.isFinite(axis))) {
    throw new Error(`${where}.point must be [x, y, z].`);
  }
  return { kind, id, point: [point[0] as number, point[1] as number, point[2] as number] };
}
