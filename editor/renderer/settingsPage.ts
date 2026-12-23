/**
 * The Parameters page (the gear at the right end of the menu): a white window over the grey background, with its table
 * of contents on the left, a thin rule, then the options of the topic clicked. The menu and the status bar stay; the
 * tools, the info window and the 3D view are only hidden while it is open.
 *
 * The save folder is shown and cannot be changed yet; see "Known limits" in docs/DEVELOPER.md.
 */

import { cssToken, THEME_3D } from "./theme.ts";
import * as THREE from "three";
import { previewReductionOf, teapotMesh } from "../viewer/detailPreview.ts";
import {
  clusteredDitherMatrix,
  assignHotkey,
  AUTOSAVE_MINUTES,
  DEFAULT_HOTKEYS,
  HOTKEY_ACTIONS,
  hotkeyLabel,
  hotkeyOf,
  type HotkeyAction,
  DITHER_SIZES,
  INFO_MAX_WIDTHS,
  INTERFACE_SIZES,
  MENU_ICON_SIZES,
  MOUSE_LAYOUT_BUTTONS,
  MOUSE_LAYOUTS,
  SEE_THROUGH_PERCENTS,
  TEXTURE_SIZE,
  wheelDistanceFactor,
  ZOOM_SPEED,
  TERRAIN_DETAILS,
  type TerrainDetail,
  PAN_SPEED,
  type InterfaceSettings,
  type MouseLayout,
  type SettingsView,
} from "../viewer/appSettings.ts";
import { GAME_LANGUAGES, LANGUAGE_NAMES } from "../viewer/gameTexts.ts";
import { icon, isometricCube, mouseLayoutPicture } from "../../ui/icons.ts";
import { text } from "./strings.ts";
import { askConfirm } from "../../ui/confirmDialog.ts";
import { aboutTable } from "../../ui/aboutTable.ts";
import { ABOUT_WORDS, aboutRows, PROJECT_PAGE } from "../../core/about/about.ts";
import { HISTORY_STEPS } from "../viewer/editHistory.ts";
import type { AiApp, AiAppsView } from "../viewer/aiAppTypes.ts";
import { isClearablePart, megabytes, partsBySize, sharePercent, STORAGE_PARTS, type ClearablePart, type StorageView } from "../viewer/storageTypes.ts";

/** The topics, in their order; "about" is always the last one. */
export const SETTINGS_TOPICS = ["install", "controls", "transparency", "render", "size", "window", "save", "history", "storage", "language", "ai", "about"] as const;
export type SettingsTopic = (typeof SETTINGS_TOPICS)[number];

export interface SettingsPageActions {
  change(change: Partial<InterfaceSettings>): void;
  chooseRecompInstallFolder(): void;
  /** The "AI assistant" topic (editor/ai/aiAppLinks.ts). */
  aiApps(): Promise<AiAppsView>;
  linkAiApp(app: AiApp, link: boolean): Promise<AiAppsView>;
  copyAiSettings(): Promise<void>;
  /** The "Storage" topic (editor/storage.ts). */
  storage(): Promise<StorageView>;
  clearStorage(part: ClearablePart): Promise<StorageView>;
  /** About's link (core/about/about.ts, `PROJECT_PAGE`). */
  openProjectPage(): void;
}

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, content = "", className = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className !== "") {
    node.className = className;
  }
  return node;
}

/** The size of the dither preview, in CSS pixels. */
const PREVIEW_WIDTH = 220;
const PREVIEW_HEIGHT = 150;

/**
 * The fruits of the preview: paintings made from photos (editor/renderer/fruits/, see CREDITS.md there), and where each
 * one goes in the preview (CSS pixels). The watermelon is an element of the current mode (solid); the melon and the
 * bananas, in front, are dithered as the terrain and the objects of the other modes.
 */
const FRUITS = [
  { file: "fruits/watermelon.png", x: 104, y: 6, width: 108, dithered: false },
  { file: "fruits/melon.png", x: 30, y: 34, width: 100, dithered: true },
  { file: "fruits/bananas.png", x: 50, y: 74, width: 140, dithered: true },
] as const;

/** The fruits' drop shadows: offset to the bottom right and blurred (CSS pixels), and how dark they are at most. */
const SHADOW = { x: 5, y: 7, blur: 4, strength: 0.4 } as const;
/**
 * The preview is zoomed on where the three fruits meet, so that it shows mostly overlaps: the point FOCUS (in the
 * fruits' layout above) comes to the middle of the preview, ZOOM times bigger.
 */
