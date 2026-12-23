/**
 * The Import environment's window: the user's own 3D models (STL files) made into voxel pieces of the mod. As Export,
 * one large card over a grey back, split in two: at the left the models of the mod and the model being made (its
 * elements, one STL file each in one material, its size, its cell size), at the right a 3D view of its own that shows
 * the model and, after "Voxelize", the piece as the game will show it (core/voxel/meshPiece.ts, meshed as the game's
 * pieces: editor/viewer/pieceMesh.ts).
 *
 * "Add to the mod" keeps the model in the mod (modDocument.ts `withModel`): its triangles in metres, its bottom centre
 * at the piece's origin. Create then places it from the catalogue ("Imported models"), and the export writes it for
 * Kongrade Patcher, which makes the same voxels at install (modExport.ts, the "model" source).
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { icon } from "../../ui/icons.ts";
import { askConfirm } from "../../ui/confirmDialog.ts";
import { readStl } from "../../core/formats/stl.ts";
import { buildMeshPiece, MESH_PIECE_MAX_SAMPLES, meshSampleCount, openEdgeCount } from "../../core/voxel/meshPiece.ts";
import { buildShapedPieceMesh } from "../viewer/shapedPieceMesh.ts";
import {
  decodeTriangles,
  encodeTriangles,
  modelKey,
  PIECE_CELL_SIZES,
  MODEL_CELL_SIZE_ADVISED,
  pieceTypeOf,
  MODEL_ELEMENTS_MAX,
  modelsOf,
  withModel,
  withoutModel,
  type ImportedModel,
  type ModDocument,
} from "../viewer/modDocument.ts";
import { text } from "./strings.ts";

export interface ImportPageParts {
  readonly side: HTMLElement;
  readonly view: HTMLElement;
  /** The session's mod (null: none yet). */
  readonly document: () => ModDocument | null;
  /** Puts the changed mod in place (one step of Create's history). */
  readonly changeDocument: (next: ModDocument) => void;
  /** Opens the material window for a slot; resolves with the choice, or null. */
  readonly chooseMaterial: (slot: string, palette: string | null) => Promise<{ slot: string; palette: string } | null>;
  /** The colour a material slot is drawn in (as View and Create draw the terrain without textures). */
  readonly materialColor: (slot: string) => THREE.Color;
  /** The "Edible" tag of the game's material a slot takes in a palette (hidden when DK does not eat it). */
  readonly edibleMark: (slot: string, palette: string | null) => HTMLElement;
  /** The sheet of the game's material a slot takes in a palette (the material window's facts). */
  readonly materialInfo: (slot: string, palette: string | null) => HTMLElement;
  readonly status: (message: string) => void;
}

export interface ImportPage {
  /** Shows the mod's models again (on the way into Import, after a session was opened). */
  refresh(): void;
  /** Opens a model of the mod to change it (Create's "Edit in Import"). */
  edit(id: string): void;
}

/** An element being made: its file's triangles as read (in the file's units, its own axes). */
interface DraftElement {
  readonly name: string;
  readonly material: string;
  readonly palette: string | null;
  readonly raw: Float32Array;
  readonly openEdges: number;
}

interface Draft {
  /** The model of the mod it changes (null: a new one). */
  readonly id: string | null;
  readonly name: string;
  readonly cellSize: number;
  readonly scale: number;
  readonly up: "y" | "z";
  readonly elements: readonly DraftElement[];
}

const DEFAULT_MATERIAL = "Rock_Type_00";
const EMPTY_DRAFT: Draft = { id: null, name: "", cellSize: MODEL_CELL_SIZE_ADVISED, scale: 1, up: "y", elements: [] };

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, content = "", className = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.textContent = content;
  if (className !== "") {
    made.className = className;
  }
  return made;
}

/**
 * The draft's elements in metres, in the piece's frame: turned so that the chosen axis is up, scaled, then moved so
 * that the bottom centre of all of them is at the origin (where Create puts the copy's place).
 */
