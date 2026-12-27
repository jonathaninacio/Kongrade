/**
 * Changes the order of the mods: the user drags a card by its grip, inside its own chain.
 */

import { api } from "../patcherApi.ts";
import { showStatusAgain, takeAnswer } from "../shownStatus.ts";

interface DraggedCard {
  readonly card: HTMLElement;
  /** The map of the chain of the card. */
  readonly map: string;
}

/** The mandatory mod is always the first one, so its card never moves. */
const MOVABLE_CARD = ".mod-card:not(.mandatory)";

let dragged: DraggedCard | null = null;

export function isDragging(): boolean {
  return dragged !== null;
}

/** Only the grip starts a drag, so that the user can still select and scroll the description. */
export function makeDraggable(card: HTMLElement, grip: HTMLElement): void {
  grip.addEventListener("pointerdown", () => {
    card.draggable = true;
  });
  grip.addEventListener("pointerup", () => {
    card.draggable = false;
  });
  card.addEventListener("dragstart", (event) => startDrag(card, event));
  card.addEventListener("dragend", () => {
    card.draggable = false;
    card.classList.remove("dragging");
    if (dragged !== null) {
      // The card was not dropped in its chain, so every card goes back to its place.
      dragged = null;
      showStatusAgain();
    }
  });
}

function startDrag(card: HTMLElement, event: DragEvent): void {
  const map = card.closest<HTMLElement>(".map-chain")?.dataset["map"];
  if (map === undefined) {
    event.preventDefault();
    return;
  }
  dragged = { card, map };
  card.classList.add("dragging");
  if (event.dataTransfer !== null) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", card.dataset["id"] ?? "");
  }
}

/** Lets the cards of a chain change places in its list. */
export function acceptDrops(list: HTMLElement, map: string): void {
  list.addEventListener("dragover", (event) => {
    if (dragged?.map === map) {
      event.preventDefault();
      moveCard(list, dragged.card, event.clientY);
    }
  });
  list.addEventListener("drop", (event) => {
    if (dragged?.map === map) {
      event.preventDefault();
      dragged = null;
      const ids = [...list.querySelectorAll<HTMLElement>(MOVABLE_CARD)].map((card) => card.dataset["id"] ?? "");
      void api.reorder(map, ids).then(takeAnswer);
    }
  });
}

/** Puts the dragged card before the first card whose middle is under the mouse. */
function moveCard(list: HTMLElement, card: HTMLElement, mouseY: number): void {
  const others = [...list.querySelectorAll<HTMLElement>(`${MOVABLE_CARD}:not(.dragging)`)];
  const next = others.find((other) => {
    const { top, height } = other.getBoundingClientRect();
    return mouseY < top + height / 2;
  });
  if (next === undefined) {
    list.append(card);
  } else if (next !== card.nextElementSibling) {
    list.insertBefore(card, next);
  }
}
