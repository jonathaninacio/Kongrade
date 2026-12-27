/**
 * The game's files for the AI's tools when the editor's window is not open.
 */

import type { Vector3 } from "../../core/geometry/vector3.ts";
import { remember } from "../../core/remember.ts";
import { TEXTURE_LEVEL } from "../textureCache.ts";
import type { MaterialReader } from "../viewer/aiActions/describe/materialList.ts";
import type { AiGame } from "../viewer/aiTools/aiHost.ts";
import { topOfBlock } from "../viewer/blocks/barrel/barrelTargets.ts";
import type { CapturedElement, CatalogueAsset } from "../viewer/catalogue/capturedAsset.ts";
import { GAME_NPCS } from "../viewer/characters/gameNpcList.ts";
import type { TextsOfGame } from "../viewer/characters/textsOfGame.ts";
import { gameLayerScenarios } from "../viewer/document/gameLayer.ts";
import { modAssetOf } from "../viewer/document/modAssets.ts";
import type { GameLayerDocument, ModDocument, ModPlacement } from "../viewer/document/modDocument.ts";
import { placementAsset } from "../viewer/document/placementAsset.ts";
import type { AppVersions } from "../viewer/export/exportTypes.ts";
import { paletteSceneOf } from "../viewer/materials/scenePalettes.ts";
import { ViewerSession } from "../viewer/session/ViewerSession.ts";
import type { GameNameKind } from "../viewer/texts/gameName.ts";
import type { Workspace } from "./workspace.ts";

export class GameWithoutWindow implements AiGame {
  readonly versions: AppVersions;
  readonly textLanguage = "USen";
  readonly materials: MaterialReader;
  readonly #workspace: Workspace;
  readonly #mod: () => ModDocument;
  /** Made the first time that the game is read. */
  #reader: ViewerSession | null = null;
  /** The names of the palettes of each map that was asked for, by "map|scenario". */
  readonly #paletteKeys = new Map<string, Readonly<Record<string, string>>>();

  /** `mod` gives the mod that is open. */
  constructor(workspace: Workspace, mod: () => ModDocument) {
    this.#workspace = workspace;
    this.versions = workspace.versions;
    this.#mod = mod;
    this.materials = {
      palettes: async () => this.#requireReader().materials.palettes(),
      sheet: async (material) => this.#requireReader().materials.sheetOf(material),
      look: async (material) => this.#requireReader().materials.lookOf(material),
      texture: async (name) => this.#requireReader().materials.colorTexture(name, TEXTURE_LEVEL),
    };
  }

  assetOf(placement: ModPlacement): CatalogueAsset | undefined {
    const asset = modAssetOf(this.#mod(), placement.assetKey);
    return asset === undefined ? undefined : placementAsset(asset, placement);
  }

  ownPaletteOf({ stage, scenario }: CatalogueAsset, element: CapturedElement): string | undefined {
    // Empty when the game cannot be read.
    const keys = remember(this.#paletteKeys, `${stage}|${scenario}`, () =>
      (this.#workspace.game === null ? {} : this.#requireReader().materials.paletteKeysOf(stage, scenario)));
    const key = element.fields["MaterialPresetKeyName"];
    return keys[typeof key === "string" && key !== "" ? key : "Default"];
  }

  topOf(placement: ModPlacement): Vector3 | null {
    return topOfBlock(this.#mod(), placement);
  }

  /** No slot is known without the game. */
  pieceSlotsOf(placement: ModPlacement): readonly string[] | null {
    const asset = this.assetOf(placement);
    if (asset === undefined) {
      return null;
    }
    if (this.#workspace.game === null) {
      return [];
    }
    const { list, className, unitName, fields } = asset.element;
    const reader = this.#requireReader();
    const piece = reader.assetShapes(asset.stage, asset.scenario, [{ list, className, unitName, fields }]).shapes[0]?.pieceGeometry ?? null;
    return piece === null ? null : reader.library.pieceSlots(piece);
  }

  async scenePalettes(mod: ModDocument): Promise<readonly string[]> {
    const { stage, scenario } = paletteSceneOf(mod);
    return [...new Set(Object.values(this.#requireReader().materials.paletteKeysOf(stage, scenario)))];
  }

  async npcTexts({ stage, element }: CatalogueAsset): Promise<TextsOfGame> {
    return this.#requireReader().library.npcTexts(stage, element.id);
  }

  async gameNameTexts({ stage, element }: CatalogueAsset, kind: GameNameKind): Promise<TextsOfGame> {
    return this.#requireReader().library.gameNameTexts(stage, element.id, kind);
  }

  async scenariosOf(mod: GameLayerDocument): Promise<readonly number[]> {
    const world = this.#requireReader().library.worlds().find(({ stage }) => stage === mod.stage);
    return world?.scenarios.map(({ number }) => number) ?? gameLayerScenarios(mod);
  }

  /** The characters of the game, as assets to place. None without the game. */
  readNpcs(): readonly CatalogueAsset[] {
    return this.#workspace.game === null ? [] : GAME_NPCS.flatMap(({ unit }) => this.#requireReader().library.gameNpc(unit)?.asset ?? []);
  }

  #requireReader(): ViewerSession {
    const { game, gameProblem } = this.#workspace;
    if (game === null) {
      throw new Error(gameProblem ?? "The install folder must be chosen in the editor's Parameters: this is read from the game.");
    }
    this.#reader ??= new ViewerSession(game, null);
    return this.#reader;
  }
}
