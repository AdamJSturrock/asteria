# Asteria

Explore a procedurally generated universe in a WebGPU browser. Pick a star, enter its planetary system, land, walk through coastal woodland or take your ship underwater. You can fly back out to the cosmic web on the same canvas.

[Open Asteria in your browser](https://adamjsturrock.github.io/asteria/).

## First flight

Use Node.js 22.12 or later and a browser with WebGPU enabled.

```sh
npm ci
npm run dev
```

Open the local address printed in the terminal. Each fresh visit suggests a different universe seed. Choose **Generate universe**, then keep the URL to revisit it. Enter `Asteria` for the original catalogue, including Sol. For a quick trip to Earth, append `?system&here&land=2` to the local address. For a generated ocean world, try `?system&visit=0,0,200,0,0,0,0,17,0,0,0,0,0,0&land=1`.

In **Galaxy settings**, adjust **Core bulge** to round out the centre and **Arm warp** (or **Disc warp** in irregular galaxies) to bend the outer disc. Set both to zero for a flat profile. **Copy link** saves the shape with your visit.

[Visit a stellar nursery](https://adamjsturrock.github.io/asteria/?seed=Asteria&nursery=0). Drag to orbit the cloud or fly through its red filaments. Switch on **Near-infrared vision** in **Galaxy settings** to see stars behind the dust. Change `nursery=0` to `nursery=1` to visit the next region in the same galaxy.

Open **Timeline** to run the universe from the Big Bang to 150 billion years. **Log scale** gives each tenfold age the same length. In the **Cosmic web** and **Universe** views, **Horizons** marks the Hubble radius and the event horizon, the furthest that light leaving now can ever travel. Add `?age=100` to open at 100 billion years.

**Distant galaxies** in **Galaxy settings** sets how they look from inside a galaxy. *Stylised* keeps the web as a soft glow. *Realistic* dims each galaxy by the light that reaches you. **Realistic light** in the toolbar switches between them.

**Intergalactic gas** in **Galaxy settings** shows the thin gas that fills the cosmic web, lit by its galaxies: warm around clusters, faint blue along filaments. *Stylised* makes it a visible glow, *Realistic* leaves it nearly invisible as it is to the eye, and *Off* hides it.

The universe is one seamless grid of 1.27 million cells, 700 million light-years a side, holding about 307 billion galaxies. Every galaxy you can see can be selected and visited, including those in the dark outer shell whose light has not reached us yet.

On the ground, press **E** to walk or **Space** to lift off. In flight, drag to steer, use **WASD** to move, **Space** and **X** to climb and descend, and **F** to brake. Try **Dive** on a wet planet or change **Weather** to see the sea respond to a storm. **Day** speeds up the planet's own clock or stops it.

Woods reach to the horizon. Fly up from a forest and the same trees stay in place as they shrink into the colour of the land, with the planet's own species, dry belts, rivers and tree line. Add `?forest=tint` to see the land without the distant trees.

When landed, press **Shrink** (or **Z**) to shrink into the ground beneath the ship. Hold **Z** to go deeper and **X** to grow back, scroll to change scale, use **WASD** to drift and drag to look around. The site opens into grains, cells or crystals from what that spot is made of, then past the wavelength of light into an electron view, molecules, an atom, its nucleus, quarks, quantum foam and the Planck length. Press **Full size** (or **G**) to return to the surface, or click a mark from human size down on the scale ruler along the right edge to travel there. The ruler shows the width of your view in every view, from the observable universe to the Planck length. Add `?shrink=-10` alongside `land=` to open straight at a scale.

Every planet is made of real elements. Open **Elements** to see its core, air and gravity on a periodic table, and how high you can jump there. In **Scan planets**, choose an element to list the richest worlds first.

Gas giants follow their heat. Ammonia clouds make cream and rust belts, water clouds are white over blue, warmer air is clear and deep blue, and the hottest giants glow through their clouds at night. Fly behind a ringed planet to see the dust light up.

Asteroid belts and comets are made of the same elements. Belts form where a giant planet's resonances kept rock from gathering into a planet: the Sun's main belt runs from Jupiter's 4:1 resonance to its 2:1, with the Kirkwood gaps in between. Trojans share a giant's orbit, and ice belts lie beyond the last planet. Each asteroid takes the colour of its rock: pale enstatite, tan stone, dark carbonaceous rock, metal, basalt or reddened ice. A comet wakes as it nears its star. Its head and tails glow by what it froze from: green diatomic carbon, violet cyanogen, blue carbon monoxide ions, orange water ions and yellow sodium. Choose a belt or comet in the system bar to fly there. In a belt you arrive beside one of its larger bodies, among a swarm of tumbling rocks of the belt's own kinds. At a comet, zoom in through the coma to its dark nucleus and the jets rising from its sunlit side. **Elements** shows what either is made of.

Fly into a planet's rings or through a belt and the camera is among their bodies: ice chunks from a metre to a house across in the rings, thinning out in the gaps, and rocks up to a few kilometres in a belt. They are the same every time you pass, and the planet's shadow falls across the rings. **Asteroid belts** in **Galaxy settings** sets how full a belt is. *Stylised* crowds it with rock from pebbles to kilometre bodies, in drifts and open lanes that fade into a haze along the belt. *Realistic* leaves it nearly empty, as real belts are. Add `?belts=realistic` to open with that choice.

Every star system moves through its galaxy, and its plane faces its own way. The Sun's is tilted 60° to the Milky Way, as it is in the sky. Zoom out from a system and its orbits open into the paths it leaves behind: each planet winds a corkscrew around its star's wake. **Motion through galaxy** in **Galaxy settings** sets the pace. *Stylised* slows the star until the loops are easy to follow. *Realistic* uses its true speed, about 250 km/s for the Sun, so the outer planets' paths run almost straight. *Off* keeps the closed orbits.

## Build and test

- `npm run build` prepares a static site in `dist/`. Serve it over HTTPS or on localhost. Run `npm start` to preview a build.
- `npm test` checks terrain, relief, ground materials, rivers, planet composition, gas giants and rings, asteroid belts and comets, plants, orbital motion, galactic motion, photometry, cosmic expansion, weather and resource disposal.
- `npm run test:flight` builds and flies a regression route in Chrome. It needs a WebGPU-capable machine. Set `CHROME_BIN` to use a specific Chrome executable.

The entry point is [webgpu_lights_galaxy.html](examples/webgpu_lights_galaxy.html). The [Asteria modules](examples/jsm/asteria/) contain the ship, surface flight, oceans, atmosphere, vegetation and orbital systems.

## Rendering and credits

The starting point and pinned [Three.js runtime](vendor/three) come from [Adam's Three.js fork at b4f1ce7](https://github.com/AdamJSturrock/three.js/tree/b4f1ce7dad95b2988fbfd129b5b5d06d6402eaa3). The custom lighting modules depend on that build's node APIs. The [MIT licence](LICENSE) accompanies the runtime.

- [The Matrix](https://github.com/AdamJSturrock/the-matrix) informed the wind coordinates and bounded terrain cache. Weather runs locally from the seed, position and elapsed time. [Licence](notices/the-matrix.txt)
- [ProcThreeTree](https://github.com/AdamJSturrock/ProcThreeTree) supplied the tree designs and informed distant rendering and weather transitions. Asteria projects each species onto three intersecting planes for distant views, using the same positions and colours as nearby trees. `node scripts/bake-plants.js <ProcThreeTree folder>` packs the 48 plants and stones in [examples/models/asteria](examples/models/asteria). [Licence](notices/procthreetree.txt)
- Planet composition uses the Solar System abundances and condensation temperatures in [Lodders 2003](https://doi.org/10.1086/375492). Atomic weights, densities, melting and boiling points come from Wikipedia's [List of chemical elements](https://en.wikipedia.org/wiki/List_of_chemical_elements), and the air of the Sun's planets from NASA's planetary fact sheets.
- Giant planets carry their cloud colours backwards through a seeded wind that neither gathers nor loses air. The idea follows the curl-noise work of Bridson, Hourihan and Nordenstam (2007) and the approach of [worldsmith](https://github.com/ovidiuvio/worldsmith). The code here is our own. Cloud families follow Sudarsky, Burrows and Pinto (2000), and the rings of the Sun's planets sit at their measured radii.
- [SphereCraft](https://github.com/AI-Three-D/spherecraft) informed the close-up ground: surfaces drawn from blades and stones, and materials that interlock by height. Asteria's generator and shader are its own code.
- Valleys use the priority-flood method of Barnes, Lehman and Mulla (2014) and the implicit erosion step of Braun and Willett (2013), written from the papers.
- [AnyWater](https://github.com/apekshik/anywater) was a visual reference for the original WebGPU ocean shaders.
- [Earth, Moon and elevation imagery credits](examples/textures/asteria/credits.txt) include NASA Earth Observatory and the teams behind the individual datasets.
