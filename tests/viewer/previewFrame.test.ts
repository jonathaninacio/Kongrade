/**
 * The frame that cuts the preview of a mod out of a picture.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { frameHeight, largestFrame, movedFrame, PREVIEW_HEIGHT, PREVIEW_WIDTH, resizedFrame } from "../../editor/viewer/screen/previewFrame.ts";

const PICTURE = { width: 1100, height: 1000 };

test("the first frame is the largest one, in the middle", () => {
  assert.deepEqual(largestFrame(PICTURE), { x: 0, y: (1000 - 616) / 2, width: 1100 });
  assert.deepEqual(largestFrame({ width: PREVIEW_WIDTH * 4, height: PREVIEW_HEIGHT }), { x: PREVIEW_WIDTH * 1.5, y: 0, width: PREVIEW_WIDTH });
});

test("the frame moves with the mouse and stays in the picture", () => {
  const frame = { x: 100, y: 100, width: 275 };
  assert.deepEqual(movedFrame(frame, 50, -30, PICTURE), { x: 150, y: 70, width: 275 });
  assert.deepEqual(movedFrame(frame, -500, 5000, PICTURE), { x: 0, y: 1000 - 154, width: 275 });
});

test("the corner changes the size of the frame, which keeps its shape and its top left corner", () => {
  const frame = { x: 100, y: 100, width: 275 };
  const larger = resizedFrame(frame, 275, 0, PICTURE);
  assert.deepEqual(larger, { x: 100, y: 100, width: 550 });
  assert.equal(frameHeight(larger.width), 308);
  // It stops at the side of the picture, and it never becomes too small to see.
  assert.equal(resizedFrame(frame, 5000, 5000, PICTURE).width, 1000);
  assert.equal(resizedFrame(frame, -5000, -5000, PICTURE).width, 40);
});
