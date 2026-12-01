# Spatial sound: distance from a camera in the sky

How games make a sound feel far or near, and what that means for a camera
over an isometric city. Researched 2026-12-01 (search summaries; the
Audiokinetic blog itself was blocked - STATE.md). Status: _sourced_,
_inferred_, _heard_.

## The cues (what changes with distance)

| cue                   | what it does                                                                                         | status                                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Gain                  | -6 dB per doubling of distance for a point source; game engines draw it as a curve                   | _sourced_ (Audiokinetic, distance modeling)                                                                    |
| Air absorption        | a low-pass whose cutoff falls with distance; far off, it takes over from spreading as the main loss  | _sourced_ (Unreal attenuation: "absorption" LPF interpolated between min/max distance; Audiokinetic)           |
| Direct vs reverb      | far = mostly the ring of the place; the direct-to-reverberant ratio is the strongest cue for how far | _sourced_ (Meta XR Wwise reference: reverb constant vs growing with distance; Unreal: reverb send by distance) |
| High-pass on the send | keeps the growing reverb from muddying the mix                                                       | _sourced_ (Audiokinetic)                                                                                       |
| Width / spread        | far off a source is a point; near, it is wide round you                                              | _inferred_ (Wwise spread curve)                                                                                |
| Predelay              | the ring arrives a moment after the direct sound                                                     | _inferred_                                                                                                     |
| Voice limits          | many emitters: the nearest few played, the rest as one bed (Wwise/FMOD virtual voices)               | _inferred_                                                                                                     |

## The listener in a top-down game

- The default - the listener at the camera - is wrong for a tilted
  top-down view: attenuation goes off as the camera moves. Audiokinetic's
  fix: project the listener to a computed point (an RTPC), not the camera.
  _sourced_ (Audiokinetic, "Customized Wwise listener position projection
  using RTPC", a tilted 2D view).
- Godot's advice: a listener of its own, apart from a camera pulled back.
  _sourced_ (Godot 3D audio guide).
- Fire loudness that did not follow zoom was a bug report in Unreal:
  zoom-dependent loudness depends on how the listener is tied to the camera.
  _sourced_ (UE-34850).
- SimCity 3000 chose the city's ambience by where the camera was centred.
  _field-reported_ (GOG forum).

## For isometrica (the model in `tools/distance.mjs`)

- The listener stands on the ground at the screen's centre; `d` comes from
  the zoom (the sky, d = 1, at the farthest zoom; d = 0 at the closest) plus
  a little more for a sound off the centre of the screen. Pan from where it
  is across the screen, held within ±0.8 (hard pans sit in the ears on
  headphones). _inferred_
- Live in Web Audio, per voice: gain → BiquadFilter lowpass (and highpass) →
  width (mid/side gains) → StereoPanner → the bus; a send → one shared
  ConvolverNode (its impulse made by `dsp.js`, a high-pass before it), the
  send growing with `d`. Parameters by `setTargetAtTime`, only when the view
  changes. No HRTF PannerNode: too costly on phones, and the camera is not a
  head. _inferred_
- Baked-in distance today: `dsp.heard`/`put` make far things duller and
  ringier inside skyline and country; the skyline also has a live low-pass
  by how busy the screen is (`soundman.js` skyline). The beds are "the city
  from above" on purpose; events must come dry (BACKLOG S1). _inferred_

## Sources

- https://dev.epicgames.com/documentation/en-us/unreal-engine/sound-attenuation-in-unreal-engine
- https://blog.audiokinetic.com/a-wwise-approach-to-spatial-audio-part-1 (unread: blocked)
- https://audiokinetic.com/en/blog/customized-wwise-listener-position-projection-using-rtpc (unread)
- https://developers.meta.com/horizon/documentation/unity/meta-xr-audio-sdk-wwise-parameter-reference/
- https://uhiyama-lab.com/en/notes/godot/3d-audio-spatial-sound/
- https://issues.unrealengine.com/issue/UE-34850
- https://www.gog.com/forum/simcity_series/sc3ku_3d_sound_not_playing/post3
- To find: GDC Vault talks on city builders' and strategy games' audio
  (Cities: Skylines, Anno, Frostpunk, Against the Storm), camera-height
  ambience layers.
