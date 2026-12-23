![Kongrade: new worlds for Donkey Kong Bananza on PC](docs/page/readme/banner.svg)

Make new worlds for **Donkey Kong Bananza** on PC, and play the ones other players made. It works with
[DKB Recomp](https://github.com/Lucas-blip-png/dkb-pc-recomp), an unofficial PC version of the game.

- **Kongrade Patcher** puts mods in your game. To play mods, this is all you need.
- **Kongrade Editor** makes them: a 3D editor where you build a new layer of the game and share it as one small file.

[![Watch the demo on YouTube](docs/page/demo.jpg)](https://youtu.be/TT2U9LqCoN4)

Kongrade is made by players. The developers of Bananza do not make, approve or support it.

### ![A word from the author](docs/page/readme/a-word-from-the-author.svg)

First things first, let's address the elephant in the room: YES, this project was mostly made by Claude. Rest assured, I didn't
just sit around, and you will also notice that the project is far from complete.

I wanted a tool that makes it easy to create new levels with new challenges for Bananza, and very quickly I felt like adding
whole layers to the game. So that is what the patcher does: it adds layers that plug into one another through their entrance and
exit tunnels.

The files made by Kongrade Editor are `.bnzmap` files. They contain no file taken from the game, and they don't contain the files
of the mod itself either: they contain the recipe to cook you a mod, piping hot out of the patcher. That makes them very light and
easy to share, so don't be shy! Share your maps and enjoy, comrades.

### ![What you need](docs/page/readme/what-you-need.svg)

- Your own copy of the game, already installed with [DKB Recomp](https://github.com/Lucas-blip-png/dkb-pc-recomp). Kongrade holds **no file from the game** and cannot give you one.
- Windows 10 or 11, or Linux.

Kongrade was made and tested with the game's version 3.2.0. With another version, a mod may not work.

When you install the recomp, leave **"Use the RomFS where it is"** unticked: Kongrade reads the packed copy of the game's files
(`romfs/romfs.bin`), which that option does not make.

### ![Install](docs/page/readme/install.svg)

**Windows**

1. Open the project's **Releases** page and download `Kongrade-Setup-….exe`.
2. Open it and tick the apps you want. Each one gets its own shortcut.

Windows may say that the publisher is unknown, because Kongrade has no paid certificate.

**Linux**

1. Open the project's **Releases** page and download `Kongrade-…-linux.AppImage`. This file holds both apps: there is nothing to install.
2. Allow it to run: in the file's Properties, or in a terminal with `chmod +x Kongrade-*.AppImage`.
3. Open it: this is Kongrade Editor. For Kongrade Patcher, start the same file in a terminal with `--patcher`:

```
./Kongrade-*.AppImage --patcher
```

At the first start of each app, choose the recomp's install folder: the one that holds `romfs` and `mods`. The `.sha256` file beside
each download lets you check that your file is the right one.

### ![Play a mod](docs/page/readme/play-a-mod.svg)

A mod is a `.bnzmap` file.

1. Close the game and open **Kongrade Patcher**.
2. Click **Import mod** and choose the `.bnzmap`. The app shows what the mod changes before it adds it.
3. Click **Install**, wait for the message at the end, then start the game.

An install can take several minutes: Kongrade Patcher builds the maps again, from your own game files. Several mods can follow each
other, one under the other; drag a card by its grip to change their order. To take a mod out of the game, remove its card, then
click **Install** again.

**Your saves:** Kongrade Patcher copies them before each install. To put a copy back, close the game and open Parameters, Saves. A
save made with a mod may not load the same way once the mod is gone.

### ![Make a mod](docs/page/readme/make-a-mod.svg)

Open **Kongrade Editor**. The menu at the top left changes what you do:

| Environment | What it is for |
| --- | --- |
| **View** | Look at the game's own maps, and capture the elements you like into your catalogue |
| **Create** | Build your layer: land, water, characters, enemies, bananas, barrels, cameras, and how far the player can go |
| **Script** | Decide what happens, and when: a door opens, an enemy comes, a character speaks |
| **Import** | Turn a 3D model of your own into a piece of the game's terrain |
| **Export** | Check your mod, try it, and write the `.bnzmap` to share |

A mod adds a new layer under a map of the game and leaves the game's own layers as they are. Changing those is possible too, but
only in the risky mode (Parameters, About): such mods can break the game's progression.

An AI app on your computer can also build with you in the editor (Parameters, AI assistant). It gets the same tools as you, and nothing more.

### ![Your computer is safe](docs/page/readme/your-computer-is-safe.svg)

- Both apps work without the Internet: they send nothing and download nothing.
- Your game files are read, never changed. Mods go to the recomp's `mods` folder; one you already had is set aside, not deleted.
- A `.bnzmap` is a list of changes, never a program. It is checked before it is read, and it cannot run code or write files elsewhere.

No check is perfect: take mods from people you trust.

### ![If something goes wrong](docs/page/readme/if-something-goes-wrong.svg)

- **The game crashes with a mod.** Remove the mod's card, click Install, and start the game again.
- **The apps do not find the game.** Parameters, Install folder: choose the folder that holds `romfs`.
- **The editor takes a lot of space.** It keeps the game's textures so that maps open faster: several hundred MB after many maps. Parameters, Storage shows what takes space, and clears it.
- **Something else.** Open an issue on this page: say what you did, what you saw, and the versions shown in Parameters, About.

### ![For programmers](docs/page/readme/for-programmers.svg)

Kongrade is written in TypeScript, with Electron and three.js. You need Node.js 24 or newer.

```
npm install
npm run editor
npm run patcher
npm run check
```

`npm run check` checks the types and runs every test. The tests that read the game are skipped when it is not found; to run them, set
`BNZ_RECOMP_INSTALL` to the recomp's install folder, or write it in a file `local-settings.json` at the root of the project:
`{ "recompInstallFolder": "C:\\path\\to\\the\\install folder" }`.

- [`docs/DEVELOPER.md`](docs/DEVELOPER.md): how the code is organised, how the game's formats work, how the installers are made.
- [`docs/DESIGN.md`](docs/DESIGN.md): the look of both apps.
- [`docs/GLOSSARY.md`](docs/GLOSSARY.md): the words of the project.

### ![Licence](docs/page/readme/licence.svg)

Kongrade is shared under the **Creative Commons BY-NC-SA 4.0** licence: the full text is in [`LICENSE`](LICENSE). In short:

- **Use it, change it, share it:** yes, for free.
- **Sell it:** no, and not a changed version either.
- **Name it:** when you share Kongrade or a part of it, name the project, link to it and to the licence, and say what you changed.
- **Keep it open:** a changed version that you share keeps this same licence.

Videos and streams about Kongrade are allowed, with ads too. The licence covers Kongrade, not the mods you make with it.

To name the project, copy this line:

> Kongrade (https://github.com/jonathaninacio/Kongrade), © 2026 the Kongrade project, licence [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

### ![Credits](docs/page/readme/credits.svg)

The 3D views are drawn by [three.js](https://threejs.org), and both apps run on [Electron](https://www.electronjs.org).

The fruit paintings of the Parameters keep their own licence, CC BY-SA 4.0, as the photos they are made from ask: see
[`editor/renderer/fruits/CREDITS.md`](editor/renderer/fruits/CREDITS.md).
