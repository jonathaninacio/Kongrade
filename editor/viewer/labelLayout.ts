/**
 * The floating labels of the view (box numbers, terrain tool icons): how each one looks from where the camera is, and
 * where it goes on the screen.
 *
 *   - Appearance (`labelAppearance`): a label is full size near the camera, smaller farther away, then a small coloured
 *     square ("dot") however far it is. Dots stay on their element and may overlap; only labels are placed.
 *   - Placement (`placeLabels`): labels never overlap, so that each one can always be clicked. Each label wants a place
 *     (next to the element it stands for); the first ones get it (the ones nearest to the middle of the view), the next
 *     ones slide outward, along the line from the middle of the view through their wanted place, to the first free
 *     place. So a label always moves the same way: zooming (which stretches the picture from its middle) keeps every
 *     label on the same side of its neighbours. A label that finds no free place on its line is not shown.
 */

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** A label that wants a place: the point it wants to be centred on, and its size on screen. */
export interface WantedLabel extends ScreenPoint {
  readonly width: number;
  readonly height: number;
}

/**
 * The screen area where labels may go, the rectangles inside it that they must avoid (floating windows), and the point
 * labels move away from (the middle of the view when not given).
 */
export interface ScreenArea {
  readonly width: number;
  readonly height: number;
  readonly blocked?: readonly ScreenRectangle[];
  readonly center?: ScreenPoint;
}

export interface ScreenRectangle {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** How a label looks: a label at some scale, or a dot. */
export type LabelAppearance = { readonly kind: "label"; readonly scale: number } | { readonly kind: "dot" };

/**
 * Distances from the camera, in map units (a stratum is several hundred units across): up to FULL_SIZE_UNTIL a label is
 * full size; it then shrinks to SMALLEST_SCALE at DOT_FROM, then becomes a dot, however far it is. The distance is the
 * real one (not relative to the zoom): zooming out makes the labels smaller.
 */
const FULL_SIZE_UNTIL = 120;
const DOT_FROM = 350;
const SMALLEST_SCALE = 0.55;
/** How a label looks at `distance` from the camera (in map units). */
export function labelAppearance(distance: number): LabelAppearance {
  if (distance >= DOT_FROM) {
    return { kind: "dot" };
  }
  const shrink = Math.min(1, Math.max(0, (distance - FULL_SIZE_UNTIL) / (DOT_FROM - FULL_SIZE_UNTIL)));
  return { kind: "label", scale: 1 - shrink * (1 - SMALLEST_SCALE) };
}

/** Labels (full or smaller) shown at most at once: the nearest ones. Dots are not counted: they are all shown. */
export const MAX_SHOWN_LABELS = 60;

/** Space kept between two labels, in pixels. */
const GAP = 3;
/** How many places, one after the other along its line, a label tries. */
const MAX_STEPS = 12;

interface PlacedRectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Gives each label (in priority order: the first ones keep their wanted place) the top-left corner of its place, or
 * null when it cannot be shown without overlapping another one, a blocked rectangle, or leaving the area.
 */
export function placeLabels(wanted: readonly WantedLabel[], area: ScreenArea): (ScreenPoint | null)[] {
  const placed: PlacedRectangle[] = [];
  const blocked = area.blocked ?? [];
  const free = (x: number, y: number, width: number, height: number): boolean =>
    x >= 0 &&
    y >= 0 &&
    x + width <= area.width &&
    y + height <= area.height &&
    blocked.every((rectangle) => x + width <= rectangle.left || x >= rectangle.right || y + height <= rectangle.top || y >= rectangle.bottom) &&
    placed.every(
      (other) => x + width + GAP <= other.x || other.x + other.width + GAP <= x || y + height + GAP <= other.y || other.y + other.height + GAP <= y,
    );
  const center = area.center ?? { x: area.width / 2, y: area.height / 2 };
  return wanted.map(({ x: wantedX, y: wantedY, width, height }) => {
    // The way out: from the middle of the view through the wanted place (straight up for a label right in the middle).
    const outX = wantedX - center.x;
    const outY = wantedY - center.y;
    const length = Math.hypot(outX, outY);
    const directionX = length < 1e-6 ? 0 : outX / length;
    const directionY = length < 1e-6 ? -1 : outY / length;
    // One step moves the label by its own size along the way out (its width sideways, its height up or down).
    const scale = Math.min(
      directionX === 0 ? Infinity : (width + GAP) / Math.abs(directionX),
      directionY === 0 ? Infinity : (height + GAP) / Math.abs(directionY),
    );
    for (let step = 0; step <= MAX_STEPS; step++) {
      const x = Math.round(wantedX - width / 2 + directionX * scale * step);
      const y = Math.round(wantedY - height / 2 + directionY * scale * step);
      if (free(x, y, width, height)) {
        placed.push({ x, y, width, height });
        return { x, y };
      }
    }
    return null;
  });
}
