/**
 * The environment menu, at the left end of the menu bar: what the editor is for right now (View,
 * Create, Script, Export and Import). The button shows the environment's picture, its name and a
 * small arrow, in the environment's own colour (style.css, `--environment-<id>`), so that each one is told apart at a
 * glance; a click unrolls the list of environments.
 */

import { icon, type IconName } from "../../ui/icons.ts";
import { ENVIRONMENTS, type Environment } from "../viewer/editModes.ts";
import { text } from "./strings.ts";

/** The picture of each environment. */
const PICTURES: Readonly<Record<Environment, IconName>> = { view: "eye", create: "modifier", script: "script", export: "export", import: "voxel" };

/** The face of a button for an environment: its picture and its name, in its colour. */
function fill(button: HTMLButtonElement, environment: Environment): void {
  button.replaceChildren(icon(PICTURES[environment], 18));
  const name = document.createElement("span");
  name.textContent = text.environments[environment];
  button.append(name);
  for (const other of ENVIRONMENTS) {
    button.classList.toggle(`environment-${other}`, other === environment);
  }
}

/**
 * Builds the menu in its button and its list (from index.html); `choose` is called when an environment is picked.
 * Returns a function that shows another environment as the current one.
 */
export function setUpEnvironmentMenu(
  button: HTMLButtonElement,
  list: HTMLElement,
  current: Environment,
  choose: (environment: Environment) => void,
): (environment: Environment) => void {
  const show = (environment: Environment): void => {
    fill(button, environment);
    const chevron = icon("chevronDown", 14);
    chevron.classList.add("chevron");
    button.append(chevron);
    for (const choice of list.querySelectorAll<HTMLButtonElement>(".environment-choice")) {
      choice.classList.toggle("pressed", choice.dataset["environment"] === environment);
    }
  };
  button.title = text.environmentHelp;
  list.replaceChildren(
    ...ENVIRONMENTS.map((environment) => {
      const choice = document.createElement("button");
      choice.className = "menu-item environment-choice";
      choice.setAttribute("role", "menuitem");
      choice.dataset["environment"] = environment;
      fill(choice, environment);
      choice.addEventListener("click", () => {
        list.hidden = true;
        show(environment);
        choose(environment);
      });
      return choice;
    }),
  );
  button.addEventListener("click", () => {
    list.hidden = !list.hidden;
  });
  document.addEventListener("pointerdown", (event) => {
    const anchor = list.parentElement;
    if (!list.hidden && event.target instanceof Node && anchor !== null && !anchor.contains(event.target)) {
      list.hidden = true;
    }
  });
  show(current);
  return show;
}
