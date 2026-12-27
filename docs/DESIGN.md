# Design charter

This page describes the look of Kongrade Editor and Kongrade Patcher. Read it before you add or draw anything.

## The rules

1. **Use tokens only.** A token is a named value, such as `--panel` or `--space-8`. A rule never has a colour, a size of text, a
   corner, a shadow or a space written by hand.
2. **Take the nearest token.** A new token is the last choice, and this page must describe it.
3. **One meaning has one colour, everywhere.** It is the same in the page, in the 3D view and in the pictures.
4. **Stay light and quiet.** White panels float over a light grey window. A strong colour always means something.
5. **View and Create are twins.** The Properties of Create show everything that View shows for the same element, then what can be
   changed.
6. **A drag never selects text.** Only what a user may want to copy can be selected: the Properties, the error messages, the
   message of the status bar, and the fields.

Some values can stay as they are: `0`, `1px` for a thin line, `50%`, the percentages, and the sizes inside one drawing.

## Where things are

| File | What it has |
|---|---|
| `ui/tokens.css` | The tokens that both apps use. |
| `ui/components.css` | The components that both apps use. |
| `ui/icons.ts` | The icons. |
| `ui/dialog.ts`, `ui/confirmDialog.ts` | The windows that ask something. |
| `editor/renderer/styles/theme.css` | The tokens of the editor alone. |
| `editor/renderer/styles/`, `patcher/renderer/styles/` | One style sheet for each part of the page. |
| `editor/renderer/theme.ts` | The tokens that the 3D view reads when the page starts. |

Two tests check the rules: `tests/app/spacing.test.ts` and `tests/patcher/patcherPage.test.ts`.

## Colours

### Backgrounds, lines and texts

| Token | Value | Use |
|---|---|---|
| `--window` | `#eef0f3` | The window, behind everything. |
| `--panel` | `#ffffff` | Panels and buttons. |
| `--panel-glass` | white, 97 % | What floats over the 3D view. |
| `--panel-veil` | white, 94 % | A veil over a card. |
| `--scrim` | blue-grey, 18 % | What is behind a dialog. |
| `--soft` | `#f4f5f8` | Quiet backgrounds, and a button under the mouse. |
| `--status` | `#e4e7ec` | The status bar. |
| `--pressed` | `#e4e6ea` | What is pressed or selected. |
| `--hover` | `#d6d9e0` | A grey button under the mouse. |
| `--line` | `#e1e4e9` | Borders. |
| `--line-strong` | `#c9ccd3` | The border of what is pressed. |
| `--line-dark` | black, 12 % | The edge of a colour square. |
| `--faint` | `#9aa1ad` | The outline of a chosen card. |
| `--muted` | `#6b7280` | Secondary texts, and icons. |
| `--text-soft` | `#3b4252` | Raw values and code. |
| `--text` | `#1f2430` | The main text. |
| `--on-colour` | `#ffffff` | A text on a strong colour. |

### States

| Token | Value | Use |
|---|---|---|
| `--accent`, `--accent-strong`, `--accent-soft` | `#2f6fde`, `#255bb8`, `#e6eefc` | The main action, the focus, the links. |
| `--info` | `#3b82d9` | The tags of the view, and the areas. |
| `--success`, `--success-text`, `--success-soft` | `#2fa35a`, `#1d6b3a`, `#e6f6ec` | What went well, and what adds something. |
| `--danger`, `--danger-text`, `--danger-soft` | `#d0463c`, `#a1221e`, `#fdecec` | What is wrong, and what takes something away. |

### The game and the mods

| Token | Value | Use |
|---|---|---|
| `--original` | `#6a5fd8` | The game as it is. |
| `--mod`, `--mod-soft` | `#e5322d`, `#fdebea` | A mod, and what it changes. |
| `--added`, `--added-text`, `--added-soft` | `#e08a14`, `#8a5300`, `#fff3df` | What a mod adds. Also a warning that stops nothing. |

### The environments

Each environment of the editor has a colour. It shows on its button, on what is chosen in a menu, and on the main action.

| Environment | Colour | Why |
|---|---|---|
| View | `--environment-view`, blue | |
| Create | `--environment-create`, red | It is the colour of a mod. |
| Script | `--environment-script`, amber | |
| Export | `--environment-export`, green | The mod is ready. |
| Voxelize | `--environment-voxelize`, violet | |

