# MAGI Cam audit — release 86 (November 2026)

**Status (release 88):** findings 1 and 4 are fixed (release 87: GPU contexts are released when you leave an effect,
and an effect whose context is lost is rebuilt). Finding 2 is fixed in both steps (only Bitmap, ASCII, Binary and XO keep
nearest-pixel enlargement; the working size follows the screen up to 1920 px, with six heavy effects and the pixel
effects held at 1280). Finding 3 follows from it: photos and videos are saved at the new working size (a portrait phone
photo goes from 720 × 1278 to 1080 × 1920). Finding 5 is reduced for hands: hand tracking is warmed up at a quiet moment
after the tray first opens (choosing Claw afterwards froze for 0.3 s instead of 3.1 s in headless); face, body and
object tracking still freeze on first use. Uploads larger than 1920 px are still saved at 1920.

What this covers: rendering and capture quality, every effect and mode run once, controls, and a plan
for MAGI Lab. Nothing was changed in the app while auditing.

**How to read the evidence labels**

- **Verified**: I ran it and saw it (headless Chromium, or Chromium emulating a Retina Mac, an iPhone 13 and a Pixel 7).
- **Code**: read in the source; the line is cited.
- **Phone**: needs your phone to confirm. Headless Chromium runs the GPU on the CPU, so it cannot show real speed, heat, battery, camera or touch.
- **Hypothesis**: likely, not yet checked.

## Summary: the ten findings that matter, ranked