const FOCUS = { x: 122, y: 80 } as const;
const ZOOM = 1.35;

let fruitImages: Promise<HTMLImageElement[]> | null = null;
/** The fruit paintings, loaded once. */
function loadFruits(): Promise<HTMLImageElement[]> {
  fruitImages ??= Promise.all(
    FRUITS.map(
      ({ file }) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error(`The picture "${file}" cannot be read.`));
          image.src = file;
        }),
    ),
  );
  return fruitImages;
}

/**
 * A small picture to try the dithering: a watermelon (solid) behind a charentais melon and bananas (dithered), on a
 * white ground, drawn on the screen's own pixels with the same pattern and the same see-through as the 3D view.
 */
/**
 * The 3D preview of the terrain detail: one small renderer, made once and kept (the page is built again at each
 * change; a WebGL context per build would run out), drawing the teapot at the block size asked.
 */
let detailPreview: { readonly renderer: THREE.WebGLRenderer; readonly scene: THREE.Scene; readonly camera: THREE.PerspectiveCamera; readonly mesh: THREE.Mesh } | null = null;
const detailMeshes = new Map<number, THREE.BufferGeometry>();

function detailPreviewCanvas(): HTMLCanvasElement {
  if (detailPreview === null) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(220, 150, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(THEME_3D.skyLight, THEME_3D.groundLight, 1.9));
    const sun = new THREE.DirectionalLight(THEME_3D.sun, 2.2);
    sun.position.set(0.6, 1, 0.8);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(32, 220 / 150, 0.1, 50);
    camera.position.set(2.5, 1.7, 3.6);
    camera.lookAt(0.15, 0.05, 0);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: THEME_3D.previewTeapot, roughness: 0.45, metalness: 0.2 }));
    scene.add(mesh);
    detailPreview = { renderer, scene, camera, mesh };
  }
  return detailPreview.renderer.domElement;
}

function drawDetailPreview(reduction: number): void {
  if (detailPreview === null) {
    return;
  }
  let geometry = detailMeshes.get(reduction);
  if (geometry === undefined) {
    const mesh = teapotMesh(reduction);
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geometry.computeVertexNormals();
    detailMeshes.set(reduction, geometry);
  }
  detailPreview.mesh.geometry = geometry;
  detailPreview.renderer.render(detailPreview.scene, detailPreview.camera);
}

