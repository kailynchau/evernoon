# Evernoon

An open-world fantasy RPG about a world that ran out of time. It runs in the browser, with nothing to install.

**[Play Evernoon](https://kailynchau.github.io/evernoon/)**

![A traveller on a grassy cliff above a walled city at dawn](docs/title.jpg)

The sun stopped a thousand years ago. Wren wakes on a cliff holding the last watch that still ticks, and sets out across four nations frozen at dawn, noon, sunset and midnight to start the Great Clocks again.

| Zenithar, always noon | Vesperine, always sunset | Nocthollow, always midnight |
|---|---|---|
| ![Zenithar](docs/zenithar.jpg) | ![Vesperine](docs/vesperine.jpg) | ![Nocthollow](docs/nocthollow.jpg) |

## What's in it

- Five acts, five bosses and two endings, with free exploration afterwards
- Five heroes, each with a skill and a burst, and 10 reactions set off by switching between them
- Walking, climbing, swimming, gliding and fast travel
- 4 side quests, 43 chests and 46 lost seconds to find

## Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Move, look | WASD, mouse | Left stick, drag the view |
| Attack, dash | Left click, right click | Buttons on the right |
| Skill, burst | E, Q | Small ring, large ring |
| Jump, then glide | Space, Space again | Jump, Jump again |
| Talk, open | F | Tap the prompt |
| Switch hero | 1 to 5 | Tap a portrait |
| Map, menu | M, Esc | Buttons at the top |

Progress saves by itself in the browser you play in.

## Install it as an app

- **Chrome or Edge:** choose **Install app** on the title screen, or the install icon in the address bar.
- **iPhone or iPad:** in Safari, tap Share, then **Add to Home Screen**.

After the first visit the game also starts offline.

## Run it yourself

There is no build step. Open `index.html` in a browser, or serve the folder to get the install and offline features too:

```
python -m http.server 8000
```

Then open http://localhost:8000.

| File | What it holds |
|---|---|
| `js/world.js`, `js/gfx.js` | Terrain, sky, water, grass, lighting and effects |
| `js/towns.js`, `js/chars.js` | Buildings and characters, all made in code |
| `js/game.js` | Movement, camera, combat, enemies and bosses |
| `js/story.js` | Quests, dialogue, collectibles, saving and endings |
| `js/ui.js`, `js/audio.js` | Menus and map, music and sound |
| `js/app.js`, `sw.js` | Install button and offline support |

If you add or rename a file, add it to the list in `sw.js` too.

## Credits

Built with [Three.js](https://threejs.org) (MIT). The fonts are Marcellus and Nunito (SIL Open Font License). Their license texts are in `vendor/` and `fonts/`.
