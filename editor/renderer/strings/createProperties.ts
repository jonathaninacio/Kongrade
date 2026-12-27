/** The texts in the Properties of an element of the mod, and of the world mood. */

import { counted } from "./counted.ts";

export const createPropertiesTexts = {
  createInfo: {
    kinds: { sublayer: "Sublayer", gameLayer: "Game layer (risky)" },
    arrival: "Arrival tunnel",
    exit: "Exit tunnel",
    nothingSelected: "Click a copy or a tunnel, in the view or in the list, to see it here.",
    capturedFrom: "Captured from",
    cellSize: "Cell size",
    cellSizeDefault: (name: string): string => `${name} (default)`,
    cellSizeWeight: (name: string, bytes: number, estimated: boolean): string =>
      `${name} · ${estimated ? "≈ " : ""}${bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`}`,
    cellSizeHelp: "The size of the cells, the small cubes that the piece is made of. Small cells show finer details. They also make the mod heavier.",
    cellSizeNote: "Each size shows how much the piece weighs. ≈ marks an estimate. The rains are not counted.",
    pieceMaterials: "Materials",
    pieceMaterialHelp: "The material of this part of the piece. Click to choose another one, from any world of the game. Bake shows the result.",
    priority: "Priority",
    priorityHelp: (game: number | null): string =>
      `A number that the game calls "Priority". ${game === null ? "The game gives none here." : `The game gives ${game} here.`} Leave it empty to keep the game's. What it changes is not known for sure.`,
    notAffectedByRain: "Not affected by rain",
    notAffectedByRainHelp: (blocks: number): string =>
      `The rains of the mod leave nothing on it: no snow, no grass, no petals. They still fall on the ground under it.${blocks === 0 ? "" : ` These ${blocks} blocks are baked together, so the choice is for all of them.`}`,
    digDepth: "Digs",
    digDepthHelp: "How deep this rain digs where it falls, in metres. 0: it only paints.",
    parts: (count: number): string => counted(count, "more piece"),
    group: "Group",
    dependencies: "Dependencies",
    assetMissing: "Its asset is no longer in the catalogue.",
    direction: "Direction",
    directionHelp: "Where the player looks when landing, in degrees. The red arrow in the ring shows it.",
    radius: "Radius",
    tunnelHelp: "Always first in the list. You can move it, and turn it on itself. It always stays flat.",
    tunnelPlacementHelp: "You can move it, and turn it on itself. It always stays flat, and its size never changes.",
    returnCannonHelp:
      "Return cannon: it shoots the player back up, to the edge of the exit tunnel of the floor above. The patcher aims it when it installs the mod. You can move it, turn it on itself or delete it.",
    introCameraHelp:
      "Intro camera: what the player sees when landing here for the first time. The view goes from the start camera to the end camera. Every sublayer has one. You can move it, but not stretch or delete it.",
    returnCameraHelp: "What the player sees when a save starts again at this sublayer's checkpoint.",
    sameAsIntro: "Same as the intro camera",
    sameAsIntroHelp: "Shows the same view as the intro camera, even after you change it. Untick it to give this camera a view of its own. That view starts as a copy of the intro's.",
    introFraming: {
      title: "Timing",
      help: "The faint camera is the end camera. In the game, the camera goes around what stands in its way.",
      point: "All",
      start: "Start camera",
      end: "End camera",
      partHelp: {
        point: "Moves the whole intro: both cameras, and what they look at.",
        start: "Where the floor's intro starts.",
        end: "Where the floor's intro ends.",
      },
      returnPartHelp: {
        point: "Moves the whole view: both cameras, and what they look at.",
        start: "Where the view starts.",
        end: "Where the view ends.",
      },
      tag: { start: (name: string): string => `${name}, start`, end: (name: string): string => `${name}, end` },
      duration: "Duration",
      durationHelp: "How long the view takes to go from the start camera to the end camera, in steps of the game.",
      steps: "steps",
      reset: "Game's framing",
      resetHelp: "Back to the framing of the game: 25 m away at the start, 32 m away at the end, in 472 steps.",
    },
    floorBoxHelp: {
      floorArea:
        "Floor area: inside this box, the game knows that the player is on this floor. It plays the music and the environment of the level. Every sublayer has one. You can move and stretch it, but not turn or delete it.",
      mapBorder:
        "Map border: the part of this floor that the game's map shows. Every sublayer has one. You can move and stretch it, but not turn or delete it.",
      landing:
        "Landing: put it on the ground where the player lands. Landing in it plays the intro, and tells the game that the player changed floor. Every sublayer has one. You can move and stretch it, but not turn or delete it.",
      worldWall:
        "Invisible wall: DK cannot leave this box. It always holds both tunnels, even when you make it smaller. Every sublayer has one. You can move and stretch it, but not turn or delete it.",
      deathZone:
        "Death zone: it catches every fall. Make it at least as wide as the invisible wall. When you move the exit tunnel, it follows. Every sublayer has one. You can move and stretch it, but not turn or delete it.",
    },
    worldResetHelp:
      "World mood: the light, the colours and the mist of the mod. It also takes away what the world above leaves on it. The fog of the floor above goes away only inside this box. The other settings are for the whole mod, wherever the box is. You can move, turn, stretch or delete it.",
    worldResetFog: "Fog of the floor above",
    worldResetFogHelp: "Takes away the fog of the floor above, inside this box.",
    worldResetDecor: "Decor of the pieces",
    worldResetDecorHelp:
      "The game adds tufts of grass or flowers on some pieces, whatever their material. This takes them away from all the pieces of the mod.",
    worldResetGlow: "Glow",
    worldResetGlowHelp:
      "Under the Rhinodrome, the pale sky glows too much. This takes that glow away, in the whole sublayer.",
    worldResetConfetti: "Confetti",
    worldResetConfettiHelp:
      "The paper confetti of the Rhinodrome falls on every sublayer under it. This takes it away, in the whole sublayer.",
    worldResetTakenAway: "Taken away",
    worldResetMood: "Mood",
    worldResetMoodOwn: "The level's own",
    worldResetMoodHelp:
      "Gives the whole sublayer the light, the colours and the mist of a place of the game. The floor above and the tunnels keep theirs.",
    worldResetPreset: "Preset",
    worldResetPresetNone: "None",
    worldResetPresetHelp:
      "A ready-made mood, strong on purpose. The settings it changes show below: you can soften them by hand. None brings back the level's own mood.",
    moodPresets: {
      frozenWinter: "Frozen Winter",
      summerNight: "Summer Night",
      citySunset: "City Sunset",
      beachSunset: "Beach Sunset",
      martianDust: "Martian Dust",
      shadesOfGray: "Shades of Gray",
      popArt: "Pop Art",
      comicBook: "Comic Book",
      racoonCity: "Racoon City",
      midnightCinema: "Midnight Cinema",
    },
    moodSettings: "Mood settings",
    moodSettingsHelp: "The light, the mist and the colours of the mood, to change by hand. Only what you change goes into the mod.",
    moodPreviewHelp: "This gives an idea of the settings. The game's picture will be different. The sphere in front stands for DK. The three cubes are farther and farther away. In the game, the sky keeps the picture of the level.",
    moodValuesMissing: "The level's values could not be read from the game.",
    moodReset: "Back to the level's value",
    moodClearAir: "No mist, no haze",
    moodClearAirHelp: "Everything stays clear, as far as the eye can see.",
    moodClearAirValue: "none",
    moodControls: {
      brightness: [
        "Brightness",
        "How bright the picture is. 0 makes it black, and a high value makes it white. Once you move it, the sublayer takes the colour correction of the Rhinodrome, whatever its mood.",
      ],
      contrast: [
        "Contrast",
        "The difference between the dark and the light parts. 0 makes the picture black, and a high value makes it darker and denser. Once you move it, the sublayer takes the colour correction of the Rhinodrome, whatever its mood.",
      ],
      saturation: [
        "Saturation",
        "How strong the colours are. 0 makes everything grey, and a high value makes the colours garish. Once you move it, the sublayer takes the colour correction of the Rhinodrome, whatever its mood.",
      ],
      sun: ["Sun", "The colour of the sunlight. The slider makes it stronger or weaker."],
      sunDirection: ["Sun direction", "Where the sunlight comes from, in three angles. The shadows turn with it."],
      exposure: ["Exposure", "Makes the whole picture darker or brighter, as a photo with less or more light."],
      ambient: ["Ambient light", "The light that comes from everywhere, even in the shadows. The slider makes it stronger or weaker."],
      below: ["Light from below", "The light that the ground sends back up. It lights the ceilings and the underside of the islands."],
      mist: ["Mist", "The colour of the mist. It also colours everything far away. The slider sets where the mist begins: the closer, the thicker."],
      haze: ["Haze", "A light veil over what is far away. The slider sets where it begins."],
      filter: ["Colour filter", "A colour over the whole picture, even the sky. White changes nothing. The slider makes it darker or brighter."],
      flatColours: [
        "Flat colours",
        "Turns the picture into flat areas of colour, like a poster. White changes nothing. The lower the slider, the stronger the effect. The colour chooses which colours keep their shades.",
      ],
    },
    cannonDirectionHelp: "How far the cannon is turned on itself, in degrees.",
    pin: "Pin at the top of the list (under the two tunnels)",
    unpin: "Unpin from the top of the list",
  },
};