function ditherPreview(size: number, seeThrough: number): HTMLCanvasElement {
  const canvas = makeElement("canvas", "", "dither-preview");
  canvas.title = text.settingsPage.ditherPreview;
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(PREVIEW_WIDTH * ratio);
  const height = Math.round(PREVIEW_HEIGHT * ratio);
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${PREVIEW_WIDTH}px`;
  canvas.style.height = `${PREVIEW_HEIGHT}px`;
  const context = canvas.getContext("2d");
  if (context === null) {
    return canvas;
  }
  context.fillStyle = cssToken("--panel");
  context.fillRect(0, 0, width, height);
  void loadFruits().then((images) => {
    // Each fruit alone on its own layer, at its place, and its drop shadow on another (light from the top left: the
    // shadow falls to the bottom right, soft), then all dithered pixel by pixel.
    const layers = images.map((image, index) => {
      const fruit = FRUITS[index];
      const layer = document.createElement("canvas");
      layer.width = width;
      layer.height = height;
      const layerContext = layer.getContext("2d");
      const shadow = document.createElement("canvas");
      shadow.width = width;
      shadow.height = height;
      const shadowContext = shadow.getContext("2d");
      if (fruit === undefined || layerContext === null || shadowContext === null) {
        return null;
      }
      const drawWidth = fruit.width * ZOOM * ratio;
      const drawHeight = (drawWidth * image.naturalHeight) / image.naturalWidth;
      const left = ((fruit.x - FOCUS.x) * ZOOM + PREVIEW_WIDTH / 2) * ratio;
      const top = ((fruit.y - FOCUS.y) * ZOOM + PREVIEW_HEIGHT / 2) * ratio;
      layerContext.drawImage(image, left, top, drawWidth, drawHeight);
      shadowContext.filter = `blur(${SHADOW.blur * ZOOM * ratio}px)`;
      shadowContext.drawImage(layer, SHADOW.x * ZOOM * ratio, SHADOW.y * ZOOM * ratio);
      return {
        pixels: layerContext.getImageData(0, 0, width, height).data,
        shadow: shadowContext.getImageData(0, 0, width, height).data,
        dithered: fruit.dithered,
      };
    });
    const matrix = clusteredDitherMatrix(size);
    const opacity = 1 - seeThrough / 100;
    const picture = context.createImageData(width, height);
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const at = (py * width + px) * 4;
        const drawn = ((matrix[(py % size) * size + (px % size)] ?? 0) + 0.5) / (size * size) <= opacity;
        picture.data.set([255, 255, 255, 255], at);
        for (const layer of layers) {
          if (layer === null) {
            continue;
          }
          // The fruit's shadow darkens what is under it (the ground, or a fruit behind), dithered like the fruits.
          const darken = ((layer.shadow[at + 3] ?? 0) / 255) * SHADOW.strength;
          if (darken > 0.01 && drawn) {
            for (let channel = 0; channel < 3; channel++) {
              picture.data[at + channel] = (picture.data[at + channel] ?? 0) * (1 - darken);
            }
          }
          // A fruit's pixel is drawn when it is mostly inside the fruit, and, for a dithered one, when the pattern says.
          if ((layer.pixels[at + 3] ?? 0) > 127 && (!layer.dithered || drawn)) {
            picture.data.set([layer.pixels[at] ?? 0, layer.pixels[at + 1] ?? 0, layer.pixels[at + 2] ?? 0, 255], at);
          }
        }
      }
    }
    context.putImageData(picture, 0, 0);
  });
  return canvas;
}

export class SettingsPage {
  private topic: SettingsTopic = "install";
  private view: SettingsView | null = null;
  private readonly topicButtons = new Map<SettingsTopic, HTMLButtonElement>();
  /** The action whose new key is awaited (after a click on its key), or null. */
  private recording: HotkeyAction | null = null;
  private readonly body: HTMLElement;
  private readonly actions: SettingsPageActions;

  constructor(nav: HTMLElement, body: HTMLElement, actions: SettingsPageActions) {
    this.body = body;
    this.actions = actions;
    // While a new key is awaited, the page takes every key first (the viewer's shortcuts and Escape do nothing else).
    window.addEventListener("keydown", (event) => this.recordKey(event), true);
    for (const topic of SETTINGS_TOPICS) {
      const button = makeElement("button", text.settingsPage.topics[topic]);
      button.id = `settings-topic-${topic}`;
      button.addEventListener("click", () => this.showTopic(topic));
      nav.append(button);
      this.topicButtons.set(topic, button);
    }
  }

  /** Shows the parameters as they now are (after each change). */
  show(view: SettingsView): void {
    this.view = view;
    this.render();
  }

  showTopic(topic: SettingsTopic): void {
    this.topic = topic;
    this.recording = null;
    this.render();
  }

  /** Whether a new key is awaited (the page then takes the keys). */
  isRecording(): boolean {
    return this.recording !== null;
  }

  private recordKey(event: KeyboardEvent): void {
    const action = this.recording;
    if (action === null || this.view === null) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === "Escape") {
      this.recording = null;
      this.render();
      return;
    }
    const key = event.key === "Backspace" || event.key === "Delete" ? "" : hotkeyOf(event.key);
    if (key === null) {
      return;
    }
    this.recording = null;
    this.actions.change({ hotkeys: assignHotkey(this.view.settings.hotkeys, action, key) });
  }

  private render(): void {
    for (const [topic, button] of this.topicButtons) {
      button.classList.toggle("selected", topic === this.topic);
    }
    this.body.replaceChildren(makeElement("h2", text.settingsPage.topics[this.topic]));
    const view = this.view;
    if (view === null) {
      return;
    }
    const { settings } = view;
    const words = text.settingsPage;
    switch (this.topic) {
      case "controls": {
        // Two parts, each under its big title: the mouse, then the keyboard.
        this.body.append(
          makeElement("h3", words.mouseTitle),
          this.mouseLayouts(settings.mouseLayout),
          this.mouseLegend(),
          makeElement("p", words.mouseAlways, "muted"),
          this.viewSpeeds(settings.zoomSpeed, settings.panSpeed),
          this.checkbox("space-swaps-drag", words.spaceSwapsDrag, words.spaceSwapsDragHelp, settings.spaceSwapsDrag, (spaceSwapsDrag) =>
            this.actions.change({ spaceSwapsDrag }),
          ),
        );
        const table = makeElement("div", "", "hotkeys");
        for (const action of HOTKEY_ACTIONS) {
          const key = settings.hotkeys[action];
          const button = makeElement("button", key === "" ? words.noKey : hotkeyLabel(key));
          button.id = `hotkey-${action}`;
          if (this.recording === action) {
            button.textContent = words.pressKey;
            button.classList.add("recording");
          }
          button.addEventListener("click", () => {
            this.recording = this.recording === action ? null : action;
            this.render();
          });
          table.append(makeElement("div", words.hotkeyActions[action]), button);
        }
        const reset = makeElement("button", words.resetHotkeys);
        reset.addEventListener("click", () => this.actions.change({ hotkeys: DEFAULT_HOTKEYS }));
        this.body.append(
          makeElement("h3", words.keyboardTitle),
          table,
          reset,
          makeElement("p", words.hotkeysHelp, "muted"),
          makeElement("p", words.escapeKey, "muted"),
        );
        break;
      }
      case "transparency": {
        const controls = makeElement("div", "", "transparency-controls");
        controls.append(
          this.choices(
            words.ditherSize,
            DITHER_SIZES.map((size) => ({ value: size, label: `${size} × ${size}` })),
            settings.ditherSize,
            (ditherSize) => this.actions.change({ ditherSize }),
          ),
          this.choices(
            words.seeThrough,
            SEE_THROUGH_PERCENTS.map((percent) => ({ value: percent, label: `${percent} %` })),
            settings.seeThrough,
            (seeThrough) => this.actions.change({ seeThrough }),
          ),
          makeElement("p", words.transparencyHelp, "muted"),
        );
        const line = makeElement("div", "", "transparency-line");
        line.append(controls, ditherPreview(settings.ditherSize, settings.seeThrough));
        // The credits of the fruit paintings, under them (they are only used here).
        this.body.append(line, makeElement("h3", words.credits));
        for (const credit of words.fruitCredits) {
          this.body.append(makeElement("p", credit, "muted"));
        }
        break;
      }
      case "render":
        this.body.append(
          this.textureSize(settings.textureSize),
          this.choices(
            words.shinyMaterials,
            [{ value: false, label: words.off }, { value: true, label: words.on }],
            settings.shinyMaterials,
            (shinyMaterials) => this.actions.change({ shinyMaterials }),
          ),
          makeElement("p", words.shinyMaterialsHelp, "muted"),
          this.choices(
            words.glass,
            [{ value: false, label: words.off }, { value: true, label: words.on }],
            settings.glass,
            (glass) => this.actions.change({ glass }),
          ),
          makeElement("p", words.glassHelp, "muted"),
          this.choices(
            words.showAllSublayers,
            [{ value: false, label: words.off }, { value: true, label: words.on }],
            settings.showAllSublayers,
            (showAllSublayers) => this.actions.change({ showAllSublayers }),
          ),
          makeElement("p", words.showAllSublayersHelp, "muted"),
          ...(settings.showAllSublayers ? [makeElement("p", words.showAllSublayersWarning, "setting-warning")] : []),
          this.terrainDetail(settings.terrainDetail),
          makeElement("p", words.terrainDetailHelp, "muted"),
        );
        break;
      case "size":
        this.body.append(
          this.choices(
            words.interfaceSize,
            INTERFACE_SIZES.map((size) => ({ value: size, label: `${size} %` })),
            settings.interfaceSize,
            (interfaceSize) => this.actions.change({ interfaceSize }),
          ),
          this.choices(
            words.menuIcons,
            MENU_ICON_SIZES.map((size) => ({ value: size, label: words.menuIconSizes[size] })),
            settings.menuIcons,
            (menuIcons) => this.actions.change({ menuIcons }),
          ),
          makeElement("p", settings.menuIcons === "auto" ? words.menuIconsAuto : words.menuIconsFixed, "muted"),
        );
        break;
      case "window":
        this.body.append(
          this.choices(
            words.infoMaxWidth,
            INFO_MAX_WIDTHS.map((width) => ({ value: width, label: width === 0 ? words.noLimit : `${width} px` })),
            settings.infoMaxWidth,
            (infoMaxWidth) => this.actions.change({ infoMaxWidth }),
          ),
          makeElement("p", words.infoMaxWidthHelp, "muted"),
        );
        break;
      case "save": {
        this.body.append(
          this.folder(words.saveFolder, settings.saveFolder ?? words.notChosen, null),
          makeElement("p", words.saveFolderSoon, "muted"),
          this.choices(words.autosave, [{ value: false, label: words.off }, { value: true, label: words.on }], settings.autosave, (autosave) =>
            this.actions.change({ autosave }),
          ),
          this.choices(
            words.autosaveEvery,
            AUTOSAVE_MINUTES.map((minutes) => ({ value: minutes, label: `${minutes} min` })),
            settings.autosaveMinutes,
            (autosaveMinutes) => this.actions.change({ autosaveMinutes }),
          ),
          makeElement("p", words.autosaveHelp, "muted"),
        );
        break;
      }
      case "history":
        this.body.append(
          this.choices(
            words.historySteps,
            HISTORY_STEPS.map((steps) => ({ value: steps, label: String(steps) })),
            settings.historySteps,
            (historySteps) => this.actions.change({ historySteps }),
          ),
          makeElement("p", words.historyHelp, "muted"),
        );
        break;

      case "storage":
        this.body.append(this.storage());
        break;
      case "language":
        this.body.append(
          this.choices(
            words.dialogueLanguage,
            GAME_LANGUAGES.map((language) => ({ value: language, label: LANGUAGE_NAMES[language] })),
            settings.dialogueLanguage,
            (dialogueLanguage) => this.actions.change({ dialogueLanguage }),
          ),
          makeElement("p", words.dialogueLanguageHelp, "muted"),
        );
        break;
      case "install":
        this.body.append(
          this.folder(words.recompInstallFolder, view.recompInstallFolder ?? words.notChosen, () => this.actions.chooseRecompInstallFolder()),
          makeElement("p", words.recompInstallHelp, "muted"),
        );
        break;
      case "ai":
        this.body.append(...this.aiAssistant());
        break;
      case "about": {
        // The same lines as the patcher's About (ui/aboutTable.ts), then the risky mode, the editor's own.
        this.body.append(
          aboutTable(aboutRows(view.about), { label: ABOUT_WORDS.projectPage, address: PROJECT_PAGE, open: () => this.actions.openProjectPage() }),
          this.riskyZone(view.settings.riskyMode),
        );
        break;
      }
    }
  }

  /** The mouse layouts as cards: a mouse seen from above, with what each button does, and the layout in words. */
  private mouseLayouts(current: MouseLayout): HTMLElement {
    const row = makeElement("div", "", "setting");
    const cards = makeElement("div", "", "mouse-layouts");
    for (const layout of MOUSE_LAYOUTS) {
      const card = makeElement("button", "", "mouse-layout");
      card.id = `mouse-layout-${layout}`;
      card.classList.toggle("pressed", layout === current);
      card.append(mouseLayoutPicture(MOUSE_LAYOUT_BUTTONS[layout]), makeElement("span", text.settingsPage.mouseLayouts[layout]));
      card.addEventListener("click", () => this.actions.change({ mouseLayout: layout }));
      cards.append(card);
    }
    row.append(makeElement("div", text.settingsPage.mouseLayout, "setting-label"), cards);
    return row;
  }

  /**
   * The zoom speed and the move speed: two sliders, and on their right one small test area with a cube (a flat picture,
   * not a 3D view). The wheel zooms the cube exactly as it zooms the view; a drag moves it exactly as a drag moves the
   * view (at 1 ×, what is under the cursor follows it; the cube stays inside the area). Each move of a slider puts the
   * cube back at its first size, in the middle.
   */
  private viewSpeeds(zoom: number, pan: number): HTMLElement {
    const words = text.settingsPage;
    const block = makeElement("div", "", "view-speeds");
    const sliders = makeElement("div", "", "view-speed-sliders");
    const test = makeElement("div", "", "zoom-test");
    test.title = words.speedTest;
    const cube = isometricCube(48);
    test.append(cube, makeElement("span", words.speedTest, "zoom-test-hint"));
    // The cube's apparent size is the inverse of its distance (1: 48 pixels); x and y are pixels from the middle.
    let distance = 1;
    let x = 0;
    let y = 0;
    const showCube = (): void => {
      cube.style.transform = `translate(${x}px, ${y}px) scale(${1 / distance})`;
    };
    const reset = (): void => {
      distance = 1;
      x = 0;
      y = 0;
      showCube();
    };
    const slider = (id: string, range: { readonly min: number; readonly max: number; readonly step: number }, current: number, label: string, save: (value: number) => void): HTMLInputElement => {
      const row = makeElement("div", "", "setting");
      const line = makeElement("div", "", "zoom-speed");
      const input = makeElement("input");
      input.type = "range";
      input.id = id;
      input.min = String(range.min);
      input.max = String(range.max);
      input.step = String(range.step);
      input.value = String(current);
      const value = makeElement("span", words.zoomSpeedValue(current), "zoom-speed-value");
      input.addEventListener("input", () => {
        value.textContent = words.zoomSpeedValue(Number(input.value));
        reset();
      });
      input.addEventListener("change", () => save(Number(input.value)));
      line.append(input, value);
      row.append(makeElement("div", label, "setting-label"), line);
      sliders.append(row);
      return input;
    };
    const zoomSlider = slider("zoom-speed", ZOOM_SPEED, zoom, words.zoomSpeed, (zoomSpeed) => this.actions.change({ zoomSpeed }));
    const panSlider = slider("pan-speed", PAN_SPEED, pan, words.panSpeed, (panSpeed) => this.actions.change({ panSpeed }));
    test.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        distance = Math.min(8, Math.max(0.12, distance * wheelDistanceFactor(event.deltaY, event.deltaMode, Number(zoomSlider.value))));
        showCube();
      },
      { passive: false },
    );
    let last: { x: number; y: number } | null = null;
    test.addEventListener("pointerdown", (event) => {
      last = { x: event.clientX, y: event.clientY };
      test.setPointerCapture(event.pointerId);
      test.classList.add("dragging");
    });
    test.addEventListener("pointermove", (event) => {
      if (last === null) {
        return;
      }
      const speed = Number(panSlider.value);
      const halfWidth = test.clientWidth / 2;
      const halfHeight = test.clientHeight / 2;
      x = Math.min(halfWidth, Math.max(-halfWidth, x + (event.clientX - last.x) * speed));
      y = Math.min(halfHeight, Math.max(-halfHeight, y + (event.clientY - last.y) * speed));
      last = { x: event.clientX, y: event.clientY };
      showCube();
    });
    const stop = (): void => {
      last = null;
      test.classList.remove("dragging");
    };
    test.addEventListener("pointerup", stop);
    test.addEventListener("pointercancel", stop);
    block.append(sliders, test);
    return block;
  }

  /**
   * The terrain detail: a slider over its steps (lightest on the left), and on its right a small 3D preview, a teapot
   * drawn as a big terrain piece is drawn at the step (editor/viewer/detailPreview.ts). The preview follows the slider at
   * once; the setting changes (and the map opens again) only when the slider is let go. On "full", a warning in red
   * under the slider says how heavy it is (measured in Wild).
   */
  private terrainDetail(current: TerrainDetail): HTMLElement {
    const words = text.settingsPage;
    const row = makeElement("div", "", "setting");
    const line = makeElement("div", "", "terrain-detail");
    const controls = makeElement("div", "", "zoom-speed");
    const input = makeElement("input");
    input.type = "range";
    input.id = "terrain-detail";
    input.min = "0";
    input.max = String(TERRAIN_DETAILS.length - 1);
    input.step = "1";
    input.value = String(Math.max(0, TERRAIN_DETAILS.indexOf(current)));
    const value = makeElement("span", words.terrainDetailValue(current), "zoom-speed-value");
    controls.append(input, value);
    const preview = makeElement("div", "", "terrain-detail-preview");
    const caption = makeElement("span", "");
    preview.append(detailPreviewCanvas(), caption);
    const warning = makeElement("p", words.terrainDetailFullWarning, "setting-warning");
    const detailAt = (): TerrainDetail => TERRAIN_DETAILS[Number(input.value)] ?? current;
    const show = (): void => {
      const detail = detailAt();
      warning.hidden = detail !== "full";
      const reduction = previewReductionOf(detail);
      value.textContent = words.terrainDetailValue(detail);
      caption.textContent = words.terrainDetailPreview(reduction);
      drawDetailPreview(reduction);
    };
    input.addEventListener("input", show);
    input.addEventListener("change", () => this.actions.change({ terrainDetail: detailAt() }));
    show();
    line.append(controls, preview);
    row.append(makeElement("div", words.terrainDetail, "setting-label"), line);
    const block = makeElement("div", "");
    block.append(row, warning);
    return block;
  }

  /** The game render's texture size: a slider, in metres of the world for one texture. */
  private textureSize(current: number): HTMLElement {
    const words = text.settingsPage;
    const row = makeElement("div", "", "setting");
    const line = makeElement("div", "", "zoom-speed");
    const slider = makeElement("input");
    slider.type = "range";
    slider.id = "texture-size";
    slider.min = String(TEXTURE_SIZE.min);
    slider.max = String(TEXTURE_SIZE.max);
    slider.step = String(TEXTURE_SIZE.step);
    slider.value = String(current);
    const value = makeElement("span", words.textureSizeValue(current), "zoom-speed-value");
    slider.addEventListener("input", () => {
      value.textContent = words.textureSizeValue(Number(slider.value));
    });
    slider.addEventListener("change", () => this.actions.change({ textureSize: Number(slider.value) }));
    line.append(slider, value);
    row.append(makeElement("div", words.textureSize, "setting-label"), line, makeElement("p", words.textureSizeHelp, "muted"));
    return row;
  }

  /** What the two icons on the buttons mean. */
  private mouseLegend(): HTMLElement {
    const legend = makeElement("div", "", "mouse-legend");
    for (const [name, words] of [["rotate", text.settingsPage.mouseRotate], ["move", text.settingsPage.mousePan]] as const) {
      const item = makeElement("span");
      item.append(icon(name, 16), makeElement("span", words));
      legend.append(item);
    }
    return legend;
  }

  /**
   * The risky mode, last in About, apart in a red frame: its checkbox. Turning it on asks "Are you sure?" first (Yes in
   * red, or Cancel, which leaves it off); turning it off asks nothing.
   */
  private riskyZone(current: boolean): HTMLElement {
    const words = text.settingsPage;
    const zone = makeElement("section", "", "risky-zone");
    const box = this.checkbox("risky-mode", words.riskyMode, words.riskyModeHelp, current, (wanted) => {
      if (!wanted) {
        this.actions.change({ riskyMode: false });
        return;
      }
      askConfirm({ title: words.riskySure, message: words.riskySureText, confirm: words.riskyYes, cancel: text.cancel, danger: true }, (yes) => {
        if (yes) {
          this.actions.change({ riskyMode: true });
        } else {
          const input = zone.querySelector("input");
          if (input !== null) {
            input.checked = false;
          }
        }
      });
    });
    zone.append(makeElement("h3", words.riskyZone), box);
    return zone;
  }

  /** A checkbox and its words, with a line of help below. */
  private checkbox(id: string, label: string, help: string, current: boolean, pick: (value: boolean) => void): HTMLElement {
    const row = makeElement("div", "", "setting");
    const line = makeElement("label", "", "setting-check");
    const box = makeElement("input");
    box.type = "checkbox";
    box.id = id;
    box.checked = current;
    box.addEventListener("change", () => pick(box.checked));
    line.append(box, makeElement("span", label));
    row.append(line, makeElement("p", help, "muted"));
    return row;
  }

  /** A row of choices (buttons, the current one pressed). */
  private choices<T>(
    label: string,
    options: readonly { value: T; label: string }[],
    current: T,
    pick: (value: T) => void,
    direction: "row" | "column" = "row",
  ): HTMLElement {
    const row = makeElement("div", "", "setting");
    const group = makeElement("div", "", `choices ${direction}`);
    for (const option of options) {
      const button = makeElement("button", option.label);
      button.setAttribute("aria-pressed", String(option.value === current));
      button.addEventListener("click", () => pick(option.value));
      group.append(button);
    }
    row.append(makeElement("div", label, "setting-label"), group);
    return row;
  }

  /**
   * The "Storage" topic: the space taken, as one bar in the parts' colours, then each part with its size, its share and,
   * for a cache, its "Clear" button. Measured when the topic opens, and again after each click.
   */
  private storage(): HTMLElement {
    const words = text.settingsPage;
    const whole = makeElement("div", "", "storage");
    whole.append(makeElement("p", words.storageMeasuring, "muted"));
    const fill = (view: StorageView): void => {
      const sum = STORAGE_PARTS.reduce((total, part) => total + view[part], 0);
      const total = makeElement("div", "", "storage-total");
      total.append(makeElement("span", words.storageTotal), makeElement("span", megabytes(sum)));
      const bar = makeElement("div", "", "storage-bar");
      const rows = partsBySize(view).map((part) => {
        if (view[part] > 0) {
          const share = makeElement("span", "", `storage-${part}`);
          share.style.flexGrow = String(view[part]);
          share.title = words.storageParts[part];
          bar.append(share);
        }
        const row = makeElement("div", "", "storage-row");
        const name = makeElement("div");
        name.append(makeElement("b", words.storageParts[part]), makeElement("span", part === "view" && view.viewAtNextStart ? words.storageAtNextStart : words.storageHelp[part]));
        row.append(makeElement("i", "", `storage-${part}`), name, makeElement("span", megabytes(view[part]), "storage-number"), makeElement("span", sharePercent(view[part], sum), "storage-number"));
        if (isClearablePart(part)) {
          const button = makeElement("button", words.storageClear);
          button.disabled = view[part] === 0 || (part === "view" && view.viewAtNextStart);
          button.addEventListener("click", () => {
            button.disabled = true;
            void this.actions.clearStorage(part).then(fill, () => void this.actions.storage().then(fill));
          });
          row.append(button);
        }
        return row;
      });
      whole.replaceChildren(total, bar, ...rows);
    };
    void this.actions.storage().then(fill);
    return whole;
  }

  /**
   * The "AI assistant" topic: the AI apps found on this computer, each linked or not to the editor in one click, then the
   * settings to copy for any other AI app. The apps are read when the topic opens, and again after each click.
   */
  private aiAssistant(): HTMLElement[] {
    const words = text.settingsPage;
    const list = makeElement("div", "", "ai-apps");
    const problem = makeElement("p", "", "ai-problem");
    problem.hidden = true;
    const settings = makeElement("code", "", "ai-settings-text");
    const copy = makeElement("button", "");
    copy.append(icon("copy", 16), document.createTextNode(` ${words.aiCopy}`));
    copy.addEventListener("click", () => {
      void this.actions.copyAiSettings().then(() => {
        copy.replaceChildren(icon("copy", 16), document.createTextNode(` ${words.aiCopied}`));
        window.setTimeout(() => copy.replaceChildren(icon("copy", 16), document.createTextNode(` ${words.aiCopy}`)), 2000);
      });
    });
    const fill = (view: AiAppsView): void => {
      settings.textContent = view.settings;
      list.replaceChildren(
        ...view.apps.map(({ app, state }) => {
          const row = makeElement("div", "", `ai-app ${state}`);
          row.id = `ai-app-${app}`;
          row.append(makeElement("span", words.aiAppNames[app]), makeElement("span", words.aiStates[state], "ai-app-state"));
          if (state === "absent") {
            row.append(makeElement("span"));
          } else {
            const button = makeElement("button", state === "linked" ? words.aiUnlink : words.aiLink);
            button.addEventListener("click", () => {
              button.disabled = true;
              problem.hidden = true;
              this.actions.linkAiApp(app, state !== "linked").then(fill, (error: unknown) => {
                button.disabled = false;
                // The main process's sentence, without Electron's "Error invoking remote method…" before it.
                problem.textContent = String(error instanceof Error ? error.message : error).replace(/^.*?Error: /, "");
                problem.hidden = false;
              });
            });
            row.append(button);
          }
          return row;
        }),
      );
    };
    void this.actions.aiApps().then(fill);
    const other = makeElement("div", "", "ai-settings");
    other.append(settings, copy);
    return [
      makeElement("h3", words.aiLinkTitle),
      makeElement("p", words.aiLinkHelp, "muted"),
      list,
      problem,
      makeElement("p", words.aiLinkNote, "muted"),
      makeElement("h3", words.aiOtherTitle),
      makeElement("p", words.aiOtherHelp, "muted"),
      other,
      makeElement("p", words.aiRisky, "muted"),
    ];
  }

  /** A folder and its "Change…" button; greyed out when `choose` is null (no effect yet). */
  private folder(label: string, path: string, choose: (() => void) | null): HTMLElement {
    const row = makeElement("div", "", choose === null ? "setting disabled" : "setting");
    const button = makeElement("button", text.change);
    button.disabled = choose === null;
    if (choose !== null) {
      button.addEventListener("click", choose);
    }
    const line = makeElement("div", "", "folder-line");
    line.append(makeElement("span", path, "folder-path"), button);
    row.append(makeElement("div", label, "setting-label"), line);
    return row;
  }
}
