# Ground, light, overlays, streaming

How it works: `packages/isometrica-view/docs/view.md`, the `rendering` skill, the heads
of `view3d/sky.js`, `ground.js`, `castmap.js`, `marks.js`.

## Ground

- [ ] Smooth: shared corners, averaged normals, kinds mixed in the shader.
      No tile squares at shores, snow lines or between climates.
- [ ] Painted: a flat colour a kind reads as plastic beside 2D.
- [ ] No seam at a chunk's edge, no slit beside a stand-in chunk (skirts),
      no skirt drawn on a cliff's wall.
- [ ] sRGB in and out by the same curve (darks were crushed by pow 2.2).
- Known: a mountain seen from above at noon does not read as one, the
  light falls on it evenly (go3d/TODO.md, Light).

## Grid

The owner's rule from 2026-12-25 (not built yet, go3d/TODO.md): no grid
over the world. A grid of the city border's thickness shows only round the
place being edited, fading out over 4-5 tiles.

## Light and shadow

- [ ] One model: `ambient + sun x n.l x (1 - shadow) x (1 - 0.8 x cloud)`.
      Clouds and shadows take from the sun only; nothing under a cloud is
      ever **brighter** than with no cloud. Test pixel by pixel.
- [ ] Every caster alike: things, cliffs, mountains.
- [ ] Shadows fade before their box ends; no straight edge at a low sun.
- [ ] Cliffs: look at sunlit and shaded walls at 7, 10, 18:30 and 20 h for
      spikes, steps, thin lit lines. Compare with rays to the sun. Every
      cure of one brought another: replay all earlier findings each round.
- [ ] Shadow acne on flat roofs at the opening zoom and further out.
- [ ] The day runs smoothly: no jump a tick, no swim as the view pans.
- [ ] The sun stands on the viewer's side at the opening view.
- [ ] Night can still be read zoomed out.

## Overlays and tools

- [ ] Lines are flat on the relief **as drawn**: over water, on slopes, on
      a raised lot, under trees and buildings, lit like the ground.
- [ ] Widths as shares of a tile, never under 1.5 px: measured on a
      laptop, a big screen and a phone both ways. The city border's
      thickness is the one the owner likes.
- [ ] A see-through or depth-only pass hides nothing else: count cars,
      animals, trees and the sea with a ghost up and without.
- [ ] What is hidden takes no pointer (a hidden selection still did).
- [ ] What is gone is let go of (a building blown up while looked at).
- [ ] Gestures go with the fingers; the tilt is held during a twist.

## Streaming, memory, time

- [ ] No hole at a fast pan: a stand-in at once, the real ground after.
- [ ] Work on the page's thread a frame held by `test:pan3d`.
- [ ] What is gone holds no geometry (a mesh hidden keeps its arrays:
      27 MB). What only casts has places alone, no normals or colours.
- [ ] Every step that adds geometry runs `test:pan3d`, alone.

## Checks that lie

- [ ] A check waits for a **state** (levels held, work done), not a time:
      CI is several times slower. Try it with `--slow=4`.
- [ ] A wait made longer or a point left out is printed, or the check
      proves less than it says.
- [ ] A check tried only where it is easy (the open field, the clearest
      farm) says nothing of the cliff and the crowded lot.
- [ ] Two browser suites at once starve each other.
