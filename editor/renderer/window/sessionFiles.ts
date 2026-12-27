/**
 * New, Open and Save: the session file that keeps the work.
 */

import { withUsedModelsOnly } from "../../viewer/catalogue/models/modelsInMod.ts";
import { type EditorSession, sessionText } from "../../viewer/document/editorSession.ts";
import { withUsedAssetsOnly } from "../../viewer/document/modAssets.ts";
import type { ModKind } from "../../viewer/document/modDocument.ts";
import { newSublayer } from "../../viewer/document/newMod.ts";
import { readSession } from "../../viewer/document/read/readSession.ts";
import { modState } from "../create/modState.ts";
import { askNewMod } from "../dialogs/newModDialog.ts";
import { mapState } from "../map/mapState.ts";
import { loadViewMap, worldOf } from "../map/viewChoice.ts";
import { text } from "../strings.ts";
import { putCamera, setModDocument } from "./actions.ts";
import { cameraNow, cameras, frameMod } from "./environmentCameras.ts";
import { newSessionButton, openSessionButton, saveSessionButton, statusText } from "./pageElements.ts";
import { exportPage } from "./pages.ts";
import { errorText, flashSaved } from "./statusLine.ts";
import { api } from "./viewerApi.ts";
import { windowState } from "./windowState.ts";

function startMod(kind: ModKind): void {
  if (kind === "sublayer") {
    void api.forgetSession();
    setModDocument(newSublayer(), "load");
    frameMod();
    statusText.textContent = text.newSublayerMade;
  }
}

/** The whole session: the map of View, the mod of Create, and the camera of each one. */
export function sessionNow(): EditorSession {
  cameras[windowState.environment] = cameraNow();
  return {
    view: {
      map: mapState.current === null
        ? null
        : {
          stage: mapState.current.stage,
          key: worldOf(mapState.current.stage)?.key ?? mapState.openGameMap?.key ?? mapState.current.stage,
          scenario: mapState.current.scenario,
          sublayer: mapState.chosenSublayer,
        },
      camera: cameras.view,
    },
    // The mod only keeps the assets and the models that its copies use.
    create: { document: modState.modDocument === null ? null : withUsedModelsOnly(withUsedAssetsOnly(modState.modDocument)), camera: cameras.create },
  };
}

/** Opens a session: the mod and its camera in Create, then the map and its camera in View. */
function applySession(session: EditorSession): void {
  setModDocument(session.create.document, "load");
  cameras.create = session.create.camera;
  if (session.create.camera !== null && windowState.environment === "create") {
    putCamera(session.create.camera);
  } else if (windowState.environment === "create") {
    frameMod();
  }
  cameras.view = session.view.camera;
  const map = session.view.map;
  if (map === null) {
    return;
  }
  void loadViewMap(map, session.view.camera);
}

/** Runs once, when the window opens. */
export function setUpSessionFiles(): void {
  newSessionButton.addEventListener("click", () => askNewMod(startMod));
  saveSessionButton.addEventListener("click", (event) => {
    void api.saveSession(sessionText(sessionNow()), event.shiftKey).then(
      (saved) => {
        if (saved !== null) {
          flashSaved(saved.name);
        }
      },
      (error: unknown) => {
        statusText.textContent = text.sessionProblem(errorText(error));
      },
    );
  });
  openSessionButton.addEventListener("click", () => {
    void api.openSession().then(
      (opened) => {
        if (opened !== null) {
          applySession(readSession(sessionText(opened.session)));
          exportPage.refresh();
          statusText.textContent = text.sessionOpened(opened.name);
        }
      },
      (error: unknown) => {
        statusText.textContent = text.sessionProblem(errorText(error));
      },
    );
  });
}
