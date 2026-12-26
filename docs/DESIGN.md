# Design charter

The look of Kongrade Editor and Kongrade Patcher in one place: colours, environment themes, radii, typography, shadows,
spacing, widths, layers, sizes, components. **One theme, one source**: every token is a CSS variable in a `:root`. What both
apps share is in `ui/` (one version, linked by both pages first): the tokens in `ui/tokens.css`, the components in
`ui/components.css`, the icons in `ui/icons.ts`, the confirmation in `ui/confirmDialog.ts`. What belongs to the editor
alone (its environments, the 3D view, the materials, its layout) is in `editor/renderer/style.css`, linked after. The
3D view reads its colours from those same variables when the page starts (`editor/renderer/theme.ts`, `THEME_3D`), and the
drawings made in code (the mouse and the cube of the Parameters, the tag icon) use them through the style
(`var(--…)`; a canvas reads them with `cssToken`). A rule uses tokens only: no colour, radius, font size, shadow,
spacing, layout width or layer written by hand outside `:root`. Left as they are: `1px` (a hairline), `0`, `50%`,
percentages, the sizes that belong to one drawing (a dot of 9px, a preview of 220 × 150), and the technical black and
white of the 3D materials (no glow, no tint).

## Principles

- Light and quiet: white panels with rounded corners float over a light grey window and the 3D view; colour is kept
  for meaning (the environment, the game against the mods, states).
- One meaning, one colour, everywhere: the game is violet-blue, the mods (and a creation, which is a mod) red, what a mod
  adds orange; in the page, in the 3D view and in the pictures alike.
- Each environment has its own colour, seen at a glance on its menu button and on what it highlights.
- Fewer values: a new need takes the nearest token; a new token is added here first.
- Create's Properties show everything View's Properties show for the same element, plus Create's own options (pin,
  cell size, dig depth, wait…); never fewer. What is added to one is added to the other.
- Text is not selectable, so a drag never highlights it: only the info windows (`#info`, `#create-info`), the status
  bar's message (`#status-text`, where errors show), the error messages (`#install-problem`, and any new one marked
  `.error-text`) and the fields one types in can be selected.

## Colours

### Neutrals

| Token | Value | Role |
|---|---|---|
| `--window` | `#eef0f3` | the window, behind everything |
| `--panel` | `#ffffff` | solid panels, raised segments, buttons |
| `--panel-glass` | `rgba(255,255,255,0.97)` | floating surfaces over the view (tool bar, info, catalogue, menus, cards) |
| `--panel-veil` | `rgba(255,255,255,0.94)` | a veil over a card (the remove button, the remove question) |
| `--soft` | `#f4f5f8` | quiet backgrounds: the track of a segmented control, a hovered button |
| `--status` | `#e4e7ec` | the status bar |
| `--pressed` | `#e4e6ea` | pressed or selected (icon buttons, chips, list rows, soft buttons) |
| `--hover` | `#d6d9e0` | hovered soft button |
| `--line` | `#e1e4e9` | separators and borders |
| `--line-strong` | `#c9ccd3` | borders of pressed controls, the status bar's edge, a soft button pressed |
| `--line-dark` | `rgba(0,0,0,0.12)` | the edge of a colour swatch |
| `--faint` | `#9aa1ad` | the outline of a chosen option card |
| `--muted` | `#6b7280` | secondary text, icons at rest |
| `--text-soft` | `#3b4252` | code and raw values |
| `--text` | `#1f2430` | main text, icons pressed |
| `--on-colour` | `#ffffff` | text on a coloured background |

### Accent and states

| Token | Value | Role |
|---|---|---|
| `--accent` / `--accent-strong` / `--accent-soft` | `#2f6fde` / `#255bb8` / `#e6eefc` | primary buttons, focus, links |
| `--info` | `#3b82d9` | the tags of the view, area markers |
| `--success` | `#2fa35a` | what adds (terrain shapes that add, written switches, NPC markers) |
| `--success-soft` / `--success-text` | `#e6f6ec` / `#1d6b3a` | the patcher's "Installed" badge: the tint, and its text |
| `--danger` / `--danger-text` / `--danger-soft` | `#d0463c` / `#a1221e` / `#fdecec` | what removes or warns: danger buttons, invalid fields, setting warnings |

### The game and the mods

| Token | Value | Role |
|---|---|---|
| `--original` | `#6a5fd8` | the game as it is (violet-blue): the selection outline, the original veil |
| `--mod` / `--mod-soft` | `#e5322d` / `#fdebea` | what a mod changes, and a creation |
| `--added` / `--added-text` | `#e08a14` / `#8a5300` | what a mod adds (orange; the darker one for text on white) |
| `--added-soft` | `#fff3df` | the patcher's "Update" badge (with `--added-text`) |

### Environments

Each environment has a pair: its colour and a soft tint. The environment in use sets `--environment` and
`--environment-soft` (class `env-<id>` on `body`), which colour its buttons and highlights: the values of the Map,
Scenario and Sublayer buttons, Load when it is offered, the hover and the chosen line of the menus, the catalogue's
hovered and taken cards.

