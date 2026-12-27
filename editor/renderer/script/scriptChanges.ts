/**
 * Changes the scripts of the mod. Each change is one step of Create's history.
 */

import type { SceneShot } from "../../viewer/blocks/cameras/sceneShot.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { withScript } from "../../viewer/document/placementSettings.ts";
import { withScriptKeepingCamera, withShotOfScript } from "../../viewer/scripts/sceneOfScript.ts";
import { scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { shownLanes } from "../../viewer/scripts/scriptLanes.ts";
import type { Script, ScriptLanes, ScriptRule } from "../../viewer/scripts/scriptTypes.ts";
import { placementOf, type ScriptPlane } from "./scriptPlane.ts";

/**
 * Changes the lanes of a script. A script of the form "steps" becomes "lanes". `extra` changes the rest of the mod in
 * the same step of the history.
 */
export function changeLanes(
  page: ScriptPlane,
  block: string,
  change: (lanes: ScriptLanes) => ScriptLanes,
  extra: (document: ModDocument) => ModDocument = (document) => document,
): void {
  const document = page.parts.document();
  const placement = placementOf(page, block);
  if (document === null || placement === undefined) {
    return;
  }
  const script = scriptOf(placement);
  const lanes = shownLanes(script);
  if (lanes === null) {
    return;
  }
  page.parts.changeDocument(extra(withScriptKeepingCamera(document, block, { ...script, form: "lanes", lanes: change(lanes) })));
}

export function changeScript(page: ScriptPlane, block: string, next: Partial<Script>): void {
  const document = page.parts.document();
  const placement = placementOf(page, block);
  if (document !== null && placement !== undefined) {
    page.parts.changeDocument(withScript(document, block, { ...scriptOf(placement), ...next }));
  }
}

/** Changes the rules of a script that shows one row for each rule. The script stays of this kind. */
export function changeRules(page: ScriptPlane, block: string, change: (rules: readonly ScriptRule[]) => readonly ScriptRule[]): void {
  const document = page.parts.document();
  const placement = placementOf(page, block);
  if (document !== null && placement !== undefined) {
    const script = scriptOf(placement);
    page.parts.changeDocument(withScriptKeepingCamera(document, block, { ...script, rules: change(script.rules) }));
  }
}

export function changeShot(page: ScriptPlane, block: string, shot: SceneShot | null): void {
  const document = page.parts.document();
  if (document !== null) {
    page.parts.changeDocument(withShotOfScript(document, block, shot));
  }
}

export function changeRule(page: ScriptPlane, block: string, index: number, change: (rule: ScriptRule) => ScriptRule): void {
  changeRules(page, block, (old) => old.map((rule, at) => (at === index ? change(rule) : rule)));
}