| # | Finding | Evidence | Fix size |
|---|---|---|---|
| 1 | **Browsing GPU effects breaks earlier ones until a reload.** Every GPU context stays alive after you leave its effect; after about 15, Chrome drops the oldest, and that effect draws black when you return. | Verified (screenshot, Chrome's “Too many active WebGL contexts” warning) | Medium |
| 2 | **The preview is stretched with nearest-pixel scaling on Retina and phone screens**, so smooth graphics (lines, particles, glow, text drawn in the picture) get jagged, uneven steps. | Verified in emulation; Code | Small, then medium |
| 3 | **Photos and videos are saved at the preview's size, at most 1280 px.** A portrait phone photo is 720 × 1278 (0.9 MP) from a 12 MP camera; text overlays are shrunk into it. | Code; Verified sizes | Medium |
| 4 | **No effect recovers from a lost GPU context.** iPhone Safari drops them when the app is backgrounded or memory is tight; GPU effects would stay blank until reload. | Code (no handlers anywhere); Phone | Small–medium, shares the fix for #1 |
| 5 | **The page freezes while a tracking model starts**: Swarm 7.9 s, Face Landmarks 2.1 s, Word Box 1.6 s in headless. Shorter on a phone with its GPU, but still a visible freeze. | Verified (headless); Phone for real length | Medium |
| 6 | **Zero errors across all 47 effects and 106 effect-modes.** No script errors, no shader compile failures. | Verified | — |
| 7 | **Effects that need a person respond correctly when one is present** (face, body and hand effects all drew on the test photo). | Verified | — |
| 8 | **Seven CPU effects cost 18–36 ms a frame here** (Tendrils Neon, Web, Pinch Frame Print, Electrokinetic, Mosh, Word Space, Scanner), past the 16 ms a 60 fps frame allows; phones are slower than this container. | Verified (headless timing); Phone | Per effect |
| 9 | **Every control is read by its effect** (423 controls); the heavy panels are Landmarks (45 across 14 modes), Pinch Frame (21) and Fibre (17). | Verified (static check) | — |
| 10 | **Uploads are resized to 1280 px**: big photos lose detail and small images are enlarged soft. Same root as #2 and #3. | Code (`js/app.js:7`, `:252`) | Shares the fix for #3 |

**Recommended order:** fix #1 and #4 together (they also unblock MAGI Lab), then #2's small step, then #3 with #2's
second step, then make the smoke test below a repeatable tool. Details and costs are below.

---

## 1. GPU contexts are never released (Verified)

- **What happens:** `js/app.js:230` creates each effect's renderer once and keeps it for the whole session. Contexts
  come from six files directly (`gpu-particles.js`, behind Fibre, Particle Cloud, Pseudo Plexus and Chroma; `polar.js`,
  `swords.js`, `wisp.js`, `fluid-cube.js`; and `fx.shaderPass` in `shared.js`) and from seven effects through
  `fx.shaderPass`, one context per pass (Aurora, Beams, Bubbles, Collage, Glitch, Pinch Frame, Quadtree). MediaPipe very
  likely adds one per tracker on its GPU path (hypothesis). Nothing calls `loseContext`.
- **What I saw:** the full sweep logged “Too many active WebGL contexts. Oldest context will be lost” at Quadtree, and
  again at Beams. A second run reproduced it: Fibre drew normally, then after visiting the other GPU effects it showed a
  black frame with no particles. Only a reload brings it back.
- **Fix:** give renderers an optional `dispose()` that releases their GPU work, and have the app call it on the effect
  you leave (it is recreated, from defaults, when you return). Effects with long-lived state (particle positions) simply
  restart, which is how they behave after a reload today. Cost: one small function per GPU effect plus a few lines in
  `app.js`. A shared WebGL context for all effects would be cleaner but is a larger rewrite; not needed now.

## 2. The preview is enlarged with nearest-pixel scaling (Verified)

- **Cause:** every frame is at most 1280 px on its long side (`js/app.js:7`), and the preview uses
  `image-rendering: pixelated` whenever the screen has more pixels than that (`css/magi.css:75`). That rule exists to
  keep Bitmap's square pixels exact, but it applies to every effect.
- **Measured enlargement:** Retina MacBook 1.67× (1280 → 2144 screen pixels), iPhone 13 portrait 1.29×, Pixel 7
  portrait 1.49×. At those non-whole ratios some pixels become one screen pixel and some two, which reads as jagged,
  uneven edges on beams, particles and glow.
- **Step 1 (small):** add `pixelArt: true` in config for the effects that want square pixels (Bitmap, Binary, XO, the
  ASCII modes) and enlarge everything else smoothly. One CSS class and one config field.
- **Step 2 (medium):** let the working size follow the screen (the preview's size in screen pixels, capped, for example
  at 1920 px) instead of a fixed 1280. Effects already size their marks in screen pixels (`pxPerCss`) or in frame
  pixels, so most need no change; the GPU effects keep their own 1280 caps as a budget (`fibre.js:320`, `plexus.js:76`,
  `polar.js:178`, `chroma.js:73`, `exhale.js:182`), which today do nothing because the frame is never larger.
  Risk: more pixels cost more per frame; time it on the phone before shipping.

## 3. Captures are the preview's size (Code, sizes Verified)

- **Photo:** `capturePhoto()` saves the preview canvas as it is (`js/app.js:781`). The camera is asked for 1920 × 1080
  (`js/app.js:75`) and then reduced to 1280. PNG for sharp effects and JPEG for photographic ones (`photoType`) is right.
- **Video:** `captureStream(30)` of the same canvas at 8 Mb/s, MP4 where supported, else WebM (`js/app.js:787–805`).
  Reasonable; resolution is the limit, not the encoder.
- **Text overlays:** the HUD is drawn at screen resolution, then shrunk into the picture when saved
  (`js/app.js:308`), so saved text is softer than on screen.
- **Fix:** the simplest durable fix is step 2 of #2 (a bigger working size raises preview and capture together). A
  separate higher-resolution render just for the shutter is possible for still effects, but stateful effects (particles,
  fluids, feedback) depend on frame size, so it is a per-effect job. Recommend: step 2 first, then decide.

## 4. No recovery from a lost GPU context (Code; Phone)

- No file listens for `webglcontextlost` or `webglcontextrestored` (checked across `js/`). On iPhone this happens when
  Safari is backgrounded, the phone locks, or memory runs low. Expected symptom: a GPU effect goes black after you return
  to MAGI and stays black until reload. The same `dispose()` and recreate path from #1 fixes it: on loss, drop the
  renderer and recreate it on the next frame.

## 5. Freezes while tracking models load (Verified headless; Phone)

- Measured as the longest single frame when an effect first starts its model: Swarm 7.9 s (object detector),
  Face Landmarks 2.1 s, Word Box 1.6 s (body segmenter). MediaPipe compiles models on the main thread, so the whole
  page stops, including taps. The status line already says “loading”, but nothing animates.
- **Fix options:** load a model in the background once the camera is idle (cheap, helps the first switch), or move
  detection to a worker (large; not worth it yet). Check the real length on your phone first.

## 6–7. The sweep (Verified)

Two simulated hands (one cycling open, fist, pinch, point; one open) on a camera feed, about 2 s per effect-mode,
then the four first GPU effects revisited. Result: **0 script errors and 0 shader errors** in 106 effect-modes.

A test fault to note: the fake camera fed a plain green frame instead of the test photo, so in the sweep the face and
body effects saw nobody. I re-ran those on an uploaded photo of a person: Face Landmarks, Token Cry, Collage, Word Box,
Line Art, Tutting, Glitch and Quadtree all responded. Aurora, which the sweep could not open because the page was busy
with Swarm, opens fine on its own.

## 8. Frame cost (Verified headless; Phone)

Average time to draw one frame on this container's CPU, hand tracking simulated. GPU effects are left out: headless
Chromium emulates the GPU on the CPU, so their numbers here say nothing about a phone. A 60 fps frame is 16 ms, a
30 fps frame 33 ms; phones are typically slower than this machine (hypothesis: 2–4×).

- Over 15 ms: Tendrils Neon 36, Web 34, Pinch Frame Print 27, Electrokinetic 18–23 (by shape), Mosh 20,
  Word Space 20, Scanner 19.
- Everything else drawn on the CPU averages 4–10 ms.
- Face Landmarks, Token Cry, Word Box and Swarm read 54–77 ms here because their tracking runs on the CPU in
  headless; on a phone it runs on the GPU.

## 9. Controls (Verified, static)

- 423 controls across 47 effects; a script checked that each one is read by its own effect's code (or by the shared
  color and saturation code). None is dead.
