/** The box of the select tool: the elements that a drag chooses. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { selectionAfterBox } from "../../editor/viewer/screen/selection.ts";
import { entirelyInside, isBoxDrag, rectangleBetween } from "../../editor/viewer/screen/selectionBox.ts";

test("the rectangle is the same whichever way the drag went", () => {
  const expected = { left: 10, top: 20, right: 110, bottom: 220 };
  assert.deepEqual(rectangleBetween({ x: 10, y: 20 }, { x: 110, y: 220 }), expected);
  assert.deepEqual(rectangleBetween({ x: 110, y: 220 }, { x: 10, y: 20 }), expected);
  assert.deepEqual(rectangleBetween({ x: 110, y: 20 }, { x: 10, y: 220 }), expected);
});

test("a press that barely moves is a click, not a box", () => {
  assert.equal(isBoxDrag({ x: 0, y: 0 }, { x: 3, y: 2 }), false);
  assert.equal(isBoxDrag({ x: 0, y: 0 }, { x: 4, y: 0 }), false);
  assert.equal(isBoxDrag({ x: 0, y: 0 }, { x: 5, y: 0 }), true);
});

test("only an element entirely inside the rectangle, and in front of the camera, is caught", () => {
  const rect = { left: 0, top: 0, right: 100, bottom: 100 };
  const corner = (x: number, y: number, inFront = true) => ({ x, y, inFront });
  assert.equal(entirelyInside([corner(10, 10), corner(90, 90)], rect), true);
  assert.equal(entirelyInside([corner(0, 0), corner(100, 100)], rect), true, "on the edge is inside");
  assert.equal(entirelyInside([corner(10, 10), corner(101, 90)], rect), false, "one corner out: not caught");
  assert.equal(entirelyInside([corner(10, 10), corner(50, 50, false)], rect), false, "a corner behind the camera: not caught");
  assert.equal(entirelyInside([], rect), false, "nothing drawn: not caught");
});

test("a box selects what it caught; with Shift, it joins the selection", () => {
  assert.deepEqual(selectionAfterBox(["a", "b"], ["c", "d"], false), ["c", "d"]);
  assert.deepEqual(selectionAfterBox(["a", "b"], [], false), [], "an empty box empties the selection");
  assert.deepEqual(selectionAfterBox(["a", "b"], ["b", "c"], true), ["a", "b", "c"], "what is in already stays in its place");
  assert.deepEqual(selectionAfterBox(["a"], [], true), ["a"]);
  assert.deepEqual(selectionAfterBox([], ["c", "c"], false), ["c"], "each once");
});
