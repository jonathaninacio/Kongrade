/**
 * The zone that takes the files of a 3D model. It is one control: files are dropped on it, or a click opens the window
 * that chooses them.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";

export interface DropZone {
  readonly size: "large" | "small";
  readonly iconName: IconName;
  readonly title: string;
  readonly note: string;
}

const ICON_SIZES = { large: 40, small: 18 } as const;

/** `take` gets the files. */
export function dropZone({ size, iconName, title, note }: DropZone, take: (files: readonly File[]) => void): HTMLElement {
  const zone = makeElement("button", "", `drop-zone ${size}`);
  zone.type = "button";
  const label = makeElement("span");
  label.append(makeElement("b", title), makeElement("small", note));
  zone.append(icon(iconName, ICON_SIZES[size]), label);
  const chooser = fileChooser(take);
  zone.addEventListener("click", () => chooser.click());
  acceptDrop(zone, take);
  return zone;
}

/** The window of the system that chooses files. It opens with a click on this field, that the page does not show. */
function fileChooser(take: (files: readonly File[]) => void): HTMLInputElement {
  const chooser = makeElement("input");
  chooser.type = "file";
  chooser.accept = ".stl";
  chooser.multiple = true;
  chooser.addEventListener("change", () => take([...(chooser.files ?? [])]));
  return chooser;
}

function acceptDrop(zone: HTMLElement, take: (files: readonly File[]) => void): void {
  zone.addEventListener("dragover", (event) => {
    if (hasFiles(event) && event.dataTransfer !== null) {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "copy";
      zone.classList.add("over");
    }
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("over"));
  zone.addEventListener("drop", (event) => {
    zone.classList.remove("over");
    if (event.dataTransfer !== null && event.dataTransfer.files.length > 0) {
      event.preventDefault();
      take([...event.dataTransfer.files]);
    }
  });
}

/**
 * While files are dragged over the page, all its zones light up. The class "files-dragged" of the page says so. A file
 * that is dropped beside a zone does nothing.
 */
export function showZonesDuringDrag(page: HTMLElement): void {
  const setDragged = (isDragged: boolean): boolean => page.classList.toggle("files-dragged", isDragged);
  page.addEventListener("dragover", (event) => {
    if (hasFiles(event) && event.dataTransfer !== null) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    }
  });
  page.addEventListener("dragenter", (event) => setDragged(hasFiles(event)));
  page.addEventListener("dragleave", ({ relatedTarget }) => {
    if (!(relatedTarget instanceof Node && page.contains(relatedTarget))) {
      setDragged(false);
    }
  });
  page.addEventListener("drop", (event) => {
    event.preventDefault();
    setDragged(false);
  });
}

function hasFiles({ dataTransfer }: DragEvent): boolean {
  return dataTransfer?.types.includes("Files") === true;
}
