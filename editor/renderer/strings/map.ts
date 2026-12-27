/** The texts of the choice of a map, a scenario and a sublayer. */

export const mapTexts = {
  mapButton: "Map",
  mapHelp: "Choose a map of the game to look at",
  scenarioButton: "Scenario",
  scenarioHelpButton:
    "Choose a scenario of the open map. The game has several versions of a map. They follow the story: a path opens, a boss is beaten, the game is finished…",
  sublayerButton: "Sublayer",
  sublayerHelp: "Show only one sublayer of the map, or all of them",
  allSublayers: "All",
  allSublayersChoice: "All sublayers",
  sublayerNumber: (index: number): string => `Sublayer ${index}`,
  sublayerHeights: (bottom: number, top: number): string => `Y ${Math.round(bottom)} to ${Math.round(top)}`,
  loadingWorlds: "Reading the worlds…",
  mapKind: "Kind of map",
  mapKinds: {
    layers: "Layers",
    challenges: "Challenges",
    trials: "Bananza trials",
    battles: "Battles",
    bonus: "Bonus rooms",
    between: "Between two layers",
  },
  /** A map's file, and the layers that lead to it. */
  mapOfLayers: (stage: string, layers: readonly string[]): string => (layers.length === 0 ? stage : `${stage} · ${layers.join(", ")}`),
  load: "Load",
  loadHelp: "Load the map, the scenario and the sublayer that you chose",
  openInstallSettings: "Open the Parameters",
  scenarioNumber: (number: number): string => `Scenario ${number}`,
  scenarioFirst: "The world as you first reach it.",
  scenarioOpenedAt: (step: number, steps: number, label: string): string =>
    `Opens at step ${step} of ${steps} of this layer's story: "${label}".`,
  scenarioUnknown: "The game's files do not say which step of the story opens it.",
};
