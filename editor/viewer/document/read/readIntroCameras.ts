/**
 * Reads the views of an intro camera or of a return camera.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, readNumber, threeNumbersIn, wholeNumberIn } from "../../../../core/formats/jsonReaders.ts";
import { numberWithin } from "../../blocks/blockSizes.ts";
import { cameraPlace } from "../../blocks/cameras/cameraAngles.ts";
import { INTRO_DURATION_LIMITS, type IntroCameras, type IntroKey } from "../../blocks/cameras/movingCameras.ts";

/** The farthest that a camera or its target can be from the element, in metres. */
const FARTHEST = 100_000;

export function readIntroCameras(value: JsonValue | undefined, where: string): IntroCameras {
  const { read } = fieldsOf(value, where);
  return { start: read("start", readView), end: read("end", readView), duration: read("duration", wholeNumberIn(INTRO_DURATION_LIMITS)) };
}

function readView(value: JsonValue | undefined, where: string): IntroKey {
  const { read } = fieldsOf(value, where, "an object { camera, target }");
  const readPlace = threeNumbersIn([-FARTHEST, FARTHEST]);
  return { camera: read("camera", readPlace), target: read("target", readPlace) };
}

/**
 * In the first sessions, the camera only came nearer or went away along a line. It is the same thing as two views with
 * the same angles.
 */
export function readOldIntroFraming(value: JsonValue | undefined, where: string): IntroCameras {
  const { read } = fieldsOf(value, where);
  const angles = { angleH: read("angleH", readNumber), angleV: read("angleV", readNumber) };
  const viewFrom = (distance: number): IntroKey => ({ camera: cameraPlace([0, 0, 0], angles, distance), target: [0, 0, 0] });
  return {
    start: viewFrom(read("startDistance", readNumber)),
    end: viewFrom(read("endDistance", readNumber)),
    duration: numberWithin(Math.round(read("duration", readNumber)), INTRO_DURATION_LIMITS),
  };
}
