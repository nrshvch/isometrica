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

## For isometrica (the model: `src/client/audio/distance.js`)

- The listener stands on the ground at the screen's centre; `d` comes from
  the zoom alone (d = log(2 / zoom) / log 4: the sky, 0.5, d = 1; all the
  way in, 2, d = 0); off the centre of the screen a sound is quieter, not
  farther. Pan from where it is across the screen, within ±0.8 (hard pans
  sit in the ears on headphones). _inferred_, built
- Live in Web Audio, per voice (V7, round 05's B): Butterworth low-pass
  16 kHz → 1.2 kHz on a log scale → gain to -12 dB (d^0.8, Unreal's
  "natural sound") → StereoPanner → the events bus. Nothing shared, no send:
  no reverb (V3). Parameters by `setTargetAtTime` (0.08 s), only when they
  move. No HRTF PannerNode: too costly on phones, and the camera is not a
  head. `tools/distance.mjs` renders the same curve offline from it. _heard_
- A sound's balance decides what the low-pass takes: the crackle (71% over
  2.5 kHz) loses 11 dB at d 0.5 and 28 from the sky, where round 04's
  crackle-and-flames lost 13. _measured_
- Baked-in distance today: `dsp.heard`/`put` make far things duller and
  ringier inside skyline and country; the skyline also has a live low-pass
  by how busy the screen is (`soundman.js` skyline). The beds are "the city
  from above" on purpose, and keep their gain-only `near` by zoom; events
  come dry and go through the model. _inferred_
- The town's hum is the sky's: loudest from the sky, -9 dB zoomed all the
  way in, where the cars near the camera are heard instead - each its own
  engine and horn, through the model and faded out zooming out (gone from
  d 0.85). The owner's (2026-12-02), rounds 10 and 11. _heard_
- The bend (Doppler) is the model's, after the sound is made - the owner's
  (2026-12-03): "bent all together, a general mechanism, a postprocess".
  A delay as long as the sound takes to come (r / 343 m/s) whose length
  follows the thing: f' = f (1 - dr/dt / c), everything in it at once - a
  variable delay line, as Web Audio's PannerNode once did it (its doppler
  was dropped from the spec). A car at 14 m/s (50 km/h): 1.41 semitones
  coming to going, whatever the ear's height; how fast it drops is the
  ear's - from 30 m up (the camera) over 4.3 s, hardly felt; from 8 m (the
  street) most of it in 1.6 s. Games scale it up (Wwise, FMOD: a doppler
  factor). Only the thing's own going bends: the camera dragged at
  180 m/s would bend every car half again. Round 12 (V13: twice real). _measured_

## Round 03 research (2026-12-01, the pages read this time)

- **Which cues, how strong** (Kolarik, Moore, Zahorik et al. 2016 review):
  level and the direct-to-reverberant ratio are the primary cues; level
  alone usually the more accurate, DRR as good in reverberant places;
  spectrum (the air taking the highs) secondary, and only far off. Heard
  distance is a compressive power function of the real one (Zahorik): far
  sounds are heard nearer than they are, near ones farther. So the level
  need not fall 6 dB a doubling to sound right. _sourced_
- **Unreal's attenuation** (read in full): a volume curve (linear, log,
  inverse, log reverse, "natural sound" between log and inverse, custom);
  air absorption as a low-pass interpolated between a min and a max
  distance, linearly or on a log frequency scale, with a high-pass beside
  it - "to make your sound feel smaller and less dominant at a distance";
  a reverb send by distance (linear or a curve); 3D stereo spread; a
  "non-spatialized radius" inside which a large sound fills the field
  instead of being a point; listener focus (louder where you look).
  _sourced_
- **Resonance Audio** (read): the space as three parts - direct sound
  falling with distance, early reflections (the first few, which tell the
  size and shape of the place), late reverb (indistinguishable density);
  occlusion takes highs more than lows. _sourced_
- **The air** (ISO 9613-1, its formulas in `rounds/03-space/space.js` air,
  checked against the standard's table): at 20 C, 50%: 0.44, 1.31, 2.73,
  4.66, 9.89, 29.7, 105 dB/km at 125 Hz .. 8 kHz. At 40 m it takes 4 dB at
  8 kHz; at 400 m 12 dB at 4 kHz, 42 at 8 kHz. Games muffle far more than
  air does, for readability. _sourced_ (formulas), measured
- **Outdoors, in a town**: a street's first answer is separate reflections
  off the facades, a smoother decay only later; reverberation grows with
  the buildings' height over the street's width (Kang; a 99-street study
  in Ghent). Not a hall: few, distinct, dull echoes and a thin tail.
  _sourced_ (abstracts)
- **Top-down games**: Game of Thrones: Winter is Coming - a 2D wind bed for
  the zoomed-out view, never quite muted zoomed in, blended with 3D point
  sources that are attenuated as the camera rises; city builders lower
  birds, cars and the town's detail as the camera rises and raise a
  diffuse layer (Game Audio Learning). _sourced_ (summaries)
- **Heard** (V3): round 03's three spaces - a diffuse reverb, echoes off
  the town with a thin tail, a dark wash - were all heard as a cave or a
  hall, with no distance in them. Outdoors in an open city, distance is
  the level and the air's loss of the highs. _heard_
- **Web Audio**: a low- or high-pass's Q is in dB (-3.01 Butterworth); a
  plain 0.5 there is slightly resonant. Two biquads (a low-pass, Q -6 dB,
  and a high shelf at 6 kHz) follow ISO 9613-1's air within 2-5 dB from
  4 to 400 m, fitted per distance (round 05). _measured_
- **Web Audio**: the DynamicsCompressorNode always adds make-up gain - a
  compressor on a far bus makes it louder, not quieter (measured, round
  03). One ConvolverNode on a shared send, not one a voice. _inferred_,
  measured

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
- https://link.springer.com/article/10.3758/s13414-015-1015-1 (Kolarik et al. 2016)
- https://resonance-audio.github.io/resonance-audio/discover/concepts.html
- https://www.audiokinetic.com/en/community/blog/game-of-thrones-interactive-environment-sound-design/ (summary)
- https://www.gameaudiolearning.com/knowledgebase/how-to-make-ambiences-for-games (summary)
- https://www.ioa.org.uk/system/files/proceedings/j_kang_sound_fields_in_urban_streets_with_diffusely_reflecting_boundaries.pdf (summary)
- https://www.iso.org/standard/17426.html (ISO 9613-1; the formulas)
- blog.audiokinetic.com answers 403 to automated reads (CloudFront), even allowed.