A rule uses `--environment` and `--environment-soft`, which have the colours of the open environment.

To add an environment:

1. add its two colours in `theme.css`;
2. add its rules in `editor/renderer/styles/environments.css`;
3. add its name and its icon in `editor/renderer/window/environmentMenu.ts`;
4. name it in the `data-env` of each element of `index.html` that it shows.

### The 3D view

`theme.css` has these tokens, and says what each one is for: the background and the light, the markers of the objects, the blocks,
the links, the rails, and the materials of the ground.

The materials have 16 colours that are easy to tell apart. Each material takes a free one. Two of them never change: Snow is white,
and Money is yellow.

## Shapes, texts and sizes

| Token | Value | Use |
|---|---|---|
| `--radius-xs` | 4px | Small marks and colour squares. |
| `--radius-s` | 6px | Buttons, fields and pictures. |
| `--radius-m` | 8px | Cards and the lines of a menu. |
| `--radius-l` | 10px | Panels, menus and windows. |
| `--radius-pill` | 999px | Counts. |
| `--text-xs` | 11px | Details and captions. |
| `--text-s` | 12px | Small labels. |
| `--text-m` | 13px | The usual text. |
| `--text-l` | 14px | |
| `--text-xl` | 15px | The title of a panel or of a dialog. |
| `--text-xxl` | 16px | The title of a page. |
| `--shadow` | | Panels that float. |
| `--shadow-raised` | | The chosen part of a segmented control. |
| `--shadow-floating` | | Small things that float over the view. |
| `--control-height` | 32px | The buttons of the menu. |
| `--tool-size` | 28px | The buttons of the tool bar. |
| `--small-button` | 24px | The small square buttons in a panel. |
| `--disabled-opacity` | 0.4 | What cannot be used now. |

- There are two weights of text: `--weight-regular`, and `--weight-strong` for names and titles.
- There are two fonts: `--font-ui`, and `--font-mono` for code, keys and raw values.
- An inner corner is the outer one minus the gap between them.

## Spaces

`--space-2` to `--space-32` are the only spaces. The number is the size in pixels.

- 8px between two panels, and inside a panel.
- 6px between an icon and its text.
- At least 6px between two things that have a border. Buttons and fields never touch.
- 4px between the fields of one value, such as X, Y and Z.
- 2px between the icon buttons of a bar, and between the lines of a menu.

## Layers

From the bottom to the top: `--layer-view`, `--layer-panel`, `--layer-raised`, `--layer-menu`, `--layer-dialog` and
`--layer-alert`.

## Numbers

A user reads two decimals at most, and never something like -3.5999999999999996. `shownNumber` writes the numbers of both apps
(`core/formats/numbers.ts`). A mod keeps three decimals, which is a millimetre.

## Icons and pictures

An icon is drawn with lines on a square of 24, in the colour of the text around it. The pictures that explain a choice are in greys
only.

## Components

### Buttons

| Component | Look | Use |
|---|---|---|
| Button | A border. | Any action. |
| Main button (`.primary`) | Filled, `--accent`. | One for each window: what the user came to do. |
| Danger button (`.danger`) | Filled, `--danger`. | What takes something away for good. |
| Icon button (`.icon-button`) | A square, an icon in `--muted`. | The menu and the tool bar. Its name shows under the mouse. |
| Toggle (`.toggle`) | An icon button, crossed by a line when it is off. | What is shown or hidden. |
| Link (`.link-button`) | Underlined, `--accent`. | What opens something else. |

A button that cannot be used is grey, and says why under the mouse.

### Choices

| Component | Look | Use |
|---|---|---|
| Segmented control (`.segmented`) | A grey track. The chosen part is raised. | The tabs of a window, and the modes of the view. |
| Choices (`.choices`) | Buttons in a row. The chosen one has a border and a background in the colour of the environment. | One value among a few. |
| Choice card | A picture, a name, a line. | A choice that needs an explanation, such as the kind of a new mod. |
| Colours | Eight squares. The chosen one has a ring. | The colour of a region or of a script. |

### A zone that takes files

`.drop-zone` has a dashed border, an icon, a name and a line that says what to do. Files are dropped on it, and a click opens the
window that chooses them. So it is the only control for this action: there is no button beside it.