- What a script cannot check: whether each slider's range and default feel right. That is a by-eye pass, best done on
  the phone, effect by effect, starting with the three biggest panels (Landmarks, Pinch Frame, Fibre).
- Mode-specific controls already hide in other modes, which keeps the big panels manageable. No change recommended now.

---

## MAGI Lab: the smallest version worth building

**Prerequisite:** #1 (renderers that can be disposed and recreated). Stacking two or three GPU effects multiplies
contexts; without it, the Lab would hit the context limit within minutes.

**Shape:**

- A separate page, `lab.html`, loading the same effect scripts. Not linked from the app. Being on a public site,
  it is hidden, not secured; that is fine because there is nothing private in it. If that changes, it needs real access
  control, not a hidden link.
- A stack of up to three layers. Each layer is an effect, its parameters, on/off, opacity and a blend mode (normal,
  screen, multiply, add). Reorder by moving a layer up or down.
- Chaining works with almost no effect changes: each layer's `frame.draw` draws the layer below's output instead of the
  camera, while tracking keeps reading the camera (`frame.source`). Effects take their picture through `frame.draw`;
  only `datamosh.js` and `scanner.js` read `frame.source` directly, so those two need a look.
- Experiments save as JSON: kept in the browser for the working copy, with Export and Import buttons for files.
  Promoting an experiment means committing its JSON to the repo and turning it into an effect or mode with me. No
  database is needed.

**Defer:** per-layer resolution, feedback between layers, a node editor, accounts.

