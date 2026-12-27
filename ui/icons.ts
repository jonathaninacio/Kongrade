/**
 * The icons of both apps: small line drawings, in the colour of the text around them. docs/DESIGN.md describes them in
 * "Icons".
 */

import { makeSvgElement } from "./makeElement.ts";

/** The lines of each icon, on a grid of 24 × 24. */
const ICON_PATHS = {
  // The environment View: an open eye, which looks at the maps of the game.
  eye: "M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z",
  // A small arrow down: a menu that unrolls.
  chevronDown: "M7 10l5 5 5-5",
  chevronRight: "M10 7l5 5-5 5",
  close: "M7 7l10 10M17 7 7 17",
  sky: "M7 18a4 4 0 0 1-.4-8A5.5 5.5 0 0 1 17.2 11a3.5 3.5 0 0 1-.2 7H7ZM3 21h18",
  // The button of the map: a simple Earth, with three soft lines for the land.
  earth: "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM5.5 7.5c1.6.2 2.4 1.3 2.1 2.6-.2 1 .8 1.6 1.8 1.9 1.2.4 1.4 1.7.6 2.6-.7.8-.6 1.9.1 2.8M14 4c-.6 1.3.2 2.4 1.5 2.5 1.4.1 2.1 1.3 1.4 2.4-.6 1-.1 2.2 1 2.6 1 .3 1.9.1 2.5-.4M13.5 20.4c-.2-1.4.6-2.5 1.9-2.8 1.1-.3 1.8-1.1 1.8-2.1",
  sublayers: "M12 4 3 8.5l9 4.5 9-4.5L12 4ZM3 12.5 12 17l9-4.5M3 16.5 12 21l9-4.5",
  // The mode scene: two hills under a sun, in a frame.
  scene: "M4 5h16v14H4V5ZM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 18M16 9.5a1.5 1.5 0 1 0 0-.01",
  voxel: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Zm0 0v9m0 0 8-4.5M12 12l-8-4.5M8 5.25v9M16 5.25v9M4 12l8 4.5 8-4.5",
  modifier: "M4 20c2.2 0 3.6-1.2 3.6-3.1a2.6 2.6 0 0 1 5.2 0c0 1.8-1.4 3.1-3.4 3.1H4ZM11.5 13.5l8.2-8.2a1.8 1.8 0 0 1 2.5 2.5L14 16",
  object: "M12 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm-5 16v-4a5 5 0 0 1 10 0v4M5 20h14",
  area: "M4 7h3M10 7h4M17 7h3v3M20 13v4M20 20h-3M14 20h-4M7 20H4v-3M4 13v-3M4 7V4M20 4v3",
  action: "M13 3 5 14h6l-1 7 8-11h-6l1-7Z",
  // The mode source: three sheets, one on the other. They are the files that the ground was made from.
  source: "M12 3 3 7.5l9 4.5 9-4.5L12 3ZM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5",
  info: "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 10.5V16M12 7.5v.5",
  select: "M6 3.5v15l4-4 3 6.5 2.5-1.2-3-6.3H18L6 3.5Z",
  move: "M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5",
  rotate: "M19 12a7 7 0 1 1-2.05-4.95M19 4v4h-4",
  scale: "M4 20V10h10v10H4ZM12 4h8v8M20 4l-7 7",
  // Isolate: a small cube inside the four corners of a frame. Then the ground of the shapes: a mound under a dashed
  // frame.
  modifierTerrain: "M3 19l5-6 3.5 3.5L15 13l6 6H3ZM4 4h2.5M9 4h2.5M14.5 4H17M19.5 4H20v2.5M20 9v2M4 4v2.5M4 9v2",
  // The camera that turns around a point: a ball, and an arrow around it.
  orbit: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19.5 8.2c1.3 1.1 2 2.4 2 3.8 0 3.3-4.3 6-9.5 6s-9.5-2.7-9.5-6 4.3-6 9.5-6c1.5 0 3 .2 4.2.6M13.5 3.8l3 2.8-3.2 2.5",
  // The first person: someone who walks.
  walk: "M13 5.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5ZM8 21.5l2.5-6M10.5 15.5l1-6.5M11.5 9l-4 2v3.5M11.5 9l2.5 3.5 3.5 1M10.5 14l3.5 3 1 4.5",
  // A film camera, seen from the side. It has a body, a lens, and two reels on top.
  camera: "M3.5 10.5h11v8h-11zM14.5 13l5.5-3v9l-5.5-3M6.5 10.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5ZM11.5 10.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z",
  isolate: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 8.5l3.5 2v4L12 16.5l-3.5-2v-4L12 8.5Zm0 0v0M8.5 10.5 12 12.5l3.5-2M12 12.5v4",
  newFile: "M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20V3.5ZM14 3.5v4h4M12 10.5v6M9 13.5h6",
  folder:"M3.5 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7Z",
  save: "M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4ZM8 4v5h7V4M8 20v-6h8v6",
  // Bake preview: a cake with its candle.
  cake: "M4 20.5h16M5 20.5v-6a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5v6M5 16.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 13V9.5M12 7.5c-.9-.8-.9-1.9 0-3.5.9 1.6.9 2.7 0 3.5Z",
  // A file, in the list of the Export environment.
  file: "M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20V3.5ZM14 3.5v4h4M9 12h6M9 15.5h6",
  // The Export environment: a file that goes out of its tray.
  export: "M12 14.5V3.5M12 3.5l-4 4M12 3.5l4 4M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  install: "M12 3v11M12 14l-4-4M12 14l4-4M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  add: "M12 5v14M5 12h14",
  // Group copies: two copies in a dashed frame.
  group: "M3.5 6.5v-3h3M9 3.5h6M17.5 3.5h3v3M20.5 9v6M20.5 17.5v3h-3M15 20.5H9M6.5 20.5h-3v-3M3.5 15V9M7.5 7.5h5v5h-5ZM11.5 11.5h5v5h-5Z",
  // Ungroup: two pieces that move apart.
  ungroup: "M3.5 3.5h7v7h-7ZM13.5 13.5h7v7h-7ZM14 4h6v6M17 7l3-3M10 20H4v-6M7 17l-3 3",
  // "Bake together": two sheets on one another. "Bake apart": the top sheet is lifted off.
  bakeTogether: "M12 4.5 4 8.5l8 4 8-4-8-4ZM4 12.25l8 4 8-4M4 16l8 4 8-4",
  bakeApart: "M12 10.5 4 14.5l8 4 8-4-3.5-1.75M4 18l8 4 8-4M12 14V2.5M12 2.5 8.5 6M12 2.5 15.5 6",
  // The menu of a right click in Create: a pencil to rename, and a folder with a plus to add to a group.
  rename: "M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20ZM13.5 7l3.5 3.5",
  groupAdd: "M12 19H5.5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v3M17.5 15.5v6M14.5 18.5h6",
  pin: "M9 3.5h6M10 3.5v6.5l-3 3.5h10l-3-3.5V3.5M12 14v6.5",
  recycleVoxel: "M3.5 12.5h8v8h-8ZM12.5 3.5h8v8h-8ZM6 10V8a2 2 0 0 1 2-2h2M8.5 4l2 2-2 2",
  // The tunnels: a ring seen from the side. An arrow falls into the tunnel IN, and another one leaves the tunnel OUT.
  tunnelIn: "M4 16.5a8 3 0 1 0 16 0a8 3 0 1 0-16 0M12 3.5v9M8.5 9l3.5 3.5 3.5-3.5",
  tunnelOut: "M4 7.5a8 3 0 1 0 16 0a8 3 0 1 0-16 0M12 11.5v9M8.5 17l3.5 3.5 3.5-3.5",
  // The catalogue: an open book. In Create it has a small "+" on its right page.
  catalogue: "M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5ZM12 6.5v13",
  catalogueAdd: "M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5ZM12 6.5v13M16.2 9.2v5M13.7 11.7h5",
  dig: "M15 3.5l5.5 5.5M18 6.5l-7.5 7.5M10.5 14l-5 5a1.4 1.4 0 0 0 2 2l5-5M8.5 12l3.5 3.5",
  rain: "M7 14.5a4 4 0 0 1 .4-8 5 5 0 0 1 9.6 1.5 3.5 3.5 0 0 1 0 6.5H7ZM9 17.5l-1 2.5M13 17.5l-1 2.5M17 17.5l-1 2.5",
  paint: "M4.5 10.5l6.5-6.5 7 7-6.5 6.5a1.4 1.4 0 0 1-2 0l-5-5a1.4 1.4 0 0 1 0-2ZM4.5 11.5h13.5M19.5 14.5c.8 1.4 1.5 2.4 1.5 3.3a1.5 1.5 0 0 1-3 0c0-.9.7-1.9 1.5-3.3Z",
  wet: "M12 3.5c3 4 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 3-6.5 6-10.5Z",
  hint: "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  gear:
    "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM10.3 3.5h3.4l.5 2.4 1.6.9 2.3-.8 1.7 2.9-1.8 1.6v1.9l1.8 1.6-1.7 2.9-2.3-.8-1.6.9-.5 2.4h-3.4l-.5-2.4-1.6-.9-2.3.8L4.2 15l1.8-1.6v-1.9L4.2 9.9 5.9 7l2.3.8 1.6-.9.5-2.4Z",
  // The blade of a scalpel, with a straight back, a pointed tip, a curved edge, and the slot of its handle. It is
  // drawn lying down, and ICON_TILTS puts its tip up.
  slice: "M2.5 9H22C18 12 14.5 15 10.5 15H2.5ZM5 11.2h4.5a.8.8 0 0 1 0 1.6H5a.8.8 0 0 1 0-1.6Z",
  clapper: "M4 10h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8ZM4 10l-.6-3.4 15.4-2.7.6 3.4L4 10ZM8.3 6.2l2.4 2.9M13.2 5.3l2.4 2.9",
  // The button Boxes: the edges of a cube, with the hidden ones too.
  boxes: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3ZM12 3v18M4 7.5l16 9M20 7.5l-16 9",
  // The animation of a character: play it, or stop it.
  play: "M8 5.5v13l10-6.5L8 5.5Z",
  pause: "M8.5 5.5v13M15.5 5.5v13",
  // The icons of the patcher: / - six dots, to drag the card of a mod; / - a padlock, on the modatory mod, which
  // never moves; / - an arrow into a file, to import a mod; / - a barrier, at the closed end of a chain.
  grip: "M8.5 6a1 1 0 1 0 2 0 1 1 0 1 0-2 0M13.5 6a1 1 0 1 0 2 0 1 1 0 1 0-2 0M8.5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M13.5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M8.5 18a1 1 0 1 0 2 0 1 1 0 1 0-2 0M13.5 18a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  lock: "M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9.5h-13ZM12 14.5v2.5",
  importMod: "M9 3.5h6l4 4v13H9v-5M15 3.5v4h4M3 12.5h9M9 9.5l3 3-3 3",
  barrier: "M3.5 8h17v5.5h-17ZM6 13.5v7M18 13.5v7M7.5 8l5.5 5.5M13.5 8l5.5 5.5",
  // A bin, which removes a mod from the list of the patcher.
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  trash: "M4 6.5h16M9.5 6.5V4h5v2.5M6 6.5l1 13.5h10l1-13.5M10 10.5v6M14 10.5v6",
  // Copy: two sheets. Paste: a clipboard.
  copy: "M8.5 8.5h11v11h-11ZM15.5 8.5V4.5h-11v11h4",
  paste: "M9 3.5h6v3H9ZM9 5H5.5v15.5h13V5H15",
  // The Script environment: one line that splits in two, with a dot at each end.
  script: "M6 4.5a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM6 15.9a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM18 4.5a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM6 8.1v7.8M18 8.1c0 4-5 4.5-10.6 8.6",
  // The cards of the scripts, in the order of their menu.
  banana: "M5 6.5c-.5 6 3 11.5 9.5 11.5 2.5 0 4.5-1 5.5-2.5-6 .5-10.5-3.5-12-9.5ZM5 6.5 4.5 4.5h2l-.5 2",
  cubeBroken: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9M14.5 5.5l-1.5 3 2 1.5-1.5 2.5",
  message: "M4.5 5h15v10.5H10L6 19v-3.5H4.5Z",
  after: "M6 5.5v13l9-6.5-9-6.5ZM18.5 5.5v13",
  clock: "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM12 7.5V12l3 2",
  cubePlus: "M12 3 4 7.5v9L12 21l2-1.1M20 12V7.5L12 3M4 7.5l8 4.5 8-4.5M12 12v9M18 15v6M15 18h6",
  eyeOff: "M2.5 12s3.5-6.5 9.5-6.5c2 0 3.7.7 5.1 1.7M21.5 12s-3.5 6.5-9.5 6.5c-2 0-3.7-.7-5.1-1.7M9.9 14.1a3 3 0 0 1 4.2-4.2M4 20 20 4",
  bomb: "M10.5 8a6 6 0 1 1 0 12 6 6 0 0 1 0-12ZM14.5 9.5l2-2M16.5 7.5c.5-2 2-3 4-2.5M7.5 13.5a3 3 0 0 1 2.5-2.5",
  replace: "M4 8.5h13l-3.5-3.5M20 15.5H7l3.5 3.5",
  split: "M4 12h6c3 0 4-5.5 8-5.5h2M10 12c3 0 4 5.5 8 5.5h2M17.5 4l2.5 2.5L17.5 9M17.5 15l2.5 2.5-2.5 2.5",
  // A target: an enemy to beat, for the event of a script.
  target: "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM12 2v5M12 17v5M2 12h5M17 12h5",
  // A flag on the ground: a place with a name, for the Region block.
  region: "M6 21V4M6 4h11l-2.5 4 2.5 4H6M3.5 21h5",
  // The forms of the Write, Erase and Dig blocks: a cube, a ball with its equator, a cylinder, and a bust for a
  // model.
  formCube: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9",
  formSphere: "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17ZM3.5 12c0 1.9 3.8 3.5 8.5 3.5s8.5-1.6 8.5-3.5",
  formCylinder: "M5 6.5c0-1.4 3.1-2.5 7-2.5s7 1.1 7 2.5-3.1 2.5-7 2.5-7-1.1-7-2.5ZM5 6.5v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-11",
  formCone: "M12 3.5 5 17.5M12 3.5l7 14M5 17.5c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8-3.1-2.8-7-2.8-7 1.2-7 2.8Z",
  formPyramid: "M12 3.5 3.5 16.5 11 20.5l9.5-4.5L12 3.5ZM12 3.5l-1 17",
  formWedge: "M4 19.5h11.5V8L4 19.5ZM15.5 8 20 5v11.5l-4.5 3M4 19.5l4.5-3L20 5",
  formRing: "M3.5 12c0-3 3.8-5.5 8.5-5.5s8.5 2.5 8.5 5.5-3.8 5.5-8.5 5.5S3.5 15 3.5 12ZM8 12c0-1.2 1.8-2.2 4-2.2s4 1 4 2.2-1.8 2.2-4 2.2-4-1-4-2.2Z",
  // Donkey Kong: the head of a gorilla.
  donkeyKong: "M7 9.5C7 6 9 3.8 12 3.8s5 2.2 5 5.7v1.2c1.4.9 2 2.2 2 3.8 0 3.3-3 5.7-7 5.7s-7-2.4-7-5.7c0-1.6.6-2.9 2-3.8V9.5ZM10 9.5v.6M14 9.5v.6M11.2 13.3v.2M12.8 13.3v.2M8.6 16.3c2.2 1.2 4.6 1.2 6.8 0",
  formModel: "M12 3.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM6.5 16c0-3 2.5-5 5.5-5s5.5 2 5.5 5ZM5 16h14v4.5H5Z",
  // The barrel of the catalogue, standing, with its two hoops.
  barrel: "M7 3.5h10c1.4 2.6 2 5.4 2 8.5s-.6 5.9-2 8.5H7c-1.4-2.6-2-5.4-2-8.5s.6-5.9 2-8.5ZM5.4 8.5h13.2M5.4 15.5h13.2",
} as const;