- `.large` is for an empty page. It is in the middle, and it is the only thing to do.
- `.small` is in a panel, after the things that it adds to.

While files are dragged over the page, the border of each zone takes the colour of the environment. The zone under the mouse also
takes its soft colour.

### Panels and menus

- **Panel.** `--panel-glass`, `--radius-l` and `--shadow`. The tool bar, the catalogue, the information window and the menus have
  this look.
- **Menu line** (`.menu-item`). An icon and a name. A second line can explain it. An arrow opens another menu beside it.
- **Section of the Properties.** Its title opens and closes it. It stays as the user left it while the editor runs. A checkbox in
  the title turns the whole section on or off.
- **List row** (`.list-row`). A colour square, a name that is cut when it is too long, and the kind of the element at the right. The
  elements with the same name, or in the same group, are in one fold with their count.
- **Order of the lists.** The elements that a person named come first. The names are in alphabetical order, and "Gift 2" comes
  before "Gift 10".

### Dialogs

- **Dialog** (`ui/dialog.ts`). A title, a cross, and what it asks. Escape and a click beside it close it, as Cancel does.
- **Confirmation** (`ui/confirmDialog.ts`). A question, "Cancel", then the action. Cancel has the focus. The action is a danger
  button when it can break something.
- **A note in a dialog** (`.dialog-note`). `--added-soft`, for what the user must know before they choose.

### Messages

| Component | Look | Use |
|---|---|---|
| Error | `--danger-text` on `--danger-soft` | What stops the user, with the reason. |
| Warning | `--added-text` on `--added-soft` | What the user should know. It stops nothing. |
| Success | `--success-text` | What is done. |
| Small mark | A word on a soft colour, `--text-xs`, bold | "MOD", "Edible", "Installed"… |
| Tags of a material (`.tag`) | Small marks. Green helps DK, red hurts him, grey is the rest. | What a material does. |
| Status bar | One line at the bottom | What just happened, and the progress of what is long. |

A field with a wrong value is red, and says why under the mouse. The value of before is kept.

### Cards

- **Card of the catalogue.** A picture, a name and two lines. A cross shows when the mouse is on it, and it asks before it removes
  the card. The cards that Kongrade makes have no cross. A red dot says that the mod uses this element.
- **Card of a mod, in the patcher.** At the left, a grip to drag it. Then its name, its version, its author, its small marks and its
  description. Its picture is at the right. The modatory mod has a padlock instead of the grip.
- **Card of a script.** A picture, a name, and what it acts on. Its colour says its family: blue for an event, grey for a wait,
  orange for an object, violet for a character, red for the camera. A card with a choice to make has a dashed border.
- **Card of a part of a 3D model** (`.part-card`). The picture of its material, its name, and a button with the material. Under them,
  the tags of the material. An arrow opens a larger picture and all the facts.

## The 3D view of the editor

- **Tags** float over the elements. A tag of the mod has a ring in `--mod`, and one of the game a ring in `--original`.
- **What is selected** has an outline in the colour of what it is: the game or the mod.
- **What the game does not show** is drawn see-through, with solid edges: the areas, the regions and the limits. One button hides
  all of these boxes.
- **What a mod adds without a model of the game** is in `--mod`: the tunnels, the path of a barrel, the cameras.
- **The path of a barrel** is in `--shot-straight` when DK flies straight.
- **A Write block** is green, an Erase block is red, and a Dig block is orange. Blocks baked together are blue.
- **A tunnel** is a ring, a see-through tube, and an arrow that shows where the player faces. The top of the ring is where the
  tunnel opens.

## The Voxelize page

- **While there is no model**, one card in the middle of the page takes the files. The panels and the toggles of the view are
  hidden, because they have nothing to act on.
- **Then** the models are at the left, the open one is at the right, and the 3D view fills the page behind them. The model is in the
  middle of the space between the panels.
- **The view shows one thing at a time**: the 3D model, or its voxels. The panel at the right follows. No control switches between
  the two, because the main button does it.
- **The main button** is at the foot of the panel, in the colour of the environment. It always says the next step.
- **Donkey Kong** gives the size. He stands on the surface under the mouse and faces the camera.

## A narrow window

The button of the Parameters always shows. When there is no room left, the menu first hides the names of the modes, then makes its
icons smaller, then cuts the long names.
