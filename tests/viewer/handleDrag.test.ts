/**
 * The scale and rotate handles follow the mouse: either arrow of an axis pulled away from the middle makes the element
 * bigger, the stretch never flips, and going round the middle turns the element on and on (never stuck at 180°), as
 * sliding along a ring seen edge on does.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SCALE_MINIMUM,
  SCALE_PIXELS_PER_DOUBLE,
  stretchArrow,
  stretched,
  stretchFactor,
  turnAlong,
  turnFurther,
  turnStart,
  TURN_DEAD_ZONE,
  type TurnDrag,
} from "../../editor/viewer/handleDrag.ts";

const MIDDLE = { x: 400, y: 300 };
/** A point along an axis that shows going right on screen. */
const RIGHTWARD = { x: 500, y: 300 };

function near(actual: number, expected: number, message?: string): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ""} ${actual} is not ${expected}`);
}

test("either arrow of an axis, pulled away from the middle, makes the element bigger; pushed toward it, smaller", () => {
  const rightEnd = { x: 450, y: 300 };
  const leftEnd = { x: 350, y: 300 };
  const rightArrow = stretchArrow(MIDDLE, RIGHTWARD, rightEnd);
  const leftArrow = stretchArrow(MIDDLE, RIGHTWARD, leftEnd);
  assert.ok(rightArrow !== null && leftArrow !== null);
  near(rightArrow.x, 1, "right arrow points right");
  near(leftArrow.x, -1, "left arrow points left");
  near(rightArrow.y, 0, "along the axis");
  near(leftArrow.y, 0, "along the axis");
  near(stretchFactor(rightEnd, { x: rightEnd.x + SCALE_PIXELS_PER_DOUBLE, y: 300 }, rightArrow), 2, "right arrow pulled right");
  near(stretchFactor(leftEnd, { x: leftEnd.x - SCALE_PIXELS_PER_DOUBLE, y: 300 }, leftArrow), 2, "left arrow pulled left");
  near(stretchFactor(leftEnd, { x: leftEnd.x + SCALE_PIXELS_PER_DOUBLE, y: 300 }, leftArrow), 0.5, "left arrow pushed toward the middle");
  near(stretchFactor(rightEnd, { x: rightEnd.x - SCALE_PIXELS_PER_DOUBLE, y: 300 }, rightArrow), 0.5, "right arrow pushed toward the middle");
});

test("the arrow follows its axis on screen, and only the move along it counts", () => {
  // The axis shows going up and right (pixels: y downward).
  const along = { x: 460, y: 240 };
  const grab = { x: 430, y: 270 };
  const arrow = stretchArrow(MIDDLE, along, grab);
  assert.ok(arrow !== null);
  near(arrow.x, Math.SQRT1_2);
  near(arrow.y, -Math.SQRT1_2);
  const step = SCALE_PIXELS_PER_DOUBLE * Math.SQRT1_2;
  near(stretchFactor(grab, { x: grab.x + step, y: grab.y - step }, arrow), 2, "along the arrow");
  near(stretchFactor(grab, { x: grab.x + step, y: grab.y + step }, arrow), 1, "across it");
  // The other end of that axis (down and left of the middle) grows when pulled down and left.
  const otherEnd = { x: 370, y: 330 };
  near(stretchFactor(otherEnd, { x: otherEnd.x - step, y: otherEnd.y + step }, stretchArrow(MIDDLE, along, otherEnd)), 2);
});

test("an axis seen end on has no arrow, and the middle cube grows to the right or up", () => {
  assert.equal(stretchArrow(MIDDLE, { x: 400.1, y: 300.1 }, { x: 420, y: 300 }), null);
  const start = { x: 400, y: 300 };
  near(stretchFactor(start, { x: 400 + SCALE_PIXELS_PER_DOUBLE, y: 300 }, null), 2, "right");
  near(stretchFactor(start, { x: 400, y: 300 - SCALE_PIXELS_PER_DOUBLE }, null), 2, "up");
  near(stretchFactor(start, { x: 400 - SCALE_PIXELS_PER_DOUBLE, y: 300 }, null), 0.5, "left");
  near(stretchFactor(start, { x: 400, y: 300 + SCALE_PIXELS_PER_DOUBLE }, null), 0.5, "down");
});

test("a stretch keeps its sign and never goes below its minimum, so it never flips", () => {
  near(stretched(2, 3), 6);
  near(stretched(-2, 3), -6);
  near(stretched(2, 1e-6), SCALE_MINIMUM);
  near(stretched(-2, 1e-6), -SCALE_MINIMUM);
  near(stretched(0, 5), SCALE_MINIMUM);
});

/** The turn after the mouse went round the middle `turns` times (counterclockwise on screen when positive). */
function goneRound(turns: number, radius = 80, steps = 72): TurnDrag {
  const grab = { x: MIDDLE.x + radius, y: MIDDLE.y };
  let turn = turnStart(MIDDLE, grab);
  const count = Math.round(Math.abs(turns) * steps);
  for (let index = 1; index <= count; index++) {
    const angle = Math.sign(turns) * (index / steps) * 2 * Math.PI;
    turn = turnFurther(turn, { x: MIDDLE.x + radius * Math.cos(angle), y: MIDDLE.y - radius * Math.sin(angle) });
  }
  return turn;
}

test("going round the middle turns on and on: never stuck at 180°", () => {
  near(goneRound(0.25).total, Math.PI / 2, "a quarter");
  near(goneRound(0.5).total, Math.PI, "a half");
  near(goneRound(0.75).total, (3 * Math.PI) / 2, "past 180°");
  near(goneRound(1).total, 2 * Math.PI, "a full turn");
  near(goneRound(2.5).total, 5 * Math.PI, "two turns and a half");
  near(goneRound(-1).total, -2 * Math.PI, "clockwise: the other way");
});

test("a turn starts where the ring is grabbed, goes back when the mouse does, and skips the middle", () => {
  const grab = { x: 480, y: 300 };
  const start = turnStart(MIDDLE, grab);
  assert.equal(start.total, 0);
  near(turnFurther(start, grab).total, 0, "no jump when grabbed");
  const up = turnFurther(start, { x: 400, y: 220 });
  near(up.total, Math.PI / 2);
  near(turnFurther(up, grab).total, 0, "back where it started");
  // Too close to the middle the angle is not read; the count goes on from the last angle read.
  const atMiddle = turnFurther(up, { x: MIDDLE.x + TURN_DEAD_ZONE / 2, y: MIDDLE.y });
  assert.deepEqual(atMiddle, up);
  // Grabbed at the middle: the first angle read only starts the count.
  const fromMiddle = turnFurther(turnStart(MIDDLE, MIDDLE), { x: 400, y: 220 });
  near(fromMiddle.total, 0);
  near(turnFurther(fromMiddle, { x: 320, y: 300 }).total, Math.PI / 2);
});

test("a ring seen edge on turns as the mouse slides along it: the grabbed point follows, on and on", () => {
  const radius = 80;
  const tangent = { x: 1, y: 0 };
  const grab = { x: 410, y: 300 };
  near(turnAlong(grab, grab, tangent, radius), 0, "no jump when grabbed");
  near(turnAlong(grab, { x: grab.x + (Math.PI / 2) * radius, y: 300 }, tangent, radius), Math.PI / 2, "a quarter of the ring's length");
  near(turnAlong(grab, { x: grab.x + 2 * Math.PI * radius, y: 300 }, tangent, radius), 2 * Math.PI, "a full turn, not stuck");
  near(turnAlong(grab, { x: grab.x - Math.PI * radius, y: 300 }, tangent, radius), -Math.PI, "the other way");
  near(turnAlong(grab, { x: grab.x, y: 400 }, tangent, radius), 0, "across the ring: no turn");
});
