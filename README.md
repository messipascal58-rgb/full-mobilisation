# Full Mobilisation

A 3D real-time strategy game that runs in the browser, on phone or computer. Pick the USA, Russia or China, gather resources, build a base, raise an army through three ages and destroy the enemy headquarters.

**Play:** https://messipascal58-rgb.github.io/full-mobilisation/

## Files

| File | What it does |
|---|---|
| `data.js` | All settings: countries, units, buildings, costs and match-ups |
| `maps.js` | The maps |
| `sim.js` | The rules of the game |
| `ai.js` | The computer player |
| `models.js` | The 3D vehicles, aircraft and buildings |
| `people.js` | The soldiers and how they move |
| `tex/` | Textures for ground, buildings, cloth, metal, plants, smoke and fire |
| `view.js` | Graphics, map and effects |
| `ui.js` | Menus and controls |
| `sound.js` | Music and sound effects |
| `index.html` | The page itself |

There is no build step. To run it on your own computer, serve the folder (for example `python3 -m http.server`) and open the address it gives you.

Graphics use [three.js](https://threejs.org), loaded from a CDN.
