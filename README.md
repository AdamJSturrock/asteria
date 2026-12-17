# Asteria

Explore a procedurally generated universe in a WebGPU browser. Pick a star, enter its planetary system, land, walk through coastal woodland or take your ship underwater. You can fly back out to the cosmic web on the same canvas.

[Open the hosted edition](https://asteria.adam-sturrock575550.chatgpt.site/) or run this checkout for the latest changes.

## First flight

Use Node.js 22.12 or later and a browser with WebGPU enabled.

```sh
npm ci
npm run dev
```

Open the local address printed in the terminal. Each fresh visit suggests a different universe seed. Choose **Generate universe**, then keep the URL to revisit it. Enter `Asteria` for the original catalogue, including Sol. For a quick trip to Earth, append `?system&here&land=2` to the local address. For a generated ocean world, try `?system&visit=0,0,200,0,0,0,0,17,0,0,0,0,0,0&land=1`.

In **Galaxy settings**, adjust **Core bulge** to round out the centre and **Arm warp** (or **Disc warp** in irregular galaxies) to bend the outer disc. Set both to zero for a flat profile. **Copy link** saves the shape with your visit.

On the ground, press **E** to walk or **Space** to lift off. In flight, drag to steer, use **WASD** to move, **Space** and **X** to climb and descend, and **F** to brake. Try **Dive** on a wet planet or change **Weather** to see the sea respond to a storm.

## Build and test

- `npm run build` prepares a static site in `dist/`. Serve it over HTTPS or on localhost. Run `npm start` to preview a build.
- `npm test` checks terrain, orbital motion, photometry, weather, woodland placement and resource disposal.
- `npm run test:flight` builds and flies a regression route in Chrome. It needs a WebGPU-capable machine. Set `CHROME_BIN` to use a specific Chrome executable.

The entry point is [webgpu_lights_galaxy.html](examples/webgpu_lights_galaxy.html). The [Asteria modules](examples/jsm/asteria/) contain the ship, surface flight, oceans, atmosphere, vegetation and orbital systems.

## Rendering and credits

The starting point and pinned [Three.js runtime](vendor/three) come from [Adam's Three.js fork at b4f1ce7](https://github.com/AdamJSturrock/three.js/tree/b4f1ce7dad95b2988fbfd129b5b5d06d6402eaa3). The custom lighting modules depend on that build's node APIs. The [MIT licence](LICENSE) accompanies the runtime.

- [The Matrix](https://github.com/AdamJSturrock/the-matrix) informed the wind coordinates and bounded terrain cache. Weather runs locally from the seed, position and elapsed time. [Licence](notices/the-matrix.txt)
- [ProcThreeTree](https://github.com/AdamJSturrock/ProcThreeTree) supplied the tree designs and informed distant rendering and weather transitions. Asteria projects each species onto three intersecting planes for distant views, using the same positions and colours as nearby trees. [Licence](notices/procthreetree.txt)
- [AnyWater](https://github.com/apekshik/anywater) was a visual reference for the original WebGPU ocean shaders.
- [Earth, Moon and elevation imagery credits](examples/textures/asteria/credits.txt) include NASA Earth Observatory and the teams behind the individual datasets.