| Environment | Colour | Soft |
|---|---|---|
| View | `--environment-view` `#0b6fa4` (light blue) | `#dff1fb` |
| Create | `--environment-create` = `--mod` `#e5322d` (red: a creation is a mod) | `#fdebea` |
| Script | `--environment-script` `#a0610b` (amber, the Script blocks' first colour; `--environment-script-line` `#e8b43a` for its outlines) | `#faeeda` |
| Export | `--environment-export` = `--success` `#2fa35a` (green: the creation leaves, ready) | `--success-soft` `#e6f6ec` |
| Import | `--environment-import` `#7a4fc4` (violet: what comes in from outside the game) | `#efe8fa` |

Each environment is a tool of its own, with its own menu buttons, tool bar and info window: an element marked
`data-env="<id> …"` (index.html, or set in code) shows only in the environments it names; one without it (the
environment button, the info toggle, Parameters) belongs to all. The info toggle shows the window of the environment in
use. The menus of View and Create are the same but for opening: View has Map, Scenario, Sublayer and Load, Create has
New, Open and Save; the modes, the toggles and Parameters are in both, at the right of the menu (`.menu-spacer` before
them). The catalogue's button is an open book in View (icon `catalogue`) and the same book with a "+" in Create (icon
`catalogueAdd`: there it adds copies). Export's menu: the session's Open and Save (Create's own buttons), then "Import bnzmap" (icon `importMod`) at the
left (after the line), "Export bnzmap"
(`.menu-text-button.primary`, in the environment's colour) then Parameters at the right; no modes, no toggles. View's tool bar: select, a line, isolate, a line, the
catalogue (assets removed and categories edited there as in Create). Create's tool bar: select, move, rotate, scale, a line,
the W, E and D tools (Write / Erase / Dig blocks: their letter, `--text-s` semibold, `--text-soft`, pressed `--text`;
a click takes the block, a click in the view places one, then the select tool is back; while it is pressed the
select / move / rotate / scale tools show let go), a line, isolate, a line, the catalogue (
the shapes' terrain toggle taken away, the blocks' catalogue cards too). Info windows: `#info` in
View, `#create-info` in Create. Export has no 3D view, no tool bar and no info window: on a grey back (`--pressed`), one
card (`#export-window`: `--panel`, `--radius-l`, `--shadow`) fills the space, split in two: at the left (300px, a
`--line` border) the files of the .bnzmap open, each a row with its picture (`file`, `voxel`, `scene`), its name and
its size (`--text-xs`, `--muted`), the chosen one as a list's selected row; at the right the file chosen: patch.bnzon's
details (Create's details form) above its text (`--font-mono` on `--soft`), a picture, a text, or what a voxel file
holds.

To add an environment: its pair in `:root`, a `body.env-<id>` rule giving `--environment` and `--environment-soft`, a
`.environment-<id>` rule for its menu button, its entry and picture in `editor/renderer/environmentMenu.ts`.

### The slice

`--slice` `#ff1f1f` and `--slice-strong` `#e01010`: the slice tool's red (the tool is hidden).

### The 3D view

Tokens of `:root`, read by `THEME_3D`: `--scene-background`, `--scene-sky-light`, `--scene-ground-light`, `--scene-sun`
(the view's sky and light), `--scene-model` (models in blocks of colour), `--marker-scene` / `-npc` / `-banana` /
`-action` / `-area` / `-source` (markers of each kind), `--shape-add` (= `--success`) and `--shape-dig` (= `--danger`, also Create's Erase blocks), `--solid-dig` (orange: Create's Dig blocks), `--solid-baked` (= `--accent`, blue: Create's Write blocks baked together; a Write block on its own is green),
`--recycle-source` (pink) and `--recycle-target` (light blue): a RecycleVoxel's boxes A and B in View,
`--shot-straight` (turquoise: a barrel's shot when DK flies straight),
`--sinkhole-shaft`, `--link-write` (= `--success`) / `--link-read` (= `--added`) / `--link-other` (= `--accent`),
`--rail`, `--rail-glow`, `--rail-node`, `--rail-junction`, `--rail-junction-glow`, `--rail-station` (= `--added`),
`--preview-teapot`. The game, the mods and the additions use the page's own `--original`, `--mod`, `--added`.

### The terrain's materials (data)

`--material-01` to `--material-16`: Kelly's colours of maximum contrast without near twins, plus a cyan and a magenta.
Each material met takes one that no other has; the usual ones take theirs when it is free (Grass 11, Rock 03,
BaseRock 02, Crystal 13, Mud 12, Seal 10, Sand 06, Lava 05, Iron 07). Two are fixed, every variant alike, and no other
material takes them : Snow is `--material-snow` `#ffffff`, Money is `--material-01`. The "several materials" swatch uses them.

## Radii

| Token | Value | Use |
|---|---|---|
| `--radius-xs` | 4px | small marks: the remove button, swatches, warnings |
| `--radius-s` | 6px | buttons, segments, pictures inside a card |
| `--radius-m` | 8px | menu lines, wide buttons, cards of the catalogue |
| `--radius-l` | 10px | surfaces (panels, menus), segmented tracks |
| `--radius-pill` | 999px | pills |

An inner corner is the outer one minus the gap between them (a segment of 6px in a track of 10px with 3px of padding,
rounded down). Also allowed: `0`, `50%` (a dot), `1px` (a hairline).

## Typography

- Fonts: `--font-ui` ("Segoe UI", system-ui), `--font-mono` (Consolas, "Cascadia Mono") for keys and raw values.
- Sizes: `--text-xs` 11px (details, counts, captions), `--text-s` 12px (small labels), `--text-m` 13px (the base),
  `--text-l` 14px, `--text-xl` 15px (titles of panels), `--text-xxl` 16px (page titles).
- Line height: `--line-height` 1.4.
- Weights: `--weight-regular` 400, `--weight-strong` 600 (names, titles, labels). No other weight.

## Shadows

| Token | Use |
|---|---|
| `--shadow` | floating surfaces |
| `--shadow-raised` | a segment raised on its track |
| `--shadow-floating` | small things floating over the view or a card (tags, the remove button) |

## Sizes

- `--control-height` 32px: icon buttons of the menu, wide buttons, Load, the minimum height of a menu line.
- `--tool-size` 28px: the buttons of the tool bar; the grip cell of the patcher's mod cards.
- `--small-button` 24px: the small square buttons inside a window (the pin of Create's Properties).
- `--status-height` 22px: the status bar.
- `--menu-control-large` 38px: the buttons of the editor's menu when its icons are Large (Parameters, Size).
- `--disabled-opacity` 0.4: anything disabled.

## Spacing

One scale for gaps, paddings, margins and offsets: `--space-2`, `--space-4`, `--space-6`, `--space-8`, `--space-10`,
`--space-12`, `--space-16`, `--space-20`, `--space-24`, `--space-32` (the number is the size in pixels). 6px between an
icon and its text, 8px between floating surfaces and as a panel's inner gap, 4px for a segmented track's padding (its
segments of 6px in a track of 10px). `1px` stays a hairline. Two controls with an edge (a field, a list, a button) never
touch: 6px at least between two of them, 4px between the fields of one value (X, Y, Z). Only the icon buttons of a bar and
the lines of a menu or of a list of topics stand 2px apart. `tests/app/spacing.test.ts` refuses a gap, padding or margin
written by hand.

## Numbers

The user reads 2 decimals at most (`shownNumber`, `shownNumbers`, core/formats/numbers.ts), never float noise such as
-3.5999999999999996, in the window and in the messages (the patcher's too). The data keeps 3 decimals at most (a
millimetre): Create rounds every place, turn and stretch of the mod (`withRoundedNumbers`), and the patch is written
with them.

## Widths and layers

- `--panel-width` (a third of the free width) and `--panel-min-width` 300px: the info windows.
- `--catalogue-card-width` 132px: the catalogue is two of these cards wide (and its gap and padding).
- `--popover-min-width` 290px, `--menu-min-width` 220px (the View lists), `--menu-min-width-narrow` 150px (environments).
- `--choice-card-width` 200px: a card to choose from in a dialog (the New window).
- Layers, from the bottom: `--layer-view` 0, `--layer-panel` 1, `--layer-raised` 2, `--layer-menu` 10, `--layer-dialog` 20,
  `--layer-alert` 30.
- `--scrim` (a light blue-grey veil): behind a dialog, over the whole window.

## Components

| Component | Where | Rules |
|---|---|---|
| Button | everywhere | `button`: bordered, `--radius-s`, `--soft` on hover |
| Primary button | the main action (install alert) | `button.primary`: `--accent` filled |
| Danger button | removing (the catalogue's Remove) | `button.danger`: `--danger` filled |
| Link | About's project page, a dialogue's Script blocks | `button.link-button` (`ui/components.css`): no edge nor ground, underlined, `--accent`, `--accent-strong` on hover |
| Properties fold | View's and Create's Properties | each title (`h3`) is an accordion: a click (or Enter / Space) on it folds its part shut or opens it, its chevron as the catalogue's (right when shut, down when open), `--soft` on hover; all open at first, a title folded shut stays so while the editor runs. A checkbox may sit in a title before its name (the relief on or off): off, its part is greyed (opacity 0.45) and folded shut. Bake block stays out of the folds |
| Soft button | the Properties (Hide, Shown as…) | `#details button`: `--pressed` filled, `--hover`, `--line-strong` pressed |
| Choices | one value among a few that stay in sight: the Parameters, the Properties, the script's cards (grey on grey was not seen) | `.choices` (`ui/components.css`), its buttons `--text` on `--panel` with a `--muted` edge; the chosen one (`aria-pressed`) bold (`--weight-strong`) on `--environment-soft`, with a 2px `--environment` edge. Never for a window's tabs nor the menu's modes: those are a Segmented control |
| Icon button | menu, tool bar, the patcher's Parameters | `.icon-button` (`ui/components.css`): square (`--control-height` or `--tool-size`), `--muted` icon, pressed `--pressed` |
| Toggle | menu, tool bar | `.icon-button.toggle`: crossed by a slash while off, pressed while on |
| Boxes toggle | the menu, after the tags' toggle, every environment | `#boxes-toggle`: a Toggle with the `boxes` icon (a wire cube, its hidden edges seen through it), pressed while the see-through boxes are shown |
| Wide menu button | environment, Map, Scenario, Sublayer | `#menu .environment-button`, `#menu .view-button`: picture, name, value in the environment's colour, arrow; the environment button's hover is only its outline over its own soft tint, never another colour |
| Create file buttons | Create's menu | `#new-session`, `#open-session`, `#save-session`: icon buttons (`newFile`, `folder`, `save`), shown only in Create, where View's buttons and the modes are hidden |
| Load | after the View buttons | `#menu .view-load`: environment-filled while the choice is not loaded |
| Surface | tool bar, info, catalogue, menus, cards | `--panel-glass`, `--radius-l`, `--shadow` (one shared rule) |
| Menu line | environments, Map/Scenario/Sublayer, right click | `.menu-item`: `--control-height` at least, never shrinks; hover and chosen in the environment's colour; `.choice` adds a detail line under the name |
| Segmented control | modes, info tabs | `.segmented`: `--soft` track, segments `--muted`, the chosen one raised on `--panel` |
| Catalogue category | the catalogue | `.catalogue-category`: a title across both columns, the name strong and the count muted; first "Essentials", the editor's own built-in assets (always there, never renamed; their cards: a greyscale icon for picture, "Built in", what they do; no ×, no right-click menu; in the risky mode "Tunnel OUT" comes first, before RecycleVoxel: a game layer has no tunnel IN and one tunnel OUT at most, a second one refused with "This mod already has its tunnel OUT; there is one only."), then "My builds", the user's own groups (always there, never renamed, open at first; its cards: see "Build card"), then "NPCs", the game's characters (always there, never renamed; Kongs, then animals, then voxel people; their cards as a captured asset's with "Game NPC" as last line, no ×, no right-click menu; shut at first: opening it the first time reads and draws them one by one, the status bar saying how many), then "Uncategorized" (every captured asset until filed), then the user's categories in the order made. An accordion: a click on the title folds it shut or opens it, its chevron (as the search's folds) pointing right when shut, down when open; all open at first, but "NPCs". In View as in Create (managing the catalogue is no creation: the × removes there too), a right click on a card offers "New category…" and "File under", and a right click on a user's category (not "Uncategorized") offers "Rename…": the name dialog, the name filled in and selected, another category's name refused (the action greyed); its assets and its fold follow it |
| Placing from the catalogue | Create's catalogue | a card is dragged into the view and dropped where the copy goes (the card fades while dragged; refused, no-entry cursor, while no mod is open); or clicked (outlined in the environment's colour), then each click in the view places a copy; Escape stops, Ctrl+Z removes the last copy |
| Map list | View's Map button | At the top, staying in sight while the list scrolls, `.map-kind`: "Kind of map" (`--text-xs`, `--muted`) over a select: Layers, Challenges, Bananza trials, Battles, Bonus rooms, Between two layers. Under it, the maps of that kind, a menu line each: its name, then its file and the layers that lead to it, muted ("HangCeilingLiftStage · Lake"). It opens on the kind of the map chosen |
| Submenu | right click on an asset card, "Add to group…" | `.menu-item` with `.menu-item-arrow` (`chevronRight`) opens a second `.popover.context-menu` beside the first (on its left when there is no room); the current choice shows pressed |
| Create's right click | a copy in the view, on its tag, on its row; a group's title | Menu lines with a 15px icon: "Rename…" first (`rename`, a pencil: the row's element, the group when its title is clicked or when it is selected whole in the view), Group, "Add to group…" (`groupAdd`, a folder and a plus; a submenu of the mod's other groups; shown when there is one), Copy, Paste, Delete… With two Write blocks or more, right after "Rename…": "Bake together (13 blocks)" (`bakeTogether`, two sheets on one another), or, on a whole baked group, "Bake apart" (`bakeApart`, the top sheet lifted off). When they cannot be one piece the line is greyed, "Bake together" without a count, and its tooltip says why: the rule, then the block that differs and how ("Gift 3 is Money_Type_01, the others are Rock116."). Group and a line of "Add to group…" are greyed the same way when they would break a baked group. On a whole group, right before Copy: "Add to catalogue" (`catalogue`, the open book), then a separator (`.menu-separator`, in a menu that goes down a line across it) |
| Greyed capture | View's right click on a character of the game | Both Capture lines disabled, with the reason as tooltip: the catalogue's NPCs category has the characters to place |
| Name dialog | New category, "Rename…" | `.card.dialog.category-dialog`: a title, a text field, then Cancel and a primary action at the right (`.dialog-buttons`); the field takes the focus; Escape or a click beside it cancels |
| Asset card | the catalogue | `.asset-card`: picture, name, pack, origin, dependencies; hover and taken in the environment's colour; × on hover; red dot when used |
| Build card | the catalogue, "My builds" | an Asset card with two lines: the group's name, then "Baked together, 13 blocks" or "Group, 14 elements" (read whole, on two lines if it must); its picture turns as any other (the `group` icon when there is none); the last added first; × on hover, with the same question; no red dot, no right-click menu |
| Dialog | the New window | `.dialog-backdrop` (`--scrim`, `--layer-dialog`) holding a `.card.dialog`: a title (`--text-xl`), a × icon button; closes with ×, Escape or a click beside it; nothing pre-selected |
| Confirmation | the risky mode's "Are you sure?", a risky mod refused | `.card.dialog.confirm-dialog` (`ui/confirmDialog.ts`, `role="alertdialog"`, 440px at most): a title, a message, then Cancel (focused first; Escape and a click beside answer as it does) and the action (`button.danger` when it may break something, else `button.primary`) |
| Risky mod refused | opening a mod whose patch says `risky` while the risky mode is off | a Confirmation: "Risky mod", the mod's name and that it changes the game's base strata, to be opened in the risky mode (Parameters, About); "Close", or "Open Parameters" (opens them at About). In the risky mode it opens with nothing more |
| Risky mode | Parameters, About, last | `.risky-zone`: apart (24px above), a frame in `--danger` on `--danger-soft`, its title in `--danger-text`, then a checkbox "Turn on the risky mode?" and its help ("This mode lets you change the game's own maps, but that is your problem!"). Checking it asks a Confirmation "Are you sure?" (Yes in red, Cancel unchecks it); unchecking asks nothing. Kept from one start to the next |
| Risk it | after Load, in the risky mode, once a map is loaded whole (every piece of its load done: the progress bar gone; hidden again while another loads) | `#menu .risk-it`: Load's shape, `--danger-text` on `--danger-soft` with a `--danger` border, filled `--danger` on hover. It opens the stratum loaded in View (map, scenario, sublayer) in Create as a game layer, seen from View's camera: View's drawing of it is Create's ground (cut to its sublayer as in View), the copies are placed on it; while View has another stratum loaded, Create shows the layer's copies alone and the status bar says which to load |
| Choice card | the New window | `.new-kind`: `--choice-card-width`, a picture (`.new-kind-picture`, greys only: limits `--line-strong`, tunnels `--text`, the rest `--muted`), a name, a detail line; hover and focus in the environment's colour |
| Element list | View and Create | The info window's list tab, always named "Element": the search, a muted count, then the rows (`.list-row`: the materials' square `.list-swatch`, a pin when pinned, the name `.row-name` cut with an ellipsis, the kind `.element-kind` at the right, `--text-xs`, `--muted`); rows of the same name in a fold (`.result-group`: chevron, name, the kind when all share it, the count pill); the selected rows `--pressed` with a 3px `--text` bar on the left. A click selects (Shift adds), a double click comes close |
| Edible mark | Create, Import, the material window | `.edible-mark`: "Edible" in a small tag after a material's name when DK eats it (the game's `IsEatable`), `--success-text` on `--success-soft`, `--text-xs`, bold, `--radius-xs`; tooltip "DK eats its chunks when he breaks it"; in the window's grid, over the picture's top right corner (only when edible); in Properties, Import and the window's sheet a material DK does not eat shows "Not edible" (`.edible-mark.no`, `--muted` on `--soft`) |
| Material sheet | Properties, Import, the material window | `.material-facts`: the window's facts (Type, Texture, Tint, Slot, "Dug, it shows", Behaviour). Under each material where it is used, in a fold `.material-info` ("About Rock178", open; closed in the terrain's materials list): `--soft`, `--line` border, `--radius-s`, `--text-s` |
| MOD mark | Create over a game world | `.mod-mark`: "MOD" in a small tag before the name of the mod's copies (list rows, the Properties' title), `--mod` on `--mod-soft`, `--text-xs`, bold, `--radius-xs`; only in a game layer ("Risk it"), where the mod lives with the game's elements |
| Selection box | View and Create, the Select tool | `.selection-box`: while a Ctrl + drag of the left button goes on (wherever it started), a rectangle (`position: fixed`, `--layer-panel`, never takes the mouse): a 1px `--environment` frame over `--environment-soft` at 45%. Shown once the pointer went more than 4px (`BOX_DRAG_THRESHOLD`); what is entirely inside is selected when it is let go (Shift adds), Escape cancels |
| Group fold | Create, Elements | `.result-group.copy-group`: a group of copies in one fold before the name folds; its title shows the `group` icon (13px, `--muted`), the group's name and its count; selected (`--pressed`, the 3px inset bar) when the whole group is; its rows read as the list's own (`--text`, the copy's name and kind). A group baked together has the `bakeTogether` icon and, in the count's pill, "1 piece"; its rows stay |
| Link legend | View | `#link-legend`: while link lines are drawn, a small card at the bottom middle of the view (`--panel-glass`, `--shadow-floating`, `--radius-m`, `--text-xs`): one row per colour drawn, a 16 × 2 px line in it and what it means; never clicked |
| Create's info window | Create | `#create-info`: the place and size of `#info`, and its two tabs (`#create-info-tabs`, more may come for editing). Element: View's list exactly (`fillElementList`, shared): the search, the count, then what the mod holds: its two tunnels always first (a red `pin` icon before the name, `--mod`: the only red pins), then the copies pinned (a `--muted` `pin` icon before the name), then the others, those of the same name in a fold; each row its materials' square, its name, and its kind at the right (`.element-kind`, `--text-xs`, `--muted`); Properties: the copy or tunnel selected (a copy's pin: a small square button, `--small-button`, its `pin` icon alone, in the top right corner of the tab, pressed while pinned), as View's Properties show an element (captured from, class, actor, list, Id, position, rotation, scale, voxel piece, group, dependencies, links, all fields), or the kind of mod and how to select. Empty while no mod is open. A copy is selected by a click on it in the view (Properties open) or on its line (the list stays; the line pressed, as the search's lines); the view outlines it in the mods' red. Escape or a click beside the copies lets it go. The move, rotate and scale tools put View's handles on the selected copy (moved along the world's axes, turned and stretched along its own); they are greyed while nothing is selected. A tunnel is moved, and turned around the vertical only (its handle shows that ring alone: it stays flat); scale is greyed for it. Its direction (where the player faces on landing) is also typed in degrees in its Properties (a number field, 0 to 360). A tunnel OUT of the catalogue (the risky mode; an old mod's tunnel IN is drawn the same, never exported) is drawn and handled as these tunnels (its ring, its arrow, its tube hung under it; moved, turned around the vertical only, never stretched), listed among the copies; its Properties: what it is, its position, direction and radius. A game layer (Risk it) has no tunnels of its own: its list holds its copies only. A RecycleVoxel pair's Properties: what it does, a segmented control "Box A / Box B" (the box the tools edit; a click on a box in the view chooses it too), that box's position, rotation and size as three number fields side by side (`.vector-fields`, x y z), then its class and link. With the select tool, the edited box shows six round white grips, one in the middle of each face, the same size on screen whatever the distance, drawn over everything (`grab` cursor over them): dragging one moves its face along its axis, the opposite face staying put; the move, rotate and scale tools put their handles on the edited box (scale: its size). A third tab, Dialogue, shows while a copy of a game NPC with simple balloons is selected (else it hides, back to Properties): at the top "Export dialogs" and "Import dialogs" side by side (every NPC of the mod, a text file the user chooses, which opens with a guide for its translator; nothing is sent anywhere), the NPC's name, the language shown (a menu of the game's 17 languages, the Parameters' Language at first), what its conversation is, then each line: its title (`h3`: "At first", "Once its switch is on"…), for a line that changes its switch menu (none, the mod's switches and "New switch…", the game's saved switches), and its balloon in the language shown: "Line 1" and "Line 2", two text fields each held to the language's length (the longest line of the game's own balloons in it, the `[[…]]` tokens not counted; a keystroke past it is dropped, as a maxlength does; Enter in line 1 goes to line 2), each with its count at its right ("18/38", `--text-xs`, tabular figures, `--muted`, `--danger-text` past the limit), the default language's line as its hint while empty; under the lines, a muted sentence giving the length, and one on the tokens; at the bottom, "All languages" (`h2`): for each line its title and how many languages it has ("12/17 languages"), then a two-column list (`--text-s`), the language's name muted, its text with its line break, "Missing" muted while empty, `--danger-text` when a text does not fit a balloon; to read only, to see what an import brought. The game's control codes show as `[[…]]` tokens |
| NPC pose | an NPC's Properties (View and Create) | `.npc-pose`: an `h3` "Pose", a picture (`svg.pose-picture`, 240px wide at most, `--soft`, a `--line` outline, `--radius-m`, `grab` cursor: a drag turns it) of the skeleton's bones as lines (`--text-soft`, 1.5px, round ends) over a ground line (`--line-strong`), playing in a loop; under it a small square button (`--small-button`, the `pause` icon while it plays, `play` while paused) and the frame ("Frame 12 / 480", `--text-xs`, tabular figures, `--muted`), a caption (`--text-s`, `--muted`), the facts (`dl`: wait, animation, skeleton), in Create a row "Wait" (`.pose-wait-row`): a menu of the NPC's waits as "4: WaitTalk" (choosing one previews it: the picture plays it) and a primary "Save" button that gives it to the copy (greyed while the wait shown is the copy's own); the play button keeps its square shape against the Properties' own button padding, a menu of the animations (the wait's own in a group first), and a muted note (the speed, and why something is missing) |
| Storage | Parameters, Storage, after History | `.storage`, 760px at most: "Space used on this computer" and the total in MB (`--text-xl`, bold); one bar (`.storage-bar`, `--space-24` high, `--radius-s`, `--space-2` between its parts, 4px at least each); then a row for each part, both from the smallest to the largest (`.storage-row`, 52px, a `--line-strong` line above): a square of its colour, its name in bold and what it is in `--text-soft`, its MB, its share, and "Clear" for the two caches only. Colours: textures `--added`, the apps `--accent`, the 3D view's cache `--success`, what is the user's `--environment-import`. No message about the size |
| Setting warning | Parameters; Export (why the mod cannot be exported yet) | `.setting-warning`: `--danger-soft`, `--danger-text`, a `--danger` edge |
| Export checks | Export, patch.bnzon | `.export-checks` under "Checks" (`h3`, after the details, the preview and the reason it cannot be exported yet, before "Not in the patch yet"): one line each, its level in a small tag before it (`.export-check-level`, `--text-xs`, bold, `--radius-xs`): "Error" `--danger-text` on `--danger-soft` (the Export button waits until it is fixed), "Warning" `--added-text` on `--added-soft`; "Checking the mod…" muted while they run (the Export button waits), "No problem found." in `--success-text`. Made again a moment after the details or the preview change. A script that names elements no longer in the mod: Warning, "Script “Statue appears” acts on 2 elements that are no longer in the mod. Choose others in Script, or remove these cards." ("waits for" for what starts it) |
| Test install | Export, patch.bnzon | `.export-test-block` under the checks: a plain button "Test install" and, on its line, what it found: muted text while it runs ("Installing in a test… 12 s (mod name)"), then "Installed in a test: no error (n game files changed, s s)." in `--success-text`, or the patcher's error under it, tagged "Error" as a check (the warnings the same, tagged "Warning"). Its result is forgotten when the package changes |
| Camera buttons | the top middle of the 3D view, under the menu, View and Create | `#camera-modes`: centred between the tools or the Catalogue and the info window (`--view-middle`), a Segmented control on `--panel-glass` with `--shadow`: "Orbit" (`orbit` icon) and "First person" (`walk`), the one in use on `--pressed`; greyed while nothing is open. Each time a visit starts, its keys show at the bottom middle of the window for ten seconds, never longer: `#first-person-keys`, the Link legend's place and look (the legend waits), each key a `kbd`, with the letters of the user's own keyboard |
| Narrow window | the editor's menu | Parameters is always seen. The menu gives up its room one step at a time (`fitMenu`): the modes keep their picture only (their name in the tooltip), then the icons go from `--control-height` to `--small-button`, then the long names are cut with an ellipsis. "Menu icons" (Parameters, Size): Automatic (as said here), Small (`--small-button`), Medium (`--control-height`), Large (`--menu-control-large`); a size chosen is given up last |
| Region | Create's view, every mode | A see-through box (10 % opacity) of its colour with its edges solid; never takes a click (what is inside does); the Boxes toggle hides it. Its name on a tag above the middle of its top (`.floating-label.region-tag`: the Floating label's look in its colour, white bold text, as wide as its name, 200px at most then "…"; neither the mod's ring nor the original's); selected: the tag framed, the outline in its colour. Its colours are data (`REGION_COLORS`, regionBlock.ts: blue, teal, green, amber, red, pink, purple, slate, white text readable on each). In the Element list: a square of its colour and the kind "Region". The Rotate tool is greyed: it is always straight |
| List sort | Create's Element list, under the search | `#create-list-sort.segmented.list-sort`: "By name" / "By region", across the window (`flex: 1` each). By region: a fold for each region (`.result-group.copy-group.region-group`: the region's `.list-swatch`, its name, its count; selected as a group's title; open at first, kept shut once shut), then "Outside regions" (`.outside`, its name `--muted`); the rows as the list's. "By region" greyed while the mod has no region (tooltip: place a Region first). Not in View: the game's maps have no regions |
| Present in | Create's Properties, nothing selected, of a mod that changes a game map (Risk it) whose map has several scenarios | Under Name, in the mod's `.mod-form`: a `.mod-form-field`, "Present in", then a `.scenario-row` for each scenario of the map: a checkbox, "Scenario 1" in `--text`, and under it, muted, when it comes in the story (the same line as View's scenario list; none for a map without a story). The one the mod was opened from is ticked and greyed; the help says it, muted. A tick is a step of Undo. Not for a sublayer |
| Region properties | Create's Properties of a region | The name (`h2`) and the pin; the help, muted; a `.mod-form` with Name and Description (4 rows), red with the reason as tooltip when refused; "To do" (`h3`): `.todo-list`, one `.todo-item` each (a checkbox, the text; done: `--muted`, struck through; `--soft` on hover, then a × `.todo-remove` `--small-button`, `--muted`, never asks: Undo puts it back), then `.todo-add` ("Add a task, then Enter") and a muted count "1 of 3 done…"; "Colour" (`h3`): the 8 `.script-colour` squares, the chosen one ringed; Position and Size (`.vector-fields`); a muted "Always straight…" note; "Inside" (`h3`): a muted count, then `.region-inside` rows as the Element list's (name, kind; a click selects, a double click goes close) |
| Trigger area | Create's view, the Area mode | An invisible box in the game: a script can start when DK enters it. Drawn as a region's box, in one colour `#3b82d9`, a little stronger (18 % opacity); the Boxes toggle hides it. Its tag (`.floating-label.region-tag.area-tag`): its name in its colour on white, the reverse of a region's, so the two are not mixed up. In the Element list: a square of its colour and the kind "Area". It can be turned. Its card is in Essentials |
| Element name | Create's Properties of every element that can be renamed | Right under the name (`h2`) and the pin: a `.mod-form` with "Name" (`#element-name`), the same name as the right click's "Rename…"; kept when the field is left or on Enter; emptied, red with the reason as tooltip, the name kept as it was. A block, a region, a Trigger area and a Camera have their own field in that place; a sublayer's own floor boxes and cameras, and the two tunnels, have none |
| Trigger area properties | Create's Properties of a Trigger area | The name (`h2`) and the pin; a `.mod-form` with Name (red with the reason as tooltip when refused) and "Size (metres)" (a `.mod-form-field`: a caption over the `.vector-fields`); the help, muted; "Starts" (`h3`): the names of the scripts it starts, or a muted note that says how to make one |
| Death zone and Survive zone | Create's view, the Area mode; the catalogue's Essentials, after Trigger area | The same box, tag and Properties as a Trigger area, without "Starts": red `#e5322d` where DK dies, green `#2fa35a` where nothing kills him. The help under the size says which |
| World limit boxes | Create's view, the Area mode | A sublayer's own two: "Invisible wall", grey `#6b7280`, 5 % opacity; "Death zone", red `#e5322d`, 8 %, both with their edges. Being far larger than what is built, they are left out of the framing. Their Properties, and those of the floor area, map border and landing: "Size (metres)" (`.vector-fields`) and the help, muted |
| World limit page | Create's Properties when the whole group "World limit" is selected | Its name (`h2`); "Size (metres)", the invisible wall's: the other boxes follow; the help, muted; then its boxes as `.list-row`s: a square of the box's colour when it has one, its name, what it is for (muted, right). A click selects that box alone |
| Script "when" cards | Create's Script panel, the Script environment | "Several bananas are taken" has Choices All / This many (`.choices.script-choice`, `flex: 1` each) and a number field; the card says "All 8" or "5 of 8". "DK enters an area", "An enemy is beaten" (icon `target`) and "An object is broken" name one element, chosen in a list |
| Order of the lists of elements | the Element list and every list where an element is chosen | Elements someone named first, then those with an automatic name; each part in alphabetical order, numbers as numbers ("Gift 2" before "Gift 10"). Nothing on screen says it |
| Block properties | Create's Properties of a Write / Erase / Dig block | The name (`h2`) and the pin; a `.mod-form` with Name (`#block-name`, 60 characters at most; kept when the field is left or on Enter; emptied, the block takes its automatic name again, "Cube Write"); the help, muted; "Form" (`h3`): `.form-tiles`, one `.form-tile` per form (a 20px icon `formCube`, `formSphere`, `formCylinder`, `formModel`, `formCone`, `formPyramid`, `formWedge`, `formRing` over its name, `--text-xs`), four a row (the last four: the second row, 2026-12-22) and a new row as more forms come, the chosen one `--pressed` with a `--line-strong` border; then Effect and the rest as before. A Write block of a model: under "Material", one `.piece-material` line per element of its model (the square, the element's name, the material button; " · the model's" muted while it keeps the model's), each opening the material window, for this block only; then a plain button "Use the model's materials", shown only while one differs |
| Barrel | Create's view, every mode | A barrel that shoots DK to a landing point its author places. Its card is in Essentials, after the return cannon (the `barrel` icon, "Built in", "Shoots DK to a landing point you place"); a new one is named "Barrel 1", "Barrel 2"… and its landing is 30 m in front of it. Drawn as the game's cannon model, always facing its landing; with its base, the game's barrel stands above it and leans at the landing (2026-12-23): it shoots in a straight line, 45° from straight up at most, and the ring of a lower landing shows raised over its place, where DK really goes. Its shot in `--mod` when it is a curve, in `--shot-straight` (turquoise) when DK flies straight, whatever the box says (2026-12-23, the user): a tube along the game's flight (a curve up to its top, almost over the landing, then a straight line down; straight all along to a landing farther below than the arc is high: the user's tests of 2026-12-23; with "Straight line, no arc" checked: straight, however far), an arrow head at its end, a flat ring at the landing (a click on the ring chooses Landing, on the barrel Barrel). Its distance on a tag above the arc's top (`.floating-label.following-tag`, shared with the cameras: the region tag's look in `--mod`, `.straight` in `--shot-straight`, "86 m"; a click selects the barrel; a shot straight up or down shows its height). View draws the shots of the game's own barrels the same way, always, the curves in `--original` (`.following-tag.original`); the Tag button hides their distances. With the select tool, the selected barrel's ring shows one round white grip (the RecycleVoxel grips' look, `grab` cursor): dragging it puts the landing on the surface under the pointer (else at its own height). No legend names the shot (it is understood without one). Rotate and scale greyed: it faces its landing and is never stretched; moving the barrel leaves its landing where it is |
| Barrel properties | Create's Properties of a barrel | The name (`h2`) and the pin; the help, muted; Choices "Barrel / Landing" (what the move tool moves); "Position" and "Landing" (`.vector-fields`); "Distance" ("86 m", then a muted "· 2 m up" or "· 3 m down"); "Direction" ("83 °", then a muted "· faces its landing"; with its base, "· leans 32 ° at its landing"). "Shoot to" (`h3`, a fold): Choices "A place / A barrel / An element"; for the two last, "Next barrel" or "Element" and a list that fills the row (`.barrel-target`), then what it means in `--text-soft` (`.choice-help`). The barrels listed are those without a base (from a base: only those high enough above it). "When DK is inside" (`h3`, a fold; a barrel alone only: on its base it always waits): Choices "Waits for the player / Shoots by itself". "Type" (`h3`, a fold): Choices "With its base / Barrel alone" and a muted line on the one chosen (a barrel alone is drawn with the barrel's model without its base). "Flight" (`h3`, a fold): "Arc height" (a number field in metres, 0 to 200), then checkboxes "Fast", "Straight line, no arc" (the arc and the straight line are the barrel alone's: with its base it always shoots straight), "Slow in the air" (off at first; the game's `IsFukan`, found in game on 2026-12-23, greyed until then). "Class, links" (`h3`, a fold shut at first): the game's classes it is made of and its link to the landing |
| Camera | Create's view, every mode ("the same for every camera") | What the player sees during a script or a conversation. Its card is in Essentials, after the barrel (the `camera` icon, "Built in", "Shows a place to the player"). Drawn in `--mod`: a body and a lens, the lines of what it sees, a cross where it looks; a sublayer's intro cameras (start, and end, faint) are drawn the same way, and its return camera's when it has its own view. Shown in Scene, Source, Area and Action, so it can be aimed at the ground and the objects. Selected: its name on a tag above it and "Looks at" on a tag at the cross (`.floating-label.following-tag`), a click on a tag or on a part chooses what the move tool moves. Scale greyed. "See through it" (`#camera-frame`): the view goes where the camera is; the game's 16:9 frame (a 2px `--mod` border) in the middle of the free part of the view, clear of the menu and the tools, everything around it under `--scrim`; the editor's own drawings and tags are hidden and the mouse no longer turns the view |
| Camera properties | Create's Properties of every camera (a Camera, the intro's start and end) | A Camera: the `camera` icon and its name in a field (`.camera-title`), the pin, the help, muted. The intro camera: its own Choices "All / Start camera / End camera" first; what follows shows for start and end. The return camera (pinned, what the screen shows when a save starts again in the sublayer): a checkbox "Same as the intro camera", ticked at first: nothing is drawn, the tools are greyed; unticked, it has the intro camera's own controls, starting from its view. "What it shows" (`h3`, a fold): the picture of what it sees (`.camera-picture`, 16:9, `--radius-s`), kept up to date, in the look of the mode shown (Scene: the baked terrain; Source: the blocks); two buttons of one width, "See through it" ("Back to my view", pressed, while on) and "Put it at my view" (disabled meanwhile). "Move" (a fold): Choices "Camera / Looks at", its X, Y, Z (`.vector-fields`), then "Distance 27.86 m", a muted "· looks 21 ° down". "Used by" (a fold; a Camera only): one line per script or NPC that shows it, its icon, its name, a "Show" button |
| Script memory | Create's Script panel, the Script environment | A script's memory spelled out: "Effect **stays** after sublayer reload" / "Effect **resets** on sublayer reload"; the key word bold in its colour (`.memory-stays` `--memory-stays` = `--success-text`, `.memory-resets` `--memory-resets` = `--danger-text`), so the two are told apart at a glance (`memoryWords`, editor/renderer/scriptPage.ts) |
| Script environment | the Script environment | `#script-page`: the plane `#script-plane` (`--soft` with a dot grid of `--line-strong`, `--radius-l`, `--shadow`; it scrolls, and a drag on it scrolls it, `grab` cursor) and the panel `#script-side` (`--panel-min-width`). One lane per Script block (`.script-lane`, `--panel`, `--radius-l`; outlined in `--environment-script-line` when chosen): its title (a button: the colour's square, the name bold, a muted "·", the memory), then the events in a frame (`.script-events`, a `--card-event-line` border, "ALL OF THESE" / "ONE OF THESE" at its top left, dotted underline, a click switches), an arrow (`chevronRight`, `--faint`), and the cards with arrows between; a second or third lane at the same time stacks under the first behind a 2px `--line-strong` edge. A card (`.script-card`, 96px, `--radius-m`, its picture 15px, its name bold, what it acts on in `--text-xs` cut with an ellipsis) takes its family's three tokens (`--card-<family>`, `-soft`, `-line`): event blue, wait grey (64px, centred), object orange, character violet, "After" another script dashed in `--environment-script-line` with the other script's square; dashed and its line in italics while nothing is chosen ("Choose…"); chosen: a 2px `--accent` ring. An NPC that appears reads "Appears permanently" (tooltip: why). A "+" (`.script-plus`, `--small-button`, round, dashed `--faint`; solid `--accent` on hover and while open; "When…" in a wide one while the script has no event) opens `.popover.script-menu`: headings (`--text-xs`, `--muted`: WHEN; THEN, AN OBJECT, A CHARACTER, ALSO) and `.menu-item` lines whose picture takes its family's colour. The panel: a Segmented control "Properties / Scripts"; captions (`.script-caption`, `--text-xs`, `--muted`, capitals), fields in the app's light look (`.script-select`: `--panel`, `--line`, `--radius-s`, `--control-height`; never the system's dark menus or scroll bars), the help muted, "Show in Create" and "Remove" plain buttons with their icon. NPCs a script makes appear are disabled in "What" of Disappears and "What disappears" of Replaces, "— appears by a script" after their name, a muted note with the `info` icon under it. Scripts tab: the name, the two memory choices (`.script-memory-choice`, pressed `--pressed`), the 8 colours, "Remove the script" (asks first). Rules scripts: one of a single rule shows as any lane (it becomes a lane script at its first change); one of several rules shows one row per rule (`.script-rule`): its name at the left ("Rule 1", `.script-rule-name`, `--text-xs`, `--muted`), its own events frame, its cards (its wait first, then its actions; its "+" offers Wait while it has none, the object and character cards, no Replaces and no second lane), "After · Rule n" an event in the dashed "After" look, then "Add a rule" (`.script-add-rule`, a plain button with its `add` icon); a rule left with nothing in it goes. The Camera card: red (`--card-camera`, `-soft`, `-line`), always the first card after the events, one per script (the "+" offers it once, after Wait); its line is the Camera's name. Under the lane, a band (`.script-band`, the same red, its icon, "On screen 6 s") from the Camera card to the last card seen; the cards that play after the view is back are dashed (`.late`) over a "Not seen" band (`.script-late`, the warning's colours). Its panel: "Which" (the mod's Cameras), "Comes back" (see "Comes back"), an amber note when cards are not seen, "Show in Create", "Remove" |
| Comes back | the Camera card's panel, the Dialogue tab's Scene (`editor/renderer/sceneShotForm.ts`, one form for both) | Choices "After the script / After a time", then a number field (`.scene-seconds`, half seconds) and its words: "s later" after the script's last card (3 at first), or "s" for a time (5 at first); at most 60 s on screen |
| Test in game | Export, patch.bnzon | A second line in `.export-test-block`, the same as the test install's: a plain button "Test in game", then where it is, muted ("Installing for the test… 12 s", "The game is open with this mod…" with a plain "Restore now" button after it), "Your mods folder is back as it was." in `--success-text`, or its error under it tagged "Error". The two buttons are greyed while the other installs |

## Kongrade Patcher

The patcher's window (`patcher/renderer/`) uses the shared tokens and components (`ui/`),
then its own sheet (`patcher/renderer/style.css`, tokens only: `tests/patcher/patcherPage.test.ts` checks it).

| Component | Rules |
|---|---|
| Top bar | `#bar`: the editor's menu look (`--panel`, `--radius-l`, `--shadow`): "Kongrade Patcher" (bold), then muted `--text-s` "· game … · recomp … · game open/closed" (or "no recomp folder"); at the right "Import mod" (`importMod` icon), "Install" (`button.primary`, `install` icon), then Parameters at the far right, an `.icon-button` with the `gear` |
| Disclaimer | `#install-notice`, always shown between the top bar and the chains, as wide as the bar: the orange of a message's note (`.dialog-note`): `--added-soft`, a `--added` border, `--radius-l`, text in `--added-text`; "Disclaimer" bold, then one paragraph: an install rebuilds the game maps from the mods' recipes, it can take a while, which is normal; a message says when it is over |
| Chain | `.map-chain`: a white surface (`--panel`, `--radius-l`) per game map: its header (a 10px square of `--original`, the map's name bold, muted "— entry tube of the game map"), then its cards, `--space-8` apart |
| Mod card | `.mod-card`: all 160px high, `--line` border, `--radius-l`. Left, the grip cell (`.mod-grip`, `--tool-size` wide, `--soft`, a `--line` edge, the `grip` icon in `--faint`, centred; grabbed to drag the card within its chain); then the name (bold), muted "v1.2 · by Mika", the badges; the description in its own box (`.mod-description`: `--soft`, `--line`, `--radius-m`, `--text-s`, `--text-soft`; it scrolls when long); the last card of a chain ends with a muted line, `barrier` icon, "End of the chain: closed exit tunnel". Right, the map's picture (`.mod-picture`, 256 × 144, `--soft`, `--line`, `--radius-s`; the `scene` icon while there is none). No arrows, no coloured stripe |
| Release notes | Patcher, mod card | Only while a mod is an update and its patch has "releaseNotes": first in the description's grey box, its title "What's new in v2.0" bold in `--added-text` (the colour of the "Update" badge), the notes under it in `--text-soft`, then a `--line` rule before the description |
| Save copies | Patcher, Parameters, Saves (second topic) | `.save-copies`: one `.save-copy` per copy, the latest first, `--line` border, `--radius-m`: its date bold and why under it muted, a plain "Restore" button on the right (asks first, danger). The very first copy (`.first`): `--success` border on `--success-soft`, "First copy, before your first mod". The disclaimer's advice says the saves are copied before each install |
| Not affected by rain | Create, Properties of a Write block, of a copied voxel piece and of an imported model | The last line of its materials (`.rain-choice`): a thin line in `--line` above it, a checkbox, "Not affected by rain", and its muted help under the name. A block baked with others: the help says that the choice is for all of them |
| World mood's air and effect | Create, Properties of a sublayer's World mood | In a new sublayer, the fog, Glow and Confetti are ticked (a look as neutral as can be). In the "Taken away" list, after Glow, a checkbox "Confetti" · "Taken away", its help as a tooltip, as the others. Above the Mist line, a checkbox "No mist, no haze" (`.mood-clear-air`) and its muted help; ticked, the Mist and Haze lines are greyed (`.mood-line.disabled`) and their value says "none" |
| Name | Create, the tab of a game banana or a game checkpoint | The tab "Name" in place of "Dialogue", the same for both: Export texts, Import texts (this element's texts only, a file of its own) and Clear all, the Language row, then "Name" (`h3`), a muted line (where the game shows it), its field in the language chosen, a muted line on the length allowed, and the overview of every language |
| Dialogue Type | Create, Dialogue tab | A row "Type" (muted label, then a select filling the row, as "Language") above the Language row: the NPC's own kind "(its own)", "One balloon", "Conversation", "Shows a scene" (not offered to an NPC that cannot show one). A conversation's line is a text area (7 rows, resizable, `--panel`, `--line` border, `--radius-s`) with its count under it on the right ("2/6 pages · 38/44", danger colour past a limit) |
| Dialogue scene | Create, Dialogue tab, the type "Shows a scene" | The help, muted; the NPC's lines as in a conversation; then "Scene" (`h3`, `.dialogue-scene`: labels in one column): "Camera" (a select of the mod's Cameras; while there is none it says to add one from the Catalogue), "Comes back" (see "Comes back"; "· on screen 6 s" after it), "Plays" (the script that starts after this talk, its icon and name, a "Show" button that opens it in the Script environment; or a muted line while none does) |
| Said when | Create, Dialogue tab, a line after a switch | A wrapping row: muted "Said once this Script makes it:" then each Script block as an underlined accent link (no border, no background); or muted "Not said yet…" then a plain "Add a Script" button |
| Modatory card | `.mod-card.mandatory`: first of its chain, never dragged: the `lock` icon in `--mod` instead of the grip; its author without "by" |
| Badge | `.badge` (`--text-xs`, `--radius-s`): Mandatory `--accent-soft`/`--accent-strong`; Risky and "3 strata, one block" `--mod-soft`/`--danger-text`; Installed `--success-soft`/`--success-text`; "Update: v1.0 → v2.0" `--added-soft`/`--added-text`; Not installed `--soft`/`--muted`; "No stack" (a risky mod without a tunnel OUT: no sublayer mod goes under it) `.badge-neutral` |
| Parameters | a Dialog (`.parameters-dialog`, 520px): "Recomp install folder", its path (muted, selectable) and "Choose…"; a problem under it in `--danger-text` |
| Install progress | in the status bar, while installing: `#install-progress` (a 140px track of `--line`, its fill `--accent`, the percent beside it), then the status text: the mod applied ("Applying \"Ice Island\" (2 of 2)…"), with ": building piece 158 of 368…" while its voxel pieces are built, then the files compressed and written. Each mod's share of the bar is its number of pieces plus one; the install runs in a worker thread, so the window never freezes. Beside the percent, the time passed since the start, bold ("2 min 41 s", every second); the message at the end is titled with the whole time ("Installed in 4 min 12 s") |
| Mod summary | Import mod, before the mod is added | A Confirmation (`askChoice`, `ui/confirmDialog.ts`): "Add "Red_Xmas"?" or "Update "Red_Xmas"?", its version and author muted (an update: "In your list" and "This file" as lines), then `.mod-summary`: one line each, its name muted at the left, what it says at the right, a `--line` rule above. New layers and under which map; the game's own layers ("Not changed" `--success-text`, "Changed: …" `--danger-text`); what it holds; Made for (another version than the user's: `--added-text`, and it never stops the import). Cancel, then Add or Update, primary |
| Another author's mod | Import mod, a mod that says it is one of the list, by another author | The Mod summary titled ""Red_Xmas" is already in your list", first a `.dialog-note` ("This file is the same mod, by another author."), last a muted line that explains the choice; Cancel, "Replace", and "Add a copy", primary: the copy goes right below the other |
| Messages | a refused import or order: `showMessage` (`ui/confirmDialog.ts`), a Confirmation with one primary button |

## Icons

Pictures (the drawings that stand for a thing, such as the New window's) are in greys only; colour stays for states and
the environments' highlights.

24 × 24 viewBox, strokes only (`currentColor`, 1.7 wide, round caps and joins), drawn in `ui/icons.ts`; 19px in
the menu, 17px in the tool bar, 14–15px in menus, 18px on wide buttons.

## The 3D view

`THEME_3D` (`editor/renderer/theme.ts`) reads the tokens above when the page starts (a missing token stops the page with
its name): the background and the lights; `original`, `mod`, `added`; the models and markers; the terrain shapes; the
sinkhole shaft; the links; a minecart's rails, nodes, forks and stations; the teapot of the Parameters; the slice's red;
the materials.

Create's tunnels, in `mod`: a ring around the hole, whose top is the tunnel's height (where it opens: the top of its
tube in the game; what you see is what the game gets), a see-through tube (up from the arrival, down from the exit), and
a flat arrow across the ring pointing along the tunnel's direction (where the player faces on landing), just above the
exit's ring and just under the arrival's.

Create's barrels (`editor/renderer/barrelDrawing.ts`), in `mod`: the cannon model at the barrel's place, turned to face
its landing, the barrel of one with a base leaning at it; a tube along the shot (an arc whose top is the arc height above the higher end, or a straight line), an
arrow head at its end and a flat ring at the landing, drawn over the ground. The distance on the screen is the
horizontal one.

Create's cameras (`editor/renderer/cameraDrawing.ts`), in `mod`: a body and a lens turned to what it looks at, the lines
of its view at the game's angle (45 ° high, 16:9), a line to the cross where it looks; the intro's end camera faint. The
picture in the Properties is drawn by the view's own renderer without the editor's own drawings.

RecycleVoxel pairs (`editor/renderer/recycleDrawing.ts`): box A solid, box B at 30 % (its matter is not there at first),
each edged in its own colour; on each box's front face (+Z) its label, white on A, in B's colour on B, as large as the
face allows and never stretched. In Create, both in `mod`, labelled "A." and "B.". In View, the game's pairs in the
scene mode, A in `--recycle-source` (pink) and B in `--recycle-target` (light blue), numbered in the map's order so the
two boxes of a pair are found again: "12A." and "12B."; see-through in the other modes, as the scene; a click on either
box selects the element.
