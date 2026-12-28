# The catalogue

The **Asset catalogue** has everything that you can place in a map. Open it in **Create**, with the book on the left. Drag a card
into the view. You can also click a card, then click in the view as many times as you want. Escape stops.

| Category | What it has |
|---|---|
| **Essentials** | What Kongrade makes for you: water, barrels, cameras, scripts, zones. |
| **NPCs** | The characters of the game. |
| **My models** | Your own 3D models. |
| **My builds** | The groups that you kept. |
| Your categories | What you took from the maps of the game. |

A new map already has its tunnels, its landing, its two cameras and its return cannon. A map has only one of each, so they are not in
the catalogue. If you delete the **Return cannon**, its card comes back in **Essentials**.

## Take an object from the game

1. Choose **View** in the menu at the top left.
2. Click **Map** and choose one. **Scenario** chooses the moment of the story, and **Sublayer** chooses the floor. Then click
   **Load**.
3. Right-click an object, and choose **Capture**. If you select several objects first, they make one card.

Use **Capture with dependencies** when the object works with others, such as a button and its door. The card then has them all.

The characters are not captured. They are already in **NPCs**.

The first time, a card goes to **Uncategorized**. Its menu puts it in a category that you name.

### See the hidden things

The four modes at the top show different elements of the same map:

- **Scene**: what the player sees.
- **Source**: the shapes that the ground was made from.
- **Area**: invisible boxes, such as water, death or music.
- **Action**: switches, effects, and what makes things happen.

**First person** lets you walk in the map with the keys. The slice cuts the map in two, to look inside.

## Use your own 3D model

**Voxelize** turns a 3D model into ground of the game. DK can walk on it and break it. The model comes from STL files, which most
3D programs can save.

1. Choose **Voxelize** in the menu at the top left. You do not need a mod yet.
2. Drop your STL files on the page, or click the zone to choose them. Several files make one model. Each file is one part, with
   its own material.
3. If the model is lying on its side, click **Stand it up** until it stands well.
4. Write its **Width**, its **Height** or its **Depth**, in metres. The two others follow.
5. Choose the **Voxel size**. Small voxels show more details. Large voxels make a lighter mod. All the sizes show
   on the map that the player opens in the game.
6. Choose the material of each part.
7. Click the button **Voxelize**. The page now shows the model as the game will show it.
8. Click **Place it in the map**. The editor goes to Create, and a click in the view places the model. If you have no mod, make one
   first.

Your models are saved by themselves. They are in the catalogue, under **My models**, and you can place them in all your mods.

### Compare the size with DK

Donkey Kong stands on the model, where your mouse is. He has his real size, so you see at once if a door is too low or if a step is
too high. The button with his head, at the top right, hides him.

The button beside it shows the textures of the game, or one plain colour for each material.

### Choose the materials

Each part has a card with a picture of its material, and a few words that say what it does: **Edible**, **Cold**, **Sticky**,
**Burns DK**… The small arrow of the card shows the rest.

All the parts take their materials from the same world of the game. If you choose a material of another world, the whole model goes
to that world. The page tells you when a part has to change its material.

You can still change the materials once the voxels are made.

### Change the model later

Open Voxelize again and click the model in the list. **Voxelize again** goes back to your 3D model, where you can change its size,
its voxels and its parts. Every copy in the map that is open changes with it. Your other maps stay as they are.

If a model came with the map, and is not in your catalogue, click one of its copies in Create, then **Edit in Voxelize**. The model
joins your catalogue.

### Delete a model

- For one model, put the mouse on its card in the catalogue, and click the cross. The bin of Voxelize does the same.
- For all your models, open the **Parameters**, then **Storage**, and click **Delete all**.

The copies that are already in your maps stay.

### When something is wrong

- A part has holes in its surface: its inside may be wrong in the game. Close the holes in your 3D program, then add the file
  again.
- **Too many voxels**: choose larger voxels, or make the model smaller.
- **No voxel was made**: the model is too thin for this size of voxels. Choose smaller voxels, or make the model larger.

Only use models that you are allowed to share.

## Good to know

- Everything that is not ground is a copy of an object of the game. You cannot make a new kind of enemy or of object.
- The card keeps what the object needs. So you can use it in every map, without loading the game's map again.
- Your map keeps its own copy of each card that it uses. If you remove a card from the catalogue, your maps do not change.
