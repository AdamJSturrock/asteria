# 01 Audit: what one descent looks like today

Commit 1232eb9. Captured 2026-12-17, 16:05 to 16:12, headless Chrome 159.0.8154.59 on the M4 worker.
Canvas 1920x1200 (the app's cap), saved at 1440x900. Script: `docs/planet-quality/capture-audit.mjs`. 154 clean captures plus 6 with the HUD. No page or GPU errors.

Sheets: [all worlds by stage](../captures/audit-grid.jpg), [straight down](../captures/audit-down.jpg), [hand-over](../captures/audit-handover.jpg), [clouds](../captures/audit-clouds.jpg).
Raw numbers, sun angles, coordinates and URLs: `captures/audit/audit.json` and `worlds.json`.

Short names used below: **page** = `examples/webgpu_lights_galaxy.html`. Flight, Sky, Terrain, Geography, Flora, Canopy, Water = `examples/jsm/asteria/Asteria<Name>.js`.

## 1. The answer

1. From 3 radii out, the planets are decent. Everything between low orbit and the ground is weak, and the ground itself is nearly empty.
2. The worst single fault is exposure. Between 165 km and 60 km the app raises exposure 5.9 times, but the globe's shader is still tuned for the orbital value. Every world burns out to white. The burnt globe then stays visible as a white band at the horizon down to about 5 km.
3. The second is missing scale. Terrain reads a 256x128 map (one texel is 132 to 156 km on these worlds) and adds at most 82 m of noise. Nothing exists in between, so there are no mountains, valleys or coasts at flying height.
4. The same place is not the same place. The Land button, the orbital map and free flight show three different landscapes at one coordinate. Clouds never match the map either.
5. Several ugly things are small bugs, not missing technology: the false lid in the sky, the missing limb glow in flight, molten lava drawn as yellow-green soil (section 5).
6. CPU cost is modest. The GPU budget goes mostly on redrawing the galaxy behind the planet (section 6).

## 2. How to repeat a capture

Worlds were picked by searching 24,000 stars for single, sunlike hosts and typical sizes. Ocean is the address used by the flight test.
All addresses start `?benchmark&system&visit=0,0,200,0,0,0,0,ID,0,0,0,0,0,0`.

| World | Name | ID | Then add | Sun |
|---|---|---|---|---|
| Earth-like | Aeles G0000-4T14-00-00 e | 224248 | `&planet=3&lat=31.34&lon=-95.34` | 42° |
| Ocean | Belion G0000-000H-00-00 c | 17 | `&planet=1&lat=-19.29&lon=90.58` | 36° |
| Desert | Wynae G0000-1QYJ-00-00 b | 81595 | `&planet=0&lat=33&lon=32.48` | 30° |
| Ice | Ryneon G0000-IONZ-00-00 h | 871775 | `&planet=6&lat=41.3&lon=-77.08` | 38° |
| Lava | Rynas G0000-2CPP-00-00 b | 109789 | `&planet=0&lat=-1.86&lon=-118.58` | 37° |
| Gas giant | Lorar G0000-BU5O-00-00 b | 552300 | `&planet=0`, then press Fly through clouds | over 30° |
| Real Earth | Sol | none | `?benchmark&system&here&time=0&planet=2&lat=26.36&lon=34.14` | 45° |

- These links use free flight (planet-fixed terrain). Replace `&planet=N&lat=..&lon=..` with `&land=N` for the scripted Land site, or with `&planet=N&loworbit` for the Low orbit button.
- Flight was driven by real key events. I hid the ship and cockpit by skipping their draw calls. The HUD row keeps them.
- `?benchmark` holds render quality at 1. Live play can lower it (section 6).
- Heights are above the ground, so sites on high plains sit higher above sea level: desert 4.4 km, ice 3.1 km, lava 1.5 km.

## 3. World by world

### Earth-like

| Stage | Capture | What is wrong | Cause |
|---|---|---|---|
| 3 radii | [space](../captures/audit/earth-space.jpg) | Good shape. Every coast has the same sandy outline. Clouds are painted smears. The polar cap is flat white. | Beach colour covers a fixed height band of about 256 m, which is tens of km wide (page 6067). Clouds are baked into the colour map (page 6079-6081, 6128). |
| Low orbit, button | [loworbit](../captures/audit/earth-loworbit.jpg) | Soft and out of focus. | 26 km texels in the promoted 1536x768 map (page 5966); one pixel covers about 0.5 km. |
| Low orbit, flight | [orbit](../captures/audit/earth-orbit.jpg) | Blurrier, with no blue limb across the middle and black wedges where the limb glow stops. | Far plane cuts the atmosphere shell, and flight has no bloom (section 5, item 7). |
| Low orbit, down | [orbit-down](../captures/audit/earth-orbit-down.jpg) | Sawtooth coast, brushed streaks. | Texel steps in the same map. |
| 100 km | [100km](../captures/audit/earth-100km.jpg) | Land burns to cream, sea to pale cyan. Grey flecks of cloud with no light on them. | Exposure (section 5a). |
| 30 km | [30km](../captures/audit/earth-30km.jpg) | Brown land has turned orange. A white wall circles the view. | Terrain has faded in over a globe that is still burnt out. |
| 10 km | [10km](../captures/audit/earth-10km.jpg) | Flat cloud sheet, white horizon band, no terrain shape in the gaps. | 11 steps and a single light sample per step (Sky 155-184). |
| 3 km | [3km](../captures/audit/earth-3km.jpg) | Whiteout: a smooth pale floor with no cloud forms. | Camera sits at the slab top (1.25 to 3.2 km), where 11 steps cover up to 21 km (Sky 155, 161). |
| 300 m | [300m](../captures/audit/earth-300m.jpg) | One sand-coloured plane to the horizon, with a small disc of trees under the ship. | No relief between 132-156 km and 1 km. Trees stop at 660 m (section 5e). |
| Ground | [ground](../captures/audit/earth-ground.jpg), [feet](../captures/audit/earth-ground-feet.jpg) | Low-poly trees, lone spikes for grass, blurry sand. No rocks, litter or undergrowth. | One 256 px grey tile for all ground (Terrain 255-282). Each grass blade is one triangle (Flora 76-102). |

Normal player view, with ship and HUD: [orbit](../captures/audit/earth-hud-orbit.jpg), [100km](../captures/audit/earth-hud-100km.jpg), [30km](../captures/audit/earth-hud-30km.jpg), [10km](../captures/audit/earth-hud-10km.jpg), [3km](../captures/audit/earth-hud-3km.jpg), [300m](../captures/audit/earth-hud-300m.jpg). The ship is the most detailed thing on screen at every height.

### Ocean

| Stage | Capture | What is wrong | Cause |
|---|---|---|---|
| 3 radii | [space](../captures/audit/ocean-space.jpg) | Clouds form parallel stripes. No sun glint in this view. | Cloud noise is stretched along latitude (page 6079). |
| Low orbit | [orbit](../captures/audit/ocean-orbit.jpg), [button](../captures/audit/ocean-loworbit.jpg) | Blurred coast. The button view is a near-empty blue field. | 22 km texels. Open water has no wave or colour detail at this scale. |
| 100 km | [100km](../captures/audit/ocean-100km.jpg) | Sea turns swimming-pool cyan. | Exposure. |
| 30 km | [30km](../captures/audit/ocean-30km.jpg) | Straight diagonal shoreline. Two coastlines at once: terrain near, globe far. | Section 5d. |
| 10 km | [10km](../captures/audit/ocean-10km.jpg) | The coast makes a sharp corner. Pale lid along the top edge. | Sections 5d and 5b. |
| 3 km | [3km](../captures/audit/ocean-3km.jpg) | Whiteout, as on the Earth-like world. | Same. |
| 300 m | [300m](../captures/audit/ocean-300m.jpg) | Featureless mint-green plane. | Tint comes from one blended texel: (138, 171, 139). |
| Ground | [ground](../captures/audit/ocean-ground.jpg) | Best ground view, but the same trees and spikes as everywhere else. | One flora set for every wet world. |

### Desert

| Stage | Capture | What is wrong | Cause |
|---|---|---|---|
| 3 radii | [space](../captures/audit/desert-space.jpg) | Mottled, low contrast. Craters are thin double rings. | Crater rims are a pixel or two wide (page 6331-6375). |
| Low orbit, down | [orbit-down](../captures/audit/desert-orbit-down.jpg) | A chain of hard square blocks crosses the view. | A crater rim one 25 km texel wide, with lighting taken from screen derivatives of that map (page 7097-7100). |
| 100 km | [100km](../captures/audit/desert-100km.jpg) | Almost pure white. | Exposure. |
| 30 km | [30km](../captures/audit/desert-30km.jpg) | Blank beige disc inside a white ring. | Exposure, and no relief to draw. |
| 10 km | [10km](../captures/audit/desert-10km.jpg), [down](../captures/audit/desert-10km-down.jpg) | Looks like paper. White band, dark lid, night stars at midday. | Sections 5a, 5b and 5f. |
| 300 m | [300m](../captures/audit/desert-300m.jpg) | Flat plane with brushed streaks. | Texture stretched 8.9 to 1 here (section 5, item 8). |
| Ground | [ground](../captures/audit/desert-ground.jpg), [feet](../captures/audit/desert-ground-feet.jpg) | Smeared like wood grain. No rocks or ripples. | Same stretch. No scatter on dry worlds (Flora returns at once unless the world is earth or ocean). |

### Ice

| Stage | Capture | What is wrong | Cause |
|---|---|---|---|
| 3 radii | [space](../captures/audit/ice-space.jpg) | Pleasant. Cracks read as a drawn line map, with no depth. | Cracks are colour only (page 6091-6110). |
| Low orbit | [orbit](../captures/audit/ice-orbit.jpg) | Cracks become wide blurred blue bands. Ice goes grey-beige. | 23 km texels. |
| 100 and 30 km | [100km](../captures/audit/ice-100km.jpg), [30km](../captures/audit/ice-30km.jpg) | White, then blank grey. | Exposure, no relief. |
| 10 km | [10km](../captures/audit/ice-10km.jpg) | Visible grid of repeated tiles. Dark lid with stars. | The same 256 px tile, repeated every 128 and 512 m, is all that is left at this height (Terrain 303-304). |
| 300 m | [300m](../captures/audit/ice-300m.jpg) | Grey felt. The cracks seen from orbit do not exist. | Only tint reaches the ground, at 141 km per texel. |
| Ground | [ground](../captures/audit/ice-ground.jpg) | Broken polygon edges across the sky. Ice has no shine or translucency. | Section 5b. Roughness is fixed at 0.91 for all ground (Terrain 283). |

### Lava

| Stage | Capture | What is wrong | Cause |
|---|---|---|---|
| 3 radii | [space](../captures/audit/lava-space.jpg) | The most striking globe. The main lava lake clips to white. | Glow adds 5.8 red on top of a lit yellow map (page 7126). |
| Low orbit | [orbit](../captures/audit/lava-orbit.jpg) | Blurred flames. | 25 km texels. |
| 100 km | [100km](../captures/audit/lava-100km.jpg) | Entirely white. | Exposure. |
| 10 km | [10km](../captures/audit/lava-10km.jpg) | Yellow-green lawn. | Section 5c. |
| 300 m | [300m](../captures/audit/lava-300m.jpg) | Same lawn, no glow. | Section 5c. |
| Ground | [ground](../captures/audit/lava-ground.jpg) | Pale grass-green hills with small peach spots, at the centre of a lava lake. | Section 5c. The spots come from a texture threshold (Terrain 311), not from the lava map. |

### Gas giant

| Stage | Capture | What is wrong | Cause |
|---|---|---|---|
| 3 radii | [space](../captures/audit/gas-space.jpg) | Good bands. Bright bands clip to white. | Map brightness and exposure. |
| Low orbit, button (4,962 km) | [loworbit](../captures/audit/gas-loworbit.jpg) | Two soft stripes. | 287 km texels. |
| 450 km | [orbit](../captures/audit/gas-orbit.jpg) | Plain beige. | Same. |
| 100 km | [100km](../captures/audit/gas-100km.jpg) | White plain with grey flecks. | Exposure. |
| 30 and 10 km | [30km](../captures/audit/gas-30km.jpg), [10km](../captures/audit/gas-10km.jpg) | Earth's blue sky over ordinary cumulus. Band colours are gone. | Any kind that is not dry or icy gets Earth's blue (Sky 345, 356-357) and the same water-cloud slab (Sky 348, 132-133). |
| 300 m | [300m](../captures/audit/gas-300m.jpg) | A blank white floor. You stop above it and cannot descend. | The bare globe is the floor. "Ground" is fixed 620 m above it (Flight 161). |

### Real Earth, for reference

[space](../captures/audit/sol-space.jpg), [orbit](../captures/audit/sol-orbit.jpg), [100km](../captures/audit/sol-100km.jpg), [10km](../captures/audit/sol-10km.jpg), [300m](../captures/audit/sol-300m.jpg), [ground](../captures/audit/sol-ground.jpg).

- Orbit is much better than on generated worlds, for two reasons: a 4096 map (about 10 km texels), and a shader that erodes cloud edges with fine noise. That shader runs only for Earth (page 7402-7408).
- Below 100 km it has the same faults. The exposure burn is identical.
- The site is the Egyptian desert, yet it grows oaks, birches and meadow. Plants follow local noise and ignore the map (Terrain 238-251, Flora 226-228).

## 4. Special comparisons

### Hand-over from globe to terrain ([sheet](../captures/audit-handover.jpg))

- 90 to 50 km: the globe is burnt out and the terrain is still faint. The terrain fades in between 88 and 17 km (Flight 291).
- 35 km: the two pictures disagree. On the [ocean world](../captures/audit/ocean-handover-35km.jpg) a straight terrain shoreline overlaps the globe's curved bay.
- 25 to 15 km: the terrain disc ends in the white globe. At 10 km the terrain fades out between 59 and 103 km, while the horizon is over 350 km away (Terrain 646-647, 340-341).
- The two never matched. The globe reads the 1536x768 map, and the terrain keeps the 256x128 one on purpose (page 7186-7187, Geography 14). Rebuilding both maps in Node shows they disagree on land or water over 5.1% of the ocean site's 300 km surroundings (6.8% on the Earth-like world). Heights differ by 288 m and 362 m rms.

### Clouds ([sheet](../captures/audit-clouds.jpg))

- The Earth-like world has a spot the map calls clear (3% cloud) and one it calls overcast (90%).
- From [30 km at the clear spot](../captures/audit/earth-clouds-clear-30km.jpg) and [30 km at the overcast spot](../captures/audit/earth-clouds-overcast-30km.jpg), the sky is the same: the same holes in the same places. The spots are over 100 degrees of longitude apart.
- Cause: the cloud volume is sampled in metres from the landing point, which is always (0, 0), and seeded per planet (Sky 451, 166-173). Cover is a constant on wet worlds (Sky 461). The painted map is never read.
- So every arrival on a planet meets the identical cloud deck, whatever the orbital view promised.

### Land button against free flight at the same coordinates

| World | Land button | Free flight |
|---|---|---|
| Earth-like 5.47, -97.14 | [fjord with snowy peaks](../captures/audit/earth-landsite-300m.jpg) | [flat green plain](../captures/audit/earth-landsite-natural-300m.jpg) |
| Ocean -0.10, -20.63 | [wooded islands](../captures/audit/ocean-landsite-300m.jpg) | [open sea](../captures/audit/ocean-landsite-natural-300m.jpg) |
| Desert -30.04, -27.18 | [red canyon](../captures/audit/desert-landsite-300m.jpg) | [flat sand](../captures/audit/desert-landsite-natural-300m.jpg) |

The scripted sites look far better. They prove that relief at 100 m to 5 km does most of the work, even with today's materials. They are also pure invention: the map is blended in only beyond 3.4 km (Terrain 168-175).

## 5. Causes of the six defects the lead asked about, and four more

**a. White planet from about 160 to 60 km.** Flight 1681 raises exposure from the orbital 0.17 (page 8944) to 1 between 165 and 60 km.

| Height | 165 km | 130 km | 100 km | 80 km | 60 km |
|---|---|---|---|---|---|
| Exposure against orbit | 1.0x | 2.3x | 4.3x | 5.4x | 5.9x |

Flight 1682 compensates the star background. Nothing compensates the globe, whose shader multiplies sunlight by 5.25 for the orbital exposure (page 7109). It does not really end at 60 km: terrain merely covers it from 88 to 17 km, and the uncovered part is the white horizon band.

**b. Polygon edges in the sky, and the dark lid.** These are two faults, and neither is the sky dome's own edge.
- *The pale area above the edge* is the orbital atmosphere shell. The globe is cloned with its children (Flight 63), so the shell comes along (page 7426-7437). Its own light is zero this low (page 7143), but node materials take scene fog by default and the shell never turns it off. It adds fog colour to the sky. The edge is where the camera's far plane cuts it (Flight 253).
  - Check: from the edge position I computed the shell's depth there. Desert 10 km: 704 km against a far plane at 699 km. Desert ground: 552 against 545. (Those far-plane figures include 32-bit rounding. The code asks for 685 and 480.)
  - It shows only above 2 km over sea level, when the globe is visible (Flight 292). That is why lava ground (1.5 km) is clean, while desert (4.4 km) and ice (3.1 km) are not.
  - Ice ground looks jagged because the near plane is 6.5 cm and the far plane 480 km. Depth rounding then moves each large shell triangle's cut separately. This last step is my reasoning, not measured.
- *The dark band* is the real sky. Path length drops from 7 to 1 between 2° below and 7° above the horizon (Sky 86), so bright haze ends abruptly. Thin air makes it worse.

**c. Lava turning yellow-green.** The molten base colour is #ffd766, then brightened by up to 1.3 or more (page 6100-6101). Red clips at 255 while green keeps rising. The map pixel under this site is (255, 253, 121). In orbit, red glow hides that. The terrain takes 82% of the pixel as soil colour (Terrain 527) and never reads the glow channel. Over half (53%) of this world's molten area has this clipped yellow.

**d. Straight diagonal shoreline.** The coast is the zero line of a bilinear blend across one 132 km texel (Geography 112, 168-181). Terrain 95 then fades all added detail to nothing near sea level, so nothing breaks the line up. Traced in Node, it runs almost straight for at least 200 km, turns a sharp corner 29 km north of the site, and runs back the other way.

**e. Disc of trees.** Flora is hidden once the ship is above 660 m, and trees shrink away between 600 and 660 m from it (Flora 428, Canopy 20-24). From 300 m that is a small patch. Beyond it there is no far-tree layer or forest tint.

**f. Stars in the daytime sky.** The sky lets background light through by its own thinness (Sky 87, 99-103), with no allowance for a bright sky hiding stars. Overhead, starlight kept is 22% on desert, 27% on lava and 46% on ice, against 2% on the Earth-like world.

**7. Limb glow disappears in flight.** The far plane is 1.5 times the horizon distance (Flight 253), but the shell's visible far side is further away than that below roughly 1,100 km. The blue edge survives only at the sides of the frame, ending in [black wedges](../captures/audit/earth-orbit.jpg). Flight also draws straight to the screen (Flight 320), so it loses the bloom that space view has (page 4941).

**8. Stretched ground texture.** Coordinates come from flattening 3D planet positions onto one fixed plane (Terrain 428-429). Stretch depends on where you stand: 8.9 to 1 at the desert site, 3.9 at the real Earth site, about 2 elsewhere. It is over 3 to 1 on 35% of any planet.

**9. Colour shift on arrival.** The Earth-like site is brown in orbit and orange from 30 km. Terrain colour is about 90% map pixel (Terrain 527), so lighting or exposure must cause it. I did not isolate which.

**10. One material everywhere.** Roughness 0.91 and one grey tile serve sand, ice, rock and lava (Terrain 255-283). There is no wetness, sheen, or per-material normal detail.

**Small fixes worth doing early** (untested; they need no new system): leave the shell out of the cloned globe; scale the globe's output by the same factor as the background; read the glow channel in the terrain and stop the lava map clipping. They would remove several of the worst pictures before the larger work starts.

## 6. Baseline timing

Measured at 1920x1200, quality 1, ship drawn, 45 frames per cell, at display rate with at most two frames queued. Each cell is median CPU ms / median GPU ms. Machine load average was 1.5 to 1.9.

| Stage | Earth-like | Ocean | Desert | Ice | Lava | Gas | Real Earth |
|---|---|---|---|---|---|---|---|
| Low orbit | 1.1 / 21.7 | 2.0 / 8.5 | 1.2 / 11.9 | 1.8 / 22.0 | 2.1 / 9.5 | 2.3 / 9.1 | 1.9 / 28.8 |
| 100 km | 1.7 / 21.1 | 1.4 / 13.2 | 1.9 / 11.8 | 1.5 / 20.3 | 2.3 / 9.6 | 1.5 / 12.9 | 2.6 / 33.0 |
| 30 km | 1.9 / 21.0 | 1.8 / 12.8 | 1.9 / 12.2 | 1.8 / 19.9 | 1.9 / 10.1 | 1.7 / 12.9 | 3.2 / 32.9 |
| 10 km | 1.9 / 20.3 | 2.2 / 11.9 | 1.5 / 12.2 | 1.5 / 19.5 | 1.8 / 10.1 | 1.6 / 11.7 | 2.5 / 32.0 |
| 3 km | 2.1 / 18.4 | 2.0 / 11.4 | 2.2 / 11.9 | 1.9 / 19.2 | 2.1 / 9.8 | 2.1 / 10.1 | 2.7 / 31.6 |
| 300 m | 3.6 / 17.4 | 4.0 / 10.5 | 3.7 / 11.4 | 3.2 / 19.0 | 2.4 / 9.8 | 2.1 / 9.4 | 4.7 / 28.8 |
| Ground | 3.4 / 18.1 | 3.9 / 11.3 | 3.7 / 11.3 | 4.0 / 17.7 | 2.9 / 9.6 | none | 4.8 / 29.0 |

Draw calls run from 36 to 59 in flight and 80 to 92 on wooded ground. Triangles are about 0.6 to 0.8 million in flight and 2.0 to 2.3 million on wooded ground.

### Where the GPU time goes (measured by the lead, separate GPU slot)

Method: median of 20 frames, skipping every render that uses the galaxy camera.

| View | With galaxy | Without | Galaxy share |
|---|---|---|---|
| Earth-like, low orbit | 15.5 ms | 2.4 ms | 13.1 ms |
| Earth-like, about 257 m | 18.6 ms | 4.9 ms | 13.7 ms |
| Real Earth, about 257 m | 15.9 ms | 4.6 ms | 11.3 ms |

- **The galaxy redraw behind the planet costs 11 to 14 ms of today's frame.** The planet itself costs 2 to 5 ms. The redraw runs every frame in flight, even on the ground (page 7748-7757).
- This also fits my table: cost varies far more between star systems than between stages of one descent.
- Live play can hide the cost by lowering `quality` (to 0.32 at lowest), which thins the galaxy. Two limits: it reacts only once smoothed frame time passes 27 ms, and it is off while the clock is frozen, which includes every shared `visit` link (page 9959-9964, 5556). Between 16.7 and 27 ms the player simply drops below 60 fps.
- My numbers are higher than the lead's in two of the views: 21.7 against 15.5 ms in Earth-like orbit, 28.8 against 15.9 on real Earth. I kept two frames in flight, which can make GPU timestamps overlap, but I have not proved that is the reason. Use the lead's split for attribution. Do not mix the two sets.

### Movement and hitches

| World | Descent 100 km to 320 m: CPU median / p95 / worst | Flying at 300 m: CPU median / p95 / worst |
|---|---|---|
| Earth-like | 2.1 / 5.0 / 7.1 | 5.9 / 9.2 / 14.2 |
| Ocean | 2.0 / 4.6 / 6.9 | 5.9 / 8.3 / 10.8 |
| Desert | 1.9 / 4.2 / 6.1 | 4.6 / 7.3 / 11.4 |
| Ice | 2.1 / 5.0 / 7.1 | 4.4 / 8.7 / 11.4 |
| Lava | 1.9 / 4.8 / 8.5 | 3.3 / 7.5 / 8.5 |
| Gas | 1.3 / 3.3 / 4.1 | 2.2 / 3.7 / 4.8 |
| Real Earth | 3.2 / 6.1 / 13.0 | 5.5 / 10.1 / 15.6 |

- No frame passed 16.7 ms of CPU in these passes. Terrain rebuilds are not the visible hitch.
- The hitch is entry. The first flight frame blocks for **179 to 203 ms on wet worlds** and 77 to 107 ms on the others. Building the surface scene takes 92 to 108 ms of that when wet, 14 to 30 ms otherwise (Flight 738). A second bump of 20 to 56 ms comes near 85 km, when terrain first draws.
- Flying at 300 m, terrain is the largest CPU item: 3.7 ms median and 9.3 ms worst on the Earth-like world, before upload. In a profile of 240 frames, morphing took 258 ms, buffer writes 257 ms and height sampling 145 ms.

`terrain.update` alone, Earth-like world, ms (median / p95 / worst):

| | Hover | Forward |
|---|---|---|
| Walking height, standing | 0.8 / 1.1 / 1.2 | not measured |
| 30 m | 0.7 / 1.0 / 1.1 | 3.0 / 4.6 / 7.5 |
| 5 km | 0.4 / 0.6 / 0.6 | 1.4 / 5.3 / 9.0 |
| 60 km | 0.4 / 0.5 / 0.8 | 3.7 / 7.3 / 10.7 |

### Map promotion

| Map | Total time | Longest block |
|---|---|---|
| Overview, 256x128, generated | 5 to 6 ms each | all of it, once per planet |
| Promoted, 1536x768, generated | 242 to 346 ms | 5 to 10 ms |
| Promoted, 4096x2048, real Earth | 1,441 ms | 34 ms |

Promotion is already sliced and does not freeze the app. These figures exclude the GPU upload that follows.

### Device facts (for the LOD work)

- Chrome 159.0.8154.59, Apple `metal-3`, not in compatibility mode.
- On: float32-filterable, float32-blendable, texture-formats-tier1 and tier2, timestamp-query, indirect-first-instance, subgroups, shader-f16, rg11b10ufloat-renderable.
- Readback of 16 bytes in flight: median 21.8 ms, worst 37.5 ms, one drawn frame later (50 samples).

| Limit | App's device | This adapter |
|---|---|---|
| maxTextureArrayLayers | 256 | 2,048 |
| maxStorageBufferBindingSize | 128 MiB | about 4 GiB |
| maxBufferSize | 256 MiB | about 4 GiB |
| maxComputeWorkgroupStorageSize | 16,384 | 32,768 |
| maxStorageBuffersPerShaderStage | 8 | 10 |
| maxStorageTexturesPerShaderStage | 4 | 8 |

## 7. The ten worst defects

| Rank | Defect | See | Cause |
|---|---|---|---|
| 1 | The planet burns out to white between 165 and 60 km, and a white band stays at the horizon below that. All worlds. | `lava-100km`, `earth-100km`, `desert-10km` | Flight 1681, page 7109 |
| 2 | From 10 km to 300 m the ground is a flat plane of one colour. | `earth-300m`, `desert-10km-down` | Geography 14, Terrain 90-95 |
| 3 | The Land button shows a different landscape from free flight at the same coordinates. | `ocean-landsite-300m`, `ocean-landsite-natural-300m` | Terrain 99-181 |
| 4 | Clouds ignore the orbital map, and the same deck appears wherever you arrive. | `earth-clouds-clear-30km`, `earth-clouds-overcast-30km` | Sky 451, 461, 166-173 |
| 5 | A lava lake becomes a yellow-green lawn. | `lava-ground`, `lava-10km` | Terrain 527, page 6100-6101 |
| 6 | A gas giant turns into Earth's sky over a blank white floor. | `gas-10km`, `gas-300m` | Sky 345-357, Flight 161 |
| 7 | Broken polygon edges and a pale lid across the sky on high ground. | `ice-ground`, `desert-ground` | Flight 63, 253 |
| 8 | Low orbit is out of focus: sawtooth coasts and square blocks. | `earth-orbit-down`, `desert-orbit-down` | page 5966 |
| 9 | Ruler-straight coasts that do not match the globe's coast. | `ocean-handover-25km` | Terrain 95, Geography 112 |
| 10 | Dark band and night stars in the daytime sky on thin-air worlds. | `desert-10km`, `lava-ground` | Sky 86-87, 99-103 |

Close behind: the disc of trees (`earth-300m`), stretched ground texture (`desert-ground-feet`), forest in the Sahara (`sol-ground`), the missing limb glow (`earth-orbit`), whiteout at the cloud top (`earth-3km`).

## 8. Limits of this audit

- One world and one main site per type, one sun angle (30 to 45 degrees), automatic weather. No dusk, night, storm, rings, binary suns or underwater.
- I checked every stage in the tables by eye, some from contact sheets at reduced size. Small shimmer, popping and morph artefacts need video, which I did not record.
- The lava site was chosen inside a lava lake, the worst case for that fault. Dark crust elsewhere will look different.
- Causes were read from the code. I also checked the far-plane cut by calculation, and the lava pixel, the coastline and the map mismatch by rebuilding the maps in Node (site heights matched the page to the centimetre).
- The proposed small fixes are not tested.
