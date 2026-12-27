/**
 * Places on the screen, in pixels. `y` goes down.
 */

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface ScreenRectangle {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}
