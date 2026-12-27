/**
 * What the AI reads of a camera.
 */

import { roundTo, SHOWN_DECIMALS } from "../../../../core/formats/numbers.ts";
import { aimReach } from "../../blocks/cameras/cameraAngles.ts";
import { isCamera } from "../../blocks/cameras/cameraBlock.ts";
import { cameraViewAim, type CameraViewName, cameraViewsOf } from "../../blocks/cameras/cameraViews.ts";
import { introCamerasOf, isReturnCamera, showsIntroView } from "../../blocks/cameras/movingCameras.ts";
import type { ModDocument, ModPlacement } from "../../document/modDocument.ts";
import { usersOfCamera } from "../../scripts/sceneOfScript.ts";

/** Where a camera stands and what it looks at, in metres. */
export type AimView = {
  readonly position: readonly number[];
  readonly looksAt: readonly number[];
  readonly distance: number;
  /** In degrees. */
  readonly looksDown: number;
};

/** What a Camera of the mod shows, or the two views that the intro or return camera goes through. */
export type CameraView = Partial<AimView> & {
  /** Only for a Camera: the scripts and the conversations that show it. */
  readonly usedBy?: readonly { readonly id: string; readonly name: string }[];
  /** A return camera that shows the view of the intro has none of its own. */
  readonly start?: AimView;
  readonly end?: AimView;
  /** How long the camera goes from one view to the other, in steps of the game. */
  readonly duration?: number;
  /** Only for the return camera. */
  readonly sameAsIntro?: boolean;
};

export function cameraView(document: ModDocument, placement: ModPlacement): CameraView {
  if (isCamera(placement)) {
    return { ...aimView(placement, "shot"), usedBy: usersOfCamera(document, placement.id).map(({ id, label }) => ({ id, name: label })) };
  }
  const views = cameraViewsOf(placement).flatMap((view) => {
    const aim = aimView(placement, view);
    return aim === undefined ? [] : [[view, aim] as const];
  });
  return {
    ...(isReturnCamera(placement) ? { sameAsIntro: showsIntroView(placement) } : {}),
    ...Object.fromEntries(views),
    ...(views.length === 0 ? {} : { duration: introCamerasOf(placement).duration }),
  };
}

function aimView(placement: ModPlacement, view: CameraViewName): AimView | undefined {
  const aim = cameraViewAim(placement, view);
  if (aim === undefined) {
    return undefined;
  }
  const { distance, down } = aimReach(aim);
  return { position: aim.camera.map(shown), looksAt: aim.lookAt.map(shown), distance: shown(distance), looksDown: roundTo(down, 0) };
}

function shown(metres: number): number {
  return roundTo(metres, SHOWN_DECIMALS);
}
