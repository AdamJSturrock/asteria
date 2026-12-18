# Object shadows: before and after

Plan item 5. Taken with [shadow-range.mjs](../../tools/shadow-range.mjs) on 18 December 2026, on the audit's Earth-like world at its clear site (31.34° N, 95.34° W), with the sun 40° up. Chrome 159, 1920 x 1200, shown here at 1440 x 900. Both builds ran side by side in one browser; numbers are in [shadow-range.json](shadow-range.json).

- **before**: the joined build. One 4096 shadow map, 500 m square around the point below the camera. Distant tree crowns cast no shadow, and shadows stop updating once the camera is 430 m above the sea.
- **after**: two shadow ranges that follow the view. The near one reaches 200 m at about 12 cm a texel, as before. The far one holds full shadow to 525 m and fades out by 700 m. Every tree casts a shadow, and shadows update up to 700 m above the ground.
- **plan**: the after build with the far range cut to 450 m, which gives full shadow to about 340 m: the plan's "350 m".

The chase camera sits 210 m behind the ship and 60 to 110 m above it. From 150 m up the nearest ground in view is about 325 m away; from 300 m up, about 500 m.

| Seat | What changes |
|---|---|
| [40 m](40m-before.jpg) → [after](40m-after.jpg) | Every tree now stands on its shadow. [Close up](40m-close.jpg): the nearest tree had none; the ship's shadow edge is as sharp as before |
| [40 m, looking down](40m-down-before.jpg) → [after](40m-down-after.jpg) | The forest is shaded and the ship's whole shadow is on the ground. No line where the two ranges meet |
| [150 m](150m-before.jpg) → [after](150m-after.jpg) | Forest shadows and the ship's full shadow, where before showed a stale scrap of it |
| [300 m](300m-before.jpg) → [after](300m-after.jpg), [plan](300m-plan.jpg) | The ship's shadow and the forest's shadows appear. The plan's 350 m shows neither |
| [Audit's 300 m seat](audit-300m-before.jpg) → [after](audit-300m-after.jpg) | Shadows under the trees at the bottom of the frame |
| [On foot](ground-before.jpg) → [after](ground-after.jpg) | Near shadows still work; the tree beside the pilot casts a crisp one. The two builds landed about 20 m apart, so the views differ |
| [Flying at 140 m, six frames](fly-150m-before.jpg) → [after](fly-150m-after.jpg) | Forest shadows keep their shape from frame to frame |

Hovering at 150 m for six frames, the changes are swaying trees, the engine glow and, in the after build, scattered single pixels along the ship's shadow edge as the sun creeps on. They show only when the difference is amplified six times.

## Frame time

GPU time per frame, median of 60 samples, in three rounds that alternated which build went first. The Mac was busy (load 10 to 13), so rounds of the same build differ by up to 4 ms.

| | Before, by round | After, by round | Mean difference |
|---|---|---|---|
| Hovering at 40 m (both builds update shadows) | 12.3, 16.7, 13.2 ms | 14.0, 16.7, 12.7 ms | +0.4 ms |
| Hovering at 150 m (before had stopped updating shadows here) | 12.8, 12.5, 11.5 ms | 12.2, 15.2, 13.4 ms | +1.4 ms |
| Flying on from 165 m | 20.5, 18.7, 15.4 ms | 19.6, 17.0, 23.2 ms | +1.8 ms |

Script time per frame rose by about 2 ms (medians 4.1 to 8.3 ms at 40 m, 3.8 to 6.0 ms at 150 m), from drawing the shadow casters a second time. The GPU still sets the pace. The two maps take 128 MB, against 64 MB for the single one.