export type IconName = keyof typeof ICON_PATHS;

/** These icons are drawn flat, and shown leaning. */
const ICON_TILTS: Partial<Record<IconName, string>> = { slice: "rotate(-90 12 12)" };

/** An empty drawing of 24 × 24, shown at `size` pixels. Screen readers skip it: its button already has a name. */
function iconSquare(size: number): SVGSVGElement {
  return makeSvgElement("svg", { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" });
}

/** How every icon is drawn: a line in the colour of the text, with round ends. */
const LINE_STYLE = { fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round" };

/** The button of the labels: a filled square with a crossed out zero inside. */
export function tagIcon(size = 18): SVGSVGElement {
  const svg = iconSquare(size);
  const square = makeSvgElement("rect", { x: 3.5, y: 3.5, width: 17, height: 17, rx: 2, fill: "currentColor" });
  const zero = makeSvgElement("path", {
    d: "M12 7.5c1.7 0 3 2 3 4.5s-1.3 4.5-3 4.5-3-2-3-4.5 1.3-4.5 3-4.5ZM8.5 17l7-10",
    fill: "none",
    "stroke-opacity": "0.85",
    "stroke-width": "1.7",
    "stroke-linecap": "round",
  });
  // The colour is a token of the theme: only a style can hold one.
  zero.style.setProperty("stroke", "var(--on-colour)");
  svg.append(square, zero);
  return svg;
}

/**
 * The top of a mouse, for the choice of its buttons. A button that does something is grey, with the icon of what it
 * does.
 */
export function mouseLayoutPicture(buttons: { left: "rotate" | "pan" | null; middle: "rotate" | "pan" | null; right: "rotate" | "pan" | null }): SVGSVGElement {
  const svg = makeSvgElement("svg");
  svg.setAttribute("viewBox", "0 0 72 60");
  svg.setAttribute("width", "108");
  svg.setAttribute("height", "90");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("mouse-picture");
  const shape = <K extends keyof SVGElementTagNameMap>(name: K, attributes: Readonly<Record<string, string>>): SVGElementTagNameMap[K] => {
    const node = makeSvgElement(name);
    for (const [key, value] of Object.entries(attributes)) {
      // A colour token must be in the style, because the attributes of an SVG do not take the variables of the
      // style sheets.
      if (value.startsWith("var(")) {
        node.style.setProperty(key, value);
      } else {
        node.setAttribute(key, value);
      }
    }
    svg.append(node);
    return node;
  };
  const used = "var(--pressed)";
  // The two buttons: the top of the mouse, cut in its middle.
  shape("path", { d: "M36 2C19 2 5 14 5 32v26h31V2Z", fill: buttons.left === null ? "none" : used });
  shape("path", { d: "M36 2c17 0 31 12 31 30v26H36V2Z", fill: buttons.right === null ? "none" : used });
  shape("path", { d: "M5 58V32C5 14 19 2 36 2s31 12 31 30v26M36 2v40", fill: "none", stroke: "currentColor", "stroke-width": "1.6" });
  // The wheel.
  shape("rect", {
    x: "31.5",
    y: "10",
    width: "9",
    height: "17",
    rx: "4.5",
    fill: buttons.middle === null ? "var(--panel)" : used,
    stroke: "currentColor",
    "stroke-width": "1.6",
  });
  const iconAt = (what: "rotate" | "pan" | null, x: number, y: number): void => {
    if (what === null) {
      return;
    }
    const group = shape("g", { transform: `translate(${x - 7} ${y - 7}) scale(${14 / 24})` });
    const path = makeSvgElement("path");
    path.setAttribute("d", ICON_PATHS[what === "rotate" ? "rotate" : "move"]);
    for (const [key, value] of [
      ["fill", "none"],
      ["stroke", "currentColor"],
      ["stroke-width", "2.4"],
      ["stroke-linecap", "round"],
      ["stroke-linejoin", "round"],
    ] as const) {
      path.setAttribute(key, value);
    }
    group.append(path);
  };
  iconAt(buttons.left, 16, 42);
  iconAt(buttons.right, 56, 42);
  // The drag with the wheel. Its icon is under the wheel, on a white disc that hides the line in the middle.
  if (buttons.middle !== null) {
    shape("circle", { cx: "36", cy: "41", r: "8.5", fill: "var(--panel)", stroke: "currentColor", "stroke-width": "1.2" });
    iconAt(buttons.middle, 36, 41);
  }
  return svg;
}

/**
 * A cube seen from a corner, with three faces. It is the picture that the test of the zoom makes larger and smaller.
 */
export function isometricCube(size: number): SVGSVGElement {
  const svg = makeSvgElement("svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  for (const [d, fill] of [
    ["M50 8 92 30 50 52 8 30Z", "var(--pressed)"],
    ["M8 30 50 52v40L8 70Z", "var(--line-strong)"],
    ["M92 30 50 52v40l42-22Z", "var(--faint)"],
  ] as const) {
    const face = makeSvgElement("path");
    face.setAttribute("d", d);
    face.style.setProperty("fill", fill);
    face.style.setProperty("stroke", "var(--text)");
    face.setAttribute("stroke-width", "1.6");
    face.setAttribute("stroke-linejoin", "round");
    svg.append(face);
  }
  return svg;
}

/** The button Render: a square in four parts, two of them filled, like the checkerboard of a missing texture. */
export function texturesIcon(size = 18): SVGSVGElement {
  const svg = iconSquare(size);
  for (const [x, y] of [[4.5, 4.5], [12, 12]] as const) {
    svg.append(makeSvgElement("rect", { x, y, width: 7.5, height: 7.5, fill: "currentColor" }));
  }
  svg.append(makeSvgElement("rect", { x: 4.5, y: 4.5, width: 15, height: 15, rx: 1.5, fill: "none", stroke: "currentColor", "stroke-width": "1.6" }));
  return svg;
}

/** The button "Show mod": a screw and a nut, side by side. */
export function screwAndNutIcon(size = 18): SVGSVGElement {
  const svg = iconSquare(size);
  svg.append(
    makeSvgElement("path", {
      ...LINE_STYLE,
      "stroke-width": "1.6",
      d: [
      // The screw: a flat head with a slot, the shaft with its threads, and a pointed tip.
      "M3 4h7v2.5H3Z",
      "M6.5 4v2.5",
      "M4.8 6.5V18l1.7 2.5L8.2 18V6.5",
      "M4.8 9.5l3.4-1.2M4.8 12.5l3.4-1.2M4.8 15.5l3.4-1.2",
      // The nut: a hexagon with its hole.
      "M17.5 8.5l3.9 2.25v4.5l-3.9 2.25-3.9-2.25v-4.5Z",
      "M19.2 13a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0Z",
      ].join(""),
    }),
  );
  return svg;
}

export function icon(name: IconName, size = 18): SVGSVGElement {
  const svg = iconSquare(size);
  const tilt = ICON_TILTS[name];
  svg.append(makeSvgElement("path", { ...LINE_STYLE, d: ICON_PATHS[name], ...(tilt === undefined ? {} : { transform: tilt }) }));
  return svg;
}
