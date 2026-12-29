/**
 * The menu of the environments, at the left end of the menu bar: View, Create, Script, Voxelize and Export.
 * The button shows the environment in use: its picture, its name and its own colour. A click opens the list.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type Environment, ENVIRONMENTS } from "../../viewer/screen/environments.ts";
import { text } from "../strings.ts";

/** The picture of each environment. */
const PICTURES: Readonly<Record<Environment, IconName>> = { view: "eye", create: "modifier", script: "script", voxelize: "voxel", export: "export" };

/** What the button of an environment shows: its picture and its name, in its colour. */
function fill(button: HTMLButtonElement, environment: Environment): void {
  button.replaceChildren(icon(PICTURES[environment], 18));
  const name = makeElement("span", text.environments[environment]);
  button.append(name);
  for (const other of ENVIRONMENTS) {
    button.classList.toggle(`environment-${other}`, other === environment);
  }
}

/**
 * Fills the menu. `choose` is called when the user picks an environment. The function returned shows another
 * environment as the current one.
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
      const choice = makeElement("button", "", "menu-item environment-choice");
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
