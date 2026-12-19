# Status

**Done:** the plan, the audit, six research notes, the critic, the working prototype and the check of the owner's ProcThreeTree planet demo, now seen running too (`notes/08-owner-planet-demo.md`, section 5). The prototype loads every tile, and its pictures and timings date from 18 December. It now uses the coarse tile mesh by default, which looked the same as the fine one in every capture; `?grid=32` brings the fine one back. On main since 18 December. On 19 December, evaluated Pinionfall's WebGPU devlogs (Reversed-Z + Infinite Far, Manifold Dual Contouring): enabled `reversedDepthBuffer: true` in main Asteria with projection/far-plane/fog fixes, and upgraded the tile prototype with split-derived morph bands, hysteresis + speculative pre-gen, last-sibling queue priority, a single-pass climate scratch buffer, de-duplicated vertex placement, and a `popCensus` helper.

**Open for the owner:**
1. Start phase A (plan, section 6).
2. Confirm that the demo's "clouds-lab" cloud noise is yours (note 08, section 1).

**Not measured yet:** the coarse mesh on cliffs and canyons, and shimmer while flying sideways; Low quality's looser distance rule; whole-planet views at about 1.4 pixels a texel. All timings come from a busy Mac.
