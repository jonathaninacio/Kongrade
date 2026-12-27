/** The texts of the Element list: the kind of each element, and how the list is sorted. */

export const elementListTexts = {
  listTab: "Element",
  modMark: "MOD",
  modMarkHelp: "Added by the mod, over the game's own elements",
  tunnelKind: "Tunnel",
  recycleKind: "Recycle",
  cannonKind: "Cannon",
  barrelKind: "Barrel",
  worldResetKind: "World mood",
  customRainKind: "Custom rain",
  waterKind: "Water",
  solidKind: "Write / Erase / Dig",
  andKind: "Logic",
  scriptKind: "Script",
  regionKind: "Region",
  triggerAreaKind: "Area",
  deathZoneKind: "Death",
  surviveZoneKind: "Survive",
  worldWallKind: "Limit",
  /**
   * The list of the elements of Create. By name, the elements with the same name are in one fold. By region, each
   * region has its fold.
   */
  listSort: {
    label: "Sort the list",
    name: "By name",
    region: "By region",
    regionHelp: "Puts the elements of each region together. Those outside every region come last.",
    noRegion: "Place a Region first (catalogue, Essentials)",
    outside: "Outside regions",
    foldHelp: (name: string): string => `${name}: click to select the region and to open or close its list`,
  },
  importedKind: "Imported",
  floorKind: "Floor",
  cameraKind: "Camera",
  groupMember: (number: number, position: string): string => `#${number} · ${position}`,
};