export function placedTriangles(draft: Pick<Draft, "scale" | "up" | "elements">): Float32Array[] {
  const turned = draft.elements.map(({ raw }) => {
    const out = new Float32Array(raw.length);
    for (let index = 0; index < raw.length; index += 3) {
      const x = raw[index] ?? 0;
      const y = raw[index + 1] ?? 0;
      const z = raw[index + 2] ?? 0;
      // Z up: the file's Z becomes the height, its Y comes toward the viewer.
      out[index] = x * draft.scale;
      out[index + 1] = (draft.up === "z" ? z : y) * draft.scale;
      out[index + 2] = (draft.up === "z" ? -y : z) * draft.scale;
    }
    return out;
  });
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const triangles of turned) {
    triangles.forEach((value, index) => {
      const axis = index % 3;
      low[axis] = Math.min(low[axis] ?? Infinity, value);
      high[axis] = Math.max(high[axis] ?? -Infinity, value);
    });
  }
  if (!Number.isFinite(low[0])) {
    return turned;
  }
  const shift = [((low[0] ?? 0) + (high[0] ?? 0)) / 2, low[1] ?? 0, ((low[2] ?? 0) + (high[2] ?? 0)) / 2];
  for (const triangles of turned) {
    for (let index = 0; index < triangles.length; index++) {
      triangles[index] = (triangles[index] ?? 0) - (shift[index % 3] ?? 0);
    }
  }
  return turned;
}

