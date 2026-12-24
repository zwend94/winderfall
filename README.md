# Wilderfall

A complete, original browser-based 3D open-world adventure built with Three.js and Vite. Explore a seamless procedural world, awaken ancient waystones, help the people of Hearthaven, hunt gloomwolves, defeat the Hollow Warden, and keep wandering after the main journey ends.

## Play

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. For a production build:

```bash
npm test
npm run build
npm run preview
```

## Controls

| Input | Action |
| --- | --- |
| W A S D | Move relative to the camera |
| Mouse | Orbit the third-person camera |
| Shift | Sprint |
| Space | Jump |
| Left click / F | Sword attack |
| E | Talk, gather, or awaken a waystone |
| Q | Drink a healing potion |
| M | World map and waystone fast travel |
| J | Quest log |
| I | Inventory and potion crafting |
| Esc | Pause / close a panel |

## Open-world systems

- Deterministic, effectively infinite terrain streamed in chunks with distance-based unloading and a per-frame generation budget.
- Meadow, forest, shore, and highland biomes; old roads; water and swimming; procedural vegetation and resources.
- Seven handcrafted procedural landmarks, location discovery, and three unlockable fast-travel waystones.
- Third-person movement, jumping, sprinting, swimming, terrain-aware camera obstruction, sword combat, enemy AI, and a boss encounter.
- Main and side quests, NPC dialogue, experience levels, gold, gathering, crafting, and potions.
- A six-minute day/night cycle, dynamic lighting, stars, particles, and original procedural Web Audio.
- Minimap, world map, quest log, inventory, autosave, and versioned local saves. Generated terrain is never stored; only the seed and player changes are saved.

No downloaded models, textures, music, or other external game assets are used.

## Architecture

- `src/math.js` — seeded noise, terrain elevation, biome and road queries.
- `src/world.js` — chunk streaming, instanced scattering, resources, collisions, atmosphere.
- `src/landmarks.js` — procedural villages, waystones, ruins, grove, and tower.
- `src/player.js`, `src/enemies.js`, `src/npcs.js` — gameplay entities and AI.
- `src/state.js` — quest/progression rules and defensive, versioned persistence.
- `src/ui.js`, `src/style.css` — HUD, menus, maps, dialogue, and responsive presentation.
- `src/audio.js`, `src/effects.js` — synthesized sound and particle feedback.

## Deploy to Vercel

The included `vercel.json` configures Vercel to install with `npm ci`, build with Vite, and publish `dist`.

```bash
npx vercel login
npx vercel --prod
```

Run those commands from the project root in a network-enabled environment. The first command authenticates your Vercel account; the second creates or updates the production project. Alternatively, import the repository into Vercel and keep the detected Vite settings.

## Open-source research

The implementation was informed by these widely used or highly rated projects. Wilderfall uses original code and assets; no game assets were copied.

- [Three.js](https://github.com/mrdoob/three.js) (~122k stars, MIT): renderer, scene graph, instancing, and third-person collision/camera ideas from its examples.
- [Babylon.js](https://github.com/BabylonJS/Babylon.js) (~26.8k stars, Apache-2.0): spatial selection and dynamic-object culling architecture.
- [PlayCanvas](https://github.com/playcanvas/engine) (~17.6k stars, MIT): draw-call batching and culling tradeoffs.
- [Godot demo projects](https://github.com/godotengine/godot-demo-projects) (~10k stars, MIT): obstruction-aware follow-camera techniques.
- [BrowserQuest](https://github.com/mozilla/BrowserQuest) (~9.4k stars, MPL-2.0 code / CC-BY-SA-3.0 content): browser RPG persistence and progression design reference.
- [THREE.Terrain](https://github.com/IceCreamYou/THREE.Terrain) (~942 stars, MIT): deterministic terrain-surface scattering.
- [ProceduralTerrains](https://github.com/ZyFou/ProceduralTerrains) (~788 stars, MIT core): budgeted infinite-world streaming and unload hysteresis.
- [minecraft-threejs](https://github.com/vyse12138/minecraft-threejs) (~582 stars, MIT): seeded generation and instanced rendering in a Three.js/Vite game.

Star counts were approximate when researched in December 2026. Refer to each repository for its current license and terms.

## License

MIT. See [LICENSE](LICENSE).
