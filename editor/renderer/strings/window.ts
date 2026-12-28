/** The texts of the window itself: its menu, its tools and its status bar. */

import { CELL_KINDS } from "./cellKinds.ts";

export const windowTexts = {
  title: "Kongrade Editor",
  /** A size of cells, and what it gives in the game. */
  cellKind: (metres: number): string => `${metres} m · ${CELL_KINDS[String(metres)] ?? ""}`,
  /** The note under the choice of a size: the type of piece that it gives. */
  cellType: (metres: number, type: string): string =>
    `In the game: piece type ${type}, drawn on cells of ${metres} m.`,
  open: "Open",
  save: "Save",
  install: "Install mod",
  modes: { scene: "Scene", source: "Source", area: "Area", action: "Action" },
  modeHelp: {
    scene: "Scene: what the game draws. The terrain, and the objects that have a model.",
    source: "Source: the shapes that make the terrain. They add matter, dig it or change its material. When a world is already built in the game files, they are only to look at.",
    area: "Area: invisible boxes that change what happens inside them. Water, death, camera, music…",
    action: "Action: switches, intros, effects, lights, logic, and the objects without a model.",
  },
  /** The tooltips of the toggles say what a click does. The key is added after. */
  toggles: {
    info: { show: "Activate info", hide: "Deactivate info" },
    labels: { show: "Activate tags", hide: "Deactivate tags" },
    mod: { show: "Activate mod highlight", hide: "Deactivate mod highlight" },
    slice: { show: "Activate slice", hide: "Deactivate slice" },
    render: { show: "Show the game's render", hide: "Show blocks of colour" },
    donkeyKong: { show: "Show DK, to compare the size", hide: "Hide DK" },
    sky: {
      show: "Show the sky and the far scenery",
      hide: "Fade the sky and the far scenery. They cannot be clicked then.",
    },
    boxes: {
      show: "Show the see-through boxes: zones, areas, rains…",
      hide: "Hide the see-through boxes and their tags: zones, areas, rains…",
    },
  },
  /** The two buttons at the top of the 3D view, and the keys that show when the first person starts. */
  camera: {
    orbit: "Orbit",
    orbitHelp: "The camera turns around a point. Drag with the mouse, zoom with the wheel.",
    firstPerson: "First person",
    firstPersonHelp: "Visit the map from the inside. The mouse looks around, the keys move.",
    /** `nameOf` gives what is written on a key of the user's keyboard. */
    keys: (nameOf: (code: string) => string): readonly (readonly [string, string])[] => [
      [["KeyW", "KeyA", "KeyS", "KeyD"].map(nameOf).join(" "), "move"],
      ["Space", "faster"],
      [nameOf("KeyE"), "up"],
      [nameOf("KeyC"), "down"],
      ["Esc", "free the mouse"],
    ],
  },
  /** The help of a button, with its keyboard shortcut when it has one. */
  withKey: (title: string, key: string): string => (key === "" ? title : `${title} (${key})`),
  /** The tools while the slice is selected. */
  sliceTools: {
    select: "The slice's own handles: push it along the arrow, or turn it",
    move: "Move the slice",
    rotate: "Turn the slice",
    scale: "Stretch the slice to see it better. The cut does not change.",
  },
  slice: "Slice",
  sliceHelp:
    "The slice cuts the view in two. What is on the side of the arrow stays. What is on the other side is hidden. Only the terrain pieces and the objects are cut.",
  sliceKeptSide: "Kept side",
  sliceHide: "Hide",
  sliceHideHelp: "Hides the slice. When you activate it again, it comes back to the same place.",
  sliceSize: "Size",
  tools: {
    select: "Select: click an element to see its info. Shift+click selects several.",
    move: "Move the selected element (not in the action mode)",
    rotate: "Rotate the selected element (not in the action mode)",
    scale: "Scale the selected element (not in the action mode)",
    isolate: "Isolate: show only the selected elements. Shift+click selects several.",
    showAll: "Show all",
    solid: (name: string, detail: string): string => `${name} block: ${detail}. Click in the view to place one. Escape stops.`,
    catalogue: "Asset catalogue: the elements you captured. To capture one, right-click it and choose Capture.",
    catalogueAdd: "Asset catalogue: pick an asset, then click in the view to add a copy to the mod",
  },
  remove: "Remove",
  cancel: "Cancel",
  cannotMove: (element: string, field: string): string => `${element} has no ${field} value in the map: this move cannot be saved.`,
  environments: { view: "View", create: "Create", script: "Script", export: "Export", voxelize: "Voxelize" },
  environmentHelp: "Choose what you want to do: look at the game's maps, build your mod, write its scripts, export it, or turn 3D models into voxels.",
  newSessionHelp: "New: start a new mod (a sublayer)",
  openSession: "Open a session",
  saveSession: "Save the session",
  saveSessionHelp: "Save your work: the mod, the map open in View and the cameras. Shift+click saves under another name.",
  /** The status bar shows it for a moment after each save, in red and bold. */
  savedFlash: "Saved",
  sessionSaved: (name: string): string => `Session saved in “${name}”.`,
  sessionOpened: (name: string): string => `Session “${name}” opened.`,
  sessionProblem: (problem: string): string => `The session could not be read or written: ${problem}`,
  noInstall:
    "No game files were found. Kongrade Editor needs the install folder of the recomp to work. Choose it in the Parameters, at Install folder.",
  loading: "Reading the map…",
  meshing: (done: number, total: number): string => `Building the terrain: ${done} / ${total} pieces`,
  ready: (objects: number, pieces: number): string => `${objects} elements, ${pieces} terrain pieces`,
  cursor: (x: number, y: number, z: number): string => `X ${x}  Y ${y}  Z ${z}`,
  mode: (name: string): string => `Mode: ${name}`,
  error: "Error:",
};