export function setUpImportPage(parts: ImportPageParts): ImportPage {
  let draft: Draft = EMPTY_DRAFT;
  let showModel = true;
  let showVoxels = true;

  // ---------- its own 3D view ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  parts.view.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3f4f6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(30, 60, 20);
  scene.add(sun);
  const grid = new THREE.GridHelper(200, 200, 0x9aa0aa, 0xd4d7dc);
  scene.add(grid);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 5000);
  camera.position.set(14, 10, 18);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.screenSpacePanning = true;
  controls.target.set(0, 2, 0);
  const modelGroup = new THREE.Group();
  const voxelGroup = new THREE.Group();
  scene.add(modelGroup, voxelGroup);

  // The view's toggles: the model, the voxels.
  const toggles = makeElement("div", "", "import-view-toggles");
  const toggle = (label: string, pressed: () => boolean, set: (value: boolean) => void): HTMLButtonElement => {
    const button = makeElement("button", label, "import-toggle");
    const show = (): void => {
      button.classList.toggle("pressed", pressed());
      button.setAttribute("aria-pressed", String(pressed()));
    };
    button.addEventListener("click", () => {
      set(!pressed());
      show();
      showGroups();
    });
    show();
    return button;
  };
  toggles.append(
    toggle(text.importPage.showModel, () => showModel, (value) => (showModel = value)),
    toggle(text.importPage.showVoxels, () => showVoxels, (value) => (showVoxels = value)),
  );
  parts.view.append(toggles);

  function showGroups(): void {
    modelGroup.visible = showModel;
    voxelGroup.visible = showVoxels;
    // The model is see-through while the voxels show, so that both can be compared.
    for (const child of modelGroup.children) {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.transparent = showVoxels && voxelGroup.children.length > 0;
        child.material.opacity = child.material.transparent ? 0.35 : 1;
        child.material.depthWrite = !child.material.transparent;
        child.material.needsUpdate = true;
      }
    }
  }

  function clearGroup(group: THREE.Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }

  function drawModel(frame: boolean): void {
    clearGroup(modelGroup);
    clearGroup(voxelGroup);
    const placed = placedTriangles(draft);
    placed.forEach((triangles, index) => {
      const element = draft.elements[index];
      if (element === undefined) {
        return;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(triangles, 3));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: parts.materialColor(element.material), roughness: 0.85, side: THREE.DoubleSide }));
      modelGroup.add(mesh);
    });
    showGroups();
    if (frame) {
      frameModel();
    }
  }

  function frameModel(): void {
    const box = new THREE.Box3().setFromObject(modelGroup);
    if (box.isEmpty()) {
      return;
    }
    const size = box.getSize(new THREE.Vector3()).length();
    const center = box.getCenter(new THREE.Vector3());
    controls.target.copy(center);
    camera.position.copy(center).add(new THREE.Vector3(0.7, 0.5, 0.9).multiplyScalar(Math.max(size, 2)));
    camera.near = Math.max(0.01, size / 1000);
    camera.far = Math.max(1000, size * 20);
    camera.updateProjectionMatrix();
  }

  function voxelize(): void {
    if (draft.elements.length === 0) {
      parts.status(text.importPage.needsFiles);
      return;
    }
    parts.status(text.importPage.voxelizing);
    // Let the status show before the work (it holds the window for a moment).
    window.setTimeout(() => {
      const started = performance.now();
      try {
        const placed = placedTriangles(draft);
        const piece = buildMeshPiece(
          placed.map((triangles, index) => ({ triangles, material: draft.elements[index]?.material ?? DEFAULT_MATERIAL })),
          draft.cellSize,
        );
        const mesh = buildShapedPieceMesh("import", piece);
        clearGroup(voxelGroup);
        for (const part of mesh.materials) {
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
          geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
          geometry.computeVertexNormals();
          voxelGroup.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: parts.materialColor(part.name), roughness: 0.9 })));
        }
        showGroups();
        parts.status(text.importPage.voxelized((performance.now() - started) / 1000));
      } catch (error: unknown) {
        parts.status(error instanceof Error ? error.message : String(error));
      }
    }, 30);
  }

  function resize(): void {
    const width = parts.view.clientWidth;
    const height = parts.view.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(parts.view);
  renderer.setAnimationLoop(() => {
    // Only while the page shows (another environment hides it).
    if (parts.view.clientWidth === 0) {
      return;
    }
    controls.update();
    renderer.render(scene, camera);
  });

  // ---------- reading files ----------
  async function addFiles(files: readonly File[]): Promise<void> {
    const added: DraftElement[] = [];
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith(".stl")) {
        parts.status(text.importPage.notStl(file.name));
        continue;
      }
      try {
        const raw = readStl(new Uint8Array(await file.arrayBuffer()));
        added.push({ name: file.name.replace(/\.stl$/i, ""), material: DEFAULT_MATERIAL, palette: null, raw, openEdges: openEdgeCount(raw) });
      } catch (error: unknown) {
        parts.status(text.importPage.readError(file.name, error instanceof Error ? error.message : String(error)));
      }
    }
    if (added.length === 0) {
      return;
    }
    const elements = [...draft.elements, ...added].slice(0, MODEL_ELEMENTS_MAX);
    draft = { ...draft, name: draft.name === "" ? (added[0]?.name ?? "") : draft.name, elements };
    drawModel(true);
    showSide();
  }
  const fileInput = makeElement("input");
  fileInput.type = "file";
  fileInput.accept = ".stl";
  fileInput.multiple = true;
  fileInput.hidden = true;
  fileInput.addEventListener("change", () => {
    void addFiles([...(fileInput.files ?? [])]);
    fileInput.value = "";
  });
  for (const target of [parts.side, parts.view]) {
    target.addEventListener("dragover", (event) => {
      if (event.dataTransfer?.types.includes("Files") === true) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }
    });
    target.addEventListener("drop", (event) => {
      if (event.dataTransfer !== null && event.dataTransfer.files.length > 0) {
        event.preventDefault();
        void addFiles([...event.dataTransfer.files]);
      }
    });
  }

  // ---------- the side ----------
  function placedSize(): THREE.Vector3 | null {
    const box = new THREE.Box3();
    for (const triangles of placedTriangles(draft)) {
      for (let index = 0; index < triangles.length; index += 3) {
        box.expandByPoint(new THREE.Vector3(triangles[index], triangles[index + 1], triangles[index + 2]));
      }
    }
    return box.isEmpty() ? null : box.getSize(new THREE.Vector3());
  }

  /** The model as the mod held it when it was opened or saved here (its materials can be changed in Create's Properties). */
  let openedModel: ImportedModel | null = null;

  function open(model: ImportedModel | null): void {
    openedModel = model;
    draft =
      model === null
        ? EMPTY_DRAFT
        : {
            id: model.id,
            name: model.name,
            cellSize: model.cellSize,
            // Kept in metres, already turned and centred.
            scale: 1,
            up: "y",
            elements: model.elements.map((element) => {
              const raw = decodeTriangles(element.triangles);
              return { name: element.name, material: element.material, palette: element.palette, raw, openEdges: openEdgeCount(raw) };
            }),
          };
    drawModel(true);
    showSide();
  }

  function save(): void {
    const mod = parts.document();
    if (mod === null) {
      parts.status(text.importPage.noMod);
      return;
    }
    if (draft.elements.length === 0) {
      parts.status(text.importPage.needsFiles);
      return;
    }
    const name = draft.name.trim() === "" ? text.importPage.defaultName : draft.name.trim().slice(0, 60);
    const placed = placedTriangles(draft);
    const made = withModel(mod, {
      ...(draft.id === null ? {} : { id: draft.id }),
      name,
      cellSize: draft.cellSize,
      elements: draft.elements.map((element, index) => ({
        name: element.name.slice(0, 60),
        material: element.material,
        palette: element.palette,
        triangles: encodeTriangles(placed[index] ?? new Float32Array()),
      })),
    });
    const wasNew = draft.id === null;
    parts.changeDocument(made.document);
    // From now on, the draft is that model (in metres, centred): Save changes it again.
    open(modelsOf(made.document).find((model) => model.id === made.id) ?? null);
    parts.status(wasNew ? text.importPage.addedToMod(name) : text.importPage.savedInMod(name));
  }

  async function chooseMaterial(index: number): Promise<void> {
    const element = draft.elements[index];
    if (element === undefined) {
      return;
    }
    const choice = await parts.chooseMaterial(element.material, element.palette);
    if (choice === null) {
      return;
    }
    draft = { ...draft, elements: draft.elements.map((each, at) => (at === index ? { ...each, material: choice.slot, palette: choice.palette } : each)) };
    drawModel(false);
    showSide();
  }

  function section(title: string): HTMLElement {
    return makeElement("h3", title, "import-section");
  }

  function modelsList(mod: ModDocument): HTMLElement[] {
    const words = text.importPage;
    const models = modelsOf(mod);
    const list = makeElement("div", "", "import-models");
    if (models.length === 0) {
      list.append(makeElement("p", words.noModels, "muted"));
    }
    for (const model of models) {
      const row = makeElement("div", "", "import-model-row");
      row.classList.toggle("selected", model.id === draft.id);
      const name = makeElement("button", model.name, "import-model-name");
      name.title = words.editModel;
      name.addEventListener("click", () => open(model));
      const remove = makeElement("button", "", "icon-button small import-remove");
      remove.append(icon("trash", 14));
      remove.title = words.deleteModel;
      remove.addEventListener("click", () => {
        const current = parts.document();
        if (current === null) {
          return;
        }
        const copies = current.placements.filter((placement) => placement.assetKey === modelKey(model.id)).length;
        askConfirm(
          { title: words.deleteModel, message: words.confirmDelete(model.name, copies), confirm: words.deleteModel, cancel: words.cancel, danger: true },
          (yes) => {
            const now = parts.document();
            if (!yes || now === null) {
              return;
            }
            parts.changeDocument(withoutModel(now, model.id));
            if (draft.id === model.id) {
              open(null);
            } else {
              showSide();
            }
          },
        );
      });
      row.append(icon("voxel", 14), name, makeElement("span", text.builtIns.imported(model.elements.length, model.cellSize), "muted import-model-detail"), remove);
      list.append(row);
    }
    const fresh = makeElement("button", "", "import-new");
    fresh.append(icon("add", 14), words.newModel);
    fresh.addEventListener("click", () => open(null));
    return [section(words.inMod), list, fresh];
  }

  function draftForm(): HTMLElement[] {
    const words = text.importPage;
    const shown: HTMLElement[] = [section(draft.id === null ? words.model : words.editing(draft.name))];
    // Its name.
    const nameRow = makeElement("label", "", "import-row");
    const name = makeElement("input");
    name.type = "text";
    name.maxLength = 60;
    name.value = draft.name;
    name.placeholder = words.defaultName;
    name.addEventListener("input", () => {
      draft = { ...draft, name: name.value };
    });
    nameRow.append(makeElement("span", words.name, "import-label"), name);
    shown.push(nameRow);
    // Its elements.
    shown.push(makeElement("h4", words.files, "import-subsection"));
    const elements = makeElement("div", "", "import-elements");
    if (draft.elements.length === 0) {
      elements.append(makeElement("p", words.dropHere, "muted import-drop"));
    }
    draft.elements.forEach((element, index) => {
      const row = makeElement("div", "", "import-element");
      const material = makeElement("button", "", "import-material");
      const swatch = makeElement("span", "", "list-swatch");
      swatch.style.background = `#${parts.materialColor(element.material).getHexString()}`;
      material.append(swatch, makeElement("span", element.material), parts.edibleMark(element.material, element.palette));
      material.title = words.materialHelp;
      material.addEventListener("click", () => void chooseMaterial(index));
      const remove = makeElement("button", "", "icon-button small import-remove");
      remove.append(icon("close", 14));
      remove.title = words.removeElement;
      remove.addEventListener("click", () => {
        draft = { ...draft, elements: draft.elements.filter((_, at) => at !== index) };
        drawModel(false);
        showSide();
      });
      const facts = makeElement("div", "", "import-element-facts");
      facts.append(makeElement("span", element.name, "import-element-name"), makeElement("span", words.triangles(element.raw.length / 9), "muted"));
      if (element.openEdges > 0) {
        facts.append(makeElement("span", words.openEdges(element.openEdges), "import-warning"));
      }
      row.append(facts, material, remove);
      elements.append(row, parts.materialInfo(element.material, element.palette));
    });
    const add = makeElement("button", "", "import-add");
    add.append(icon("add", 14), words.addFiles);
    add.title = words.addFilesHelp;
    add.addEventListener("click", () => fileInput.click());
    shown.push(elements, add);
    // Its size: the file's units, its up axis.
    shown.push(makeElement("h4", words.size, "import-subsection"));
    const scaleRow = makeElement("label", "", "import-row");
    const scale = makeElement("input");
    scale.type = "number";
    scale.min = "0.0001";
    scale.step = "any";
    scale.value = String(draft.scale);
    scale.title = words.scaleHelp;
    scale.addEventListener("change", () => {
      const value = Number(scale.value);
      if (Number.isFinite(value) && value > 0) {
        draft = { ...draft, scale: value };
        drawModel(true);
        showSide();
      }
    });
    scaleRow.append(makeElement("span", words.scale, "import-label"), scale);
    const upRow = makeElement("label", "", "import-row");
    const up = makeElement("select");
    for (const [value, label] of [["y", words.upY], ["z", words.upZ]] as const) {
      const option = makeElement("option", label);
      option.value = value;
      up.append(option);
    }
    up.value = draft.up;
    up.addEventListener("change", () => {
      draft = { ...draft, up: up.value === "z" ? "z" : "y" };
      drawModel(true);
      showSide();
    });
    upRow.append(makeElement("span", words.upAxis, "import-label"), up);
    shown.push(scaleRow, upRow);
    const size = placedSize();
    if (size !== null) {
      shown.push(makeElement("p", words.dimensions(size.x, size.y, size.z), "muted import-note"));
    }
    // Its cell size, and the grid it makes.
    const cellRow = makeElement("label", "", "import-row");
    const cell = makeElement("select");
    cell.title = words.cellSizeHelp;
    for (const metres of PIECE_CELL_SIZES) {
      const option = makeElement("option", words.cell(metres, metres === MODEL_CELL_SIZE_ADVISED));
      option.value = String(metres);
      cell.append(option);
    }
    cell.value = String(draft.cellSize);
    cell.addEventListener("change", () => {
      draft = { ...draft, cellSize: Number(cell.value) };
      clearGroup(voxelGroup);
      showGroups();
      showSide();
    });
    cellRow.append(makeElement("span", words.cellSize, "import-label"), cell);
    shown.push(cellRow, makeElement("p", text.cellType(draft.cellSize, pieceTypeOf(draft.cellSize)), "muted import-note"));
    let tooLarge = false;
    if (draft.elements.length > 0) {
      const samples = meshSampleCount(
        placedTriangles(draft).map((triangles) => ({ triangles, material: DEFAULT_MATERIAL })),
        draft.cellSize,
      );
      tooLarge = samples > MESH_PIECE_MAX_SAMPLES;
      shown.push(makeElement("p", tooLarge ? `${words.samples(samples)} · ${words.tooLarge}` : words.samples(samples), tooLarge ? "import-warning import-note" : "muted import-note"));
    }
    // What to do with it.
    const actions = makeElement("div", "", "import-actions");
    const preview = makeElement("button", words.voxelize, "import-voxelize");
    preview.title = words.voxelizeHelp;
    preview.disabled = draft.elements.length === 0 || tooLarge;
    preview.addEventListener("click", voxelize);
    const keep = makeElement("button", draft.id === null ? words.addToMod : words.saveInMod, "primary import-save");
    keep.disabled = draft.elements.length === 0 || tooLarge || parts.document() === null;
    keep.addEventListener("click", save);
    actions.append(preview, keep);
    shown.push(actions);
    return shown;
  }

  function showSide(): void {
    const mod = parts.document();
    parts.side.replaceChildren(makeElement("h2", text.importPage.title), makeElement("p", text.importPage.help, "muted import-help"));
    if (mod === null) {
      parts.side.append(makeElement("p", text.importPage.noMod, "import-warning"));
    } else {
      parts.side.append(...modelsList(mod));
    }
    parts.side.append(...draftForm(), fileInput);
  }

  showSide();
  return {
    refresh(): void {
      // A model being changed that the mod no longer has (undone, another session): a new one.
      const mod = parts.document();
      if (draft.id !== null && (mod === null || !modelsOf(mod).some((model) => model.id === draft.id))) {
        draft = EMPTY_DRAFT;
        openedModel = null;
        drawModel(false);
      }
      // Its materials changed in Create's Properties since it was opened here: the draft takes them.
      const saved = draft.id === null || mod === null ? undefined : modelsOf(mod).find((model) => model.id === draft.id);
      if (saved !== undefined && openedModel !== null && saved !== openedModel) {
        const before = openedModel;
        draft = {
          ...draft,
          elements: draft.elements.map((element, index) => {
            const was = before.elements[index];
            const now = saved.elements[index];
            return was !== undefined && now !== undefined && (was.material !== now.material || was.palette !== now.palette)
              ? { ...element, material: now.material, palette: now.palette }
              : element;
          }),
        };
        openedModel = saved;
        drawModel(false);
      }
      showSide();
      resize();
    },
    edit(id: string): void {
      const mod = parts.document();
      const model = mod === null ? undefined : modelsOf(mod).find((candidate) => candidate.id === id);
      if (model !== undefined) {
        open(model);
      }
    },
  };
}
