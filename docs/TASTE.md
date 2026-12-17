# MAGI taste

How an effect is judged before it ships. Written from the first full visual review (release 88, every effect and
mode captured idle, with an open hand and with a pinch, compared against current TouchDesigner and WebGL work).
Update it when the owner's eye and this one disagree; that disagreement is the point.

## The bar

The reference is not other camera apps; it is the TouchDesigner and creative-coding community at its best:
GPU particles driven by MediaPipe hands (Particle POPs, Flex), feedback-loop looks (elekktronaut), edge-aware ASCII
and dithering shaders (Codrops' Efecto), Pavel Dobryakov's WebGL fluid (bloom, sunrays, shading). Camera apps such as
Glitch Art Studio, Glitché and Hyperspektiv are the floor for glitch and datamosh, and Hyperspektiv's idea of the
viewfinder itself as an XY control is the standard for direct manipulation.

## What a 9 has

1. **One idea, legible in a second.** A still frame tells you what the effect is without a caption.
2. **Tone is designed, not inherited.** Highlights roll off (1 − e^(−x)), never clip to flat white; shadows keep
   texture; glow is a budget, not a default.
3. **The subject survives.** The effect says something about the person or scene in front of the camera; a graphic
   floating over an untouched photo is a sticker.
4. **Motion has mass.** Things ease, overshoot slightly and settle; nothing snaps, jitters or freezes mid-gesture.
5. **Gestures are discoverable.** You can find the main gesture in ten seconds without reading; the on-screen line
   tells the next step, not the whole manual.
6. **Type is part of the work.** Readouts use one HUD spec: tabular figures, 2–3 decimals, a consistent size and
   tracking; never raw floats, never microscopic.
7. **Color is a decision.** Two or three hues with a reason. Rainbow maps, stock MediaPipe lime and red, and colors
   that fight the subject (orange on an orange suit) read as defaults.
8. **Idle is designed.** With no hand in view the effect still looks intentional, and invites the gesture.
9. **Controls are few and meaningful.** Each slider changes something you can see; names are plain words.

## Recurring faults to fix across effects (from the first review)

- Raw numbers in readouts (Landmarks Controller printed 0.10363559995162541).
- Stock debug colors (lime bones, red joints) used as if they were a design.
- Highlights clipping to white in glow effects; no tone mapping in the canvas-drawn ones.
- Small, corner-pinned HUD text that cannot be read on a phone.
- Effects whose idle state is an empty black frame.
- Overlays that sit on the face without relating to it.

## How ratings are given

1–10 against the bar above, judged on stills and motion from the headless capture, with the caveat that real
camera, real hands and real GPU speed need a phone. 5 = works and is coherent; 7 = something you would post;
9 = something TouchDesigner artists would ask how it was made.

## First review in numbers (release 88)

106 effect-modes rated; mean 5.4. Two 8s (Fibre, Fibre Tidal), thirteen 7s, three 3s (Attention, Tendrils Neon and
Silk). The ratings and every pain and growth point are in the review sheet, beside a blank tab for the owner's own
ratings; the difference column is where this document gets corrected.

What separates the 7–8s from the 4s, seen across the whole set:

- **Scale.** Most 4s are not wrong, they are small: fluid in 2% of the frame, glyphs at 6 px, tendrils a few
  pixels long. Default sizes should be judged on a phone, where everything shrinks.
- **The idle frame.** The 3s and 4s are blank, empty or indistinguishable from Normal at rest (Interactive,
  Particles, Attention, Scanner, Datamosh on stills).
- **Debug dressing.** Lime bones, red joints, green CV boxes, raw floats and corner-pinned microtext appear in a
  dozen effects; removing them is the cheapest lift in the library.
- **Clipping.** Glow and particle effects blow out to flat white where density peaks; tone mapping is a shared fix.

## Owner calibration (first batch)

- **Halftone is a 10.** I rated Bitmap, ASCII, Binary and XO 4–7 for being "only" faithful; the owner rates all
  ten modes perfect. A strict, exact technique done cleanly is the bar, not something to be dressed up. Don't
  mark down restraint.
- **Random color reads as uncurated.** Psychedelic's full-spectrum stripes were the pain point, not the motion.
  Colors come from named, curated palettes the owner can step through, never hue noise.
- **Defaults should start calm.** Smoke was asked to open at Trail 0, Flow 25, Swirl 10, Rise 10: an effect earns
  its intensity from the gesture, not at rest.
- **A palette is chosen, not dialed.** Watercolor: a library you pinch through, one step a pinch, beats a
  continuous slider that blends neighbors.
- **Line work must have light.** Web's uniform 1 px wireframe was "ugly"; thin lines need shading (glints, shadow,
  beads) to read as material rather than a debug overlay.
- **3D has to be shaded and turnable.** Tutting's scaled flat tiles didn't read as a volume.
