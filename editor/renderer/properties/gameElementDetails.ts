/**
 * The properties of an element copied from the game: where it comes from, its settings, its links and its raw fields.
 */

import { plainValue } from "../../../core/formats/plainFields.ts";
import type { CapturedElement, CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { editModeOf } from "../../viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { simpleShapeOf } from "../../viewer/gameMap/simpleShape.ts";
import { terrainToolRole } from "../../viewer/gameMap/terrainTools.ts";
import type { ElementShape } from "../../viewer/gameModels/modelTypes.ts";
import { assetPresetsOf } from "../create/assetDrawings.ts";
import { assetOfPlacement, assetShapesOf, capturedAsObject } from "../create/modElements.ts";
import { showCreateChangeOutput } from "../create/modPieces.ts";
import { elementSections } from "../elementFacts/elementSections.ts";
import { capturedLinks, rawFields } from "../elementFacts/linkFacts.ts";
import { modPainters } from "../elementFacts/painters.ts";
import { poseSection } from "../poses/npcPose.ts";
import { pieceProblems } from "../scene/drawnElements.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { type Fact, factList, mutedText, placeFacts } from "./controls.ts";
import { pieceSettings } from "./pieceSettings.ts";

/** The look of an element that has not been read yet. */
const NO_SHAPE: ElementShape = { pieceGeometry: null, piecePrimitive: null, modelName: null };

export function showGameElementDetails(placement: ModPlacement): void {
  const asset = assetOfPlacement(placement);
  if (asset === undefined) {
    createDetails.append(mutedText(text.createInfo.assetMissing));
    return;
  }
  const { element } = asset;
  const shape = assetShapesOf.get(asset.key)?.[0];
  const piece = shape?.pieceGeometry ?? null;
  const object = capturedAsObject(element, shape ?? NO_SHAPE);
  const source = {
    presets: assetPresetsOf.get(asset.key) ?? {},
    stage: asset.stage,
    scenario: asset.scenario,
    painters: modPainters(placement, piece),
    hasPieceMaterials: false,
  };
  createDetails.append(
    ...(piece !== null && isEraser(element) ? [mutedText(text.eraser)] : []),
    factList([...roleFact(object), ...sourceFacts(asset), ...placeFacts(placement), ...pieceFacts(piece), ...groupFacts(asset)]),
    ...pieceSettings(placement, asset, shape),
    ...elementSections(object, source, (index) => showCreateChangeOutput(object, index)),
    ...(element.className.startsWith("Npc") ? [poseSection(element.unitName, element.fields, placement)] : []),
    ...capturedLinks(element),
    ...rawFields(element.fields),
  );
}

/** An eraser piece is not drawn: it digs into the pieces that it touches. */
function isEraser({ fields }: CapturedElement): boolean {
  return plainValue(fields["IsEraser"]) === true;
}

/** What a shape of the terrain does, such as adding matter or painting it. */
function roleFact(object: SceneObject): Fact[] {
  const isTerrainShape = simpleShapeOf(object) !== null && editModeOf(object) !== "area";
  return isTerrainShape ? [[text.role, text.toolRoles[terrainToolRole(object)]]] : [];
}

function sourceFacts({ stage, scenario, element }: CatalogueAsset): Fact[] {
  return [
    [text.createInfo.capturedFrom, text.assetFrom(stage, scenario)],
    [text.className, element.className],
    [text.unit, element.unitName],
    [text.list, element.list],
    ["Id", element.id],
  ];
}

function pieceFacts(piece: string | null): Fact[] {
  if (piece === null) {
    return [];
  }
  const problem = pieceProblems.get(piece) ?? null;
  return [[text.piece, piece], ...(problem === null ? [] : [[text.pieceProblem, problem] as const])];
}

function groupFacts({ parts, dependencies }: CatalogueAsset): Fact[] {
  const words = text.createInfo;
  return [...(parts.length > 0 ? [[words.group, words.parts(parts.length)] as const] : []), [words.dependencies, text.assetDependencies(dependencies.length)]];
}