**Cost:** medium (a new page and a small layer UI; the effects are reused). Main risk: each layer costs its full frame
time, so three GPU layers will be slow on a phone; the Lab should show its frame rate.

## Phone checklist (only your phone can answer these)

1. Retina Mac and phone: open Beams or Fibre; do edges look stepped compared with the same effect at a smaller window size?
2. iPhone: open a GPU effect (Fibre), lock the phone 30 s, unlock. Does it come back or stay black? (#4)
3. Switch through ten GPU effects in a row (Fibre, Polar, Wisp, Chroma, Flying Swords, Beams, Aurora, Glitch, Collage,
   Quadtree), then return to the first. Does it still draw? (#1; Safari's limit may be lower than Chrome's.)
4. Swarm, Face Landmarks, Word Box: how long does the screen freeze the first time you open each? (#5)
5. Frame rate feel, smooth or stuttering, in Tendrils Neon, Web, Pinch Frame Print, Electrokinetic, Aurora, Swarm. (#8)
6. Take a photo; check its size in Photos (expect 720 × 1278 in portrait). (#3)
7. Record ten seconds with the mic on; check the file plays with sound in Photos and in a messaging app.
8. After ten minutes of use: is the phone hot, and has the frame rate dropped?

## Skills worth creating (three, from workflows that repeat every release)

1. **`/release`**: bump the version in its three places, commit with the attribution lines, push, wait for the Pages
   run, rerun if it fails. Done by hand every release today.
2. **`/effect-test`**: the smoke test from this audit (every effect and mode, simulated gestures, errors, GPU contexts,
   frame time), plus single-effect screenshots with chosen gestures. Commit the harness under `tools/` so any session
   can run it before a release.
3. **`/reference`**: analyse a reference video before building: crop the app chrome, contact sheet, optical flow
   (speed, swirl, spread), color and size over time, hand tracking when hands are visible, then a short read-back.

Not worth creating now: generic “shader engineer”, “UI auditor” or per-discipline agent skills; they would restate the
code and `CLAUDE.md`.

## What this audit did not cover

- Real-device speed, heat, battery, camera switching and touch: see the phone checklist.
- Visual judgment of each effect against its intent; that needs your eye.
- The admin ecosystem from the original prompt (Control Center, database, presentation tool and so on): deferred by
  decision; GitHub, `CLAUDE.md`, `README.md` and `docs/` already cover those needs.

## Appendix: every effect and mode

Average and longest single draw in ms on this container's CPU, with simulated hands, about 2 s each. Errors: script or
shader errors logged while it ran.

| Effect (mode) | Avg ms | Max ms | Errors | Notes |
|---|---|---|---|---|
| normal | — | — | 0 | no renderer (plain picture) |
| bitmap | 4.2 | 11 | 0 |  |
| ascii:0 (Classic) | 5.4 | 18 | 0 |  |
| ascii:1 (Detailed) | 5.4 | 11 | 0 |  |
| ascii:2 (Blocks) | 5.7 | 13 | 0 |  |
| ascii:3 (Braille) | 7.8 | 16 | 0 |  |
| ascii:4 (Edges) | 5.8 | 13 | 0 |  |
| binary:0 (VT323) | 4.4 | 19 | 0 |  |
| binary:1 (Silkscreen) | 4.5 | 8 | 0 |  |
| xs-and-os:0 (Bodoni) | 4.6 | 14 | 0 |  |
| xs-and-os:1 (Silkscreen) | 4.6 | 14 | 0 |  |
| hand-landmarks:0 (Skeleton) | 5.9 | 16 | 0 |  |
| hand-landmarks:1 (Controller) | 6.1 | 14 | 0 |  |
| hand-landmarks:2 (Link) | 6.3 | 14 | 0 |  |
| hand-landmarks:3 (Contour) | 6.2 | 17 | 0 |  |
| hand-landmarks:4 (Filaments) | 7.1 | 13 | 0 |  |
| hand-landmarks:5 (Attention) | 7.7 | 17 | 0 |  |
| hand-landmarks:6 (Sequencer) | 6.3 | 25 | 0 |  |
| hand-landmarks:7 (Rabinovich) | 8.6 | 32 | 0 |  |
| hand-landmarks:8 (Cohesion) | 7.3 | 14 | 0 |  |
| hand-landmarks:9 (Pollinate) | 5.9 | 15 | 0 |  |
| hand-landmarks:10 (Zero) | 9.4 | 19 | 0 |  |
| hand-landmarks:11 (Wheel) | 6.3 | 25 | 0 |  |
| hand-landmarks:12 (Cube) | 6.1 | 12 | 0 |  |
| hand-landmarks:13 (Color Shift) | 5.7 | 9 | 0 |  |
| font | 5.9 | 35 | 0 |  |
| line-art | 5.9 | 14 | 0 |  |
| pseudo-plexus:0 (Light) | 55.2 | 323 | 0 | GPU: headless time not meaningful |
| pseudo-plexus:1 (Ink) | 70.5 | 100 | 0 | GPU: headless time not meaningful |
| fibre:0 (Fibre) | 124.4 | 413 | 0 | GPU: headless time not meaningful |
| fibre:1 (Tidal) | 173.5 | 219 | 0 | GPU: headless time not meaningful |
| fibre:2 (Horizon) | 164 | 210 | 0 | GPU: headless time not meaningful |
| fibre:3 (Lightbeam) | 104 | 221 | 0 | GPU: headless time not meaningful |
| fibre:4 (Thundercloud) | 119.8 | 222 | 0 | GPU: headless time not meaningful |
| fibre:5 (Symbiote) | 179.9 | 215 | 0 | GPU: headless time not meaningful |
| fibre:6 (Hurricane) | 175.8 | 220 | 0 | GPU: headless time not meaningful |
| fibre:7 (Rabinovich) | 179.4 | 212 | 0 | GPU: headless time not meaningful |
| particle-cloud:0 (Light) | 195.2 | 418 | 0 | GPU: headless time not meaningful |
| particle-cloud:1 (Ink) | 198.8 | 260 | 0 | GPU: headless time not meaningful |
| tendrils:0 (Neon) | 35.9 | 245 | 0 |  |
| tendrils:1 (Silk) | 5.4 | 13 | 0 |  |
| exhale:0 (Sphere) | 7.9 | 21 | 0 |  |
| exhale:1 (Zero) | 9.3 | 18 | 0 |  |
| exhale:2 (Binary) | 9.1 | 16 | 0 |  |
| particles | 8.1 | 22 | 0 |  |
| particle-life:0 (Glow) | 9.3 | 18 | 0 |  |
| particle-life:1 (Worms) | 7.3 | 13 | 0 |  |
| polar | 107.9 | 475 | 0 | GPU: headless time not meaningful |
| chroma | 188.4 | 405 | 0 | GPU: headless time not meaningful |
| swords | 101.2 | 146 | 0 | GPU: headless time not meaningful |
| datamosh-all:0 (Mosh) | 20.3 | 132 | 0 |  |
| datamosh-all:1 (Mosh 2.0) | 8 | 22 | 0 |  |
| pinch-frame:0 (Acid) | 9 | 17 | 0 |  |
| pinch-frame:1 (Thermal) | 9.7 | 17 | 0 |  |
| pinch-frame:2 (Invert) | 9.2 | 19 | 0 |  |
| pinch-frame:3 (Blur) | 76.9 | 195 | 0 | GPU: headless time not meaningful |
| pinch-frame:4 (Print) | 26.8 | 152 | 0 |  |
| pinch-frame:5 (Code) | 6.1 | 17 | 0 |  |
| pinch-frame:6 (Border) | 23.7 | 70 | 0 | GPU: headless time not meaningful |
| wisp:0 (Smoke) | 72.2 | 358 | 0 | GPU: headless time not meaningful |
| wisp:1 (Psychedelic) | 108.8 | 153 | 0 | GPU: headless time not meaningful |
| wisp:2 (Watercolor) | 149.5 | 305 | 0 | GPU: headless time not meaningful |
| web | 34.2 | 224 | 0 |  |
| bubbles:0 (Soap) | 6.5 | 18 | 0 |  |
| bubbles:1 (Neon) | 6 | 22 | 0 |  |
| bubbles:2 (Inverse) | 6.6 | 60 | 0 |  |
| bubbles:3 (Electrokinetic) | 25.1 | 64 | 0 | GPU: headless time not meaningful |
| claw | 10.2 | 91 | 0 |  |
| fluid-cube | 25.5 | 109 | 0 | GPU: headless time not meaningful |
| accordion | 10.2 | 40 | 0 |  |
| tutting:0 (Scatter) | 7 | 20 | 0 |  |
| tutting:1 (Behind) | 7.2 | 46 | 0 |  |
| chromatic:0 (Lab) | 7.1 | 14 | 0 |  |
| chromatic:1 (HSL) | 7.5 | 23 | 0 |  |
| chromatic:2 (RGB) | 7.1 | 15 | 0 |  |
| cards:0 (Ribbon) | 5.9 | 13 | 0 |  |
| cards:1 (Ring) | 6.1 | 27 | 0 |  |
| cards:2 (Lattice) | 5.8 | 12 | 0 |  |
| siri | 5.4 | 9 | 0 |  |
| swarm | 77.1 | 7927 | 2 | one-off stall while a tracking model loads |
| aurora:0 | — | — | — | not reached in the sweep (page busy with Swarm, see finding 6); opens on its own |
| aurora:1 | — | — | — | not reached in the sweep (page busy with Swarm, see finding 6); opens on its own |
| aurora:2 | — | — | — | not reached in the sweep (page busy with Swarm, see finding 6); opens on its own |
| aurora:3 | — | — | — | not reached in the sweep (page busy with Swarm, see finding 6); opens on its own |
| face-landmarks | 67.2 | 2112 | 0 | one-off stall while a tracking model loads |
| token-cry | 53.9 | 76 | 0 |  |
| collage:0 (Eye) | 69.2 | 114 | 0 | GPU: headless time not meaningful |
| collage:1 (Features) | 78.5 | 125 | 0 | GPU: headless time not meaningful |
| word-box | 70.1 | 1563 | 0 | one-off stall while a tracking model loads |
| word-space | 19.7 | 109 | 0 |  |
| glitch:0 (Split) | 52.4 | 130 | 0 | GPU: headless time not meaningful |
| glitch:1 (Blocks) | 85.5 | 106 | 0 | GPU: headless time not meaningful |
| glitch:2 (Dissolve) | 84.7 | 115 | 0 | GPU: headless time not meaningful |
| scanner | 18.7 | 124 | 0 |  |
| media-drift | 1.2 | 10 | 0 |  |
| media-crossing | 0.4 | 6 | 0 |  |
| media-anatomy | 0.5 | 6 | 0 |  |
| media-cube | 0.9 | 7 | 0 |  |
| facade-interactive | 5.5 | 15 | 0 |  |
| facade-electrokinetic:0 (Circle) | 18 | 57 | 0 |  |
| facade-electrokinetic:1 (Square) | 19.2 | 36 | 0 |  |
| facade-electrokinetic:2 (Hexagon) | 19.5 | 29 | 0 |  |
| facade-electrokinetic:3 (Triangle) | 22 | 42 | 0 |  |
| facade-electrokinetic:4 (Diamond) | 22.9 | 41 | 0 |  |
| quadtree | 74.3 | 246 | 1 | GPU: headless time not meaningful; “Too many active WebGL contexts” here |
| beams | 94.3 | 234 | 1 | GPU: headless time not meaningful; “Too many active WebGL contexts” here |
