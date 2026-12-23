# BLOBBA sound direction — Studio III

36 original and remastered 48 kHz stereo cues. The approved circle-dealing
recording is **byte-identical** to the earlier Studio II release. Actual
card handling uses existing real BLOBBA recordings (including the CC0 source
credited in `../LICENSE-card-draw.txt`). All other sounds are designed from
tuned wooden/ceramic/glass resonators, warm percussion, FM liquid glides and
small stereo reflections. The iPhone sound-session and mute fixes are intact.

## Cue direction

| Situation | Audible meaning |
| --- | --- |
| Ordinary tap/select, counters | Short, low-impact contact; subtle variations in playback rate and gain prevent robotic repetition. |
| Enter a screen or menu | A small rising gesture; leaving/closing is its quieter counterpart. |
| Settings | Distinct precisely spaced ceramic clicks, like operating a dial. |
| Mitspieler | Friendly paired liquid notes; used for the roster in both spectator and editing panels. |
| Add/remove a person | Related rising and falling motifs; same across all lobbies and in-game settings. |
| Toggle on/off, select skin | Positive vs negative direction, with a warmer bright avatar accent. |
| Save/confirm | One clear acknowledgement only when accepted, not a generic sound for every tap. |
| Draw a card | One real card pickup followed by a soft turn and landing around the halfway reveal of the existing 900 ms animation. |
| Deal the full circle | The identical approved 508 ms audio. |
| Reveal/collect/discard | Real card contacts, used exclusively for physical card actions. |
| Player handoff | Brief, warm two-part motif; gently varied, never a fanfare. |
| Card details including spy | Shared neutral cue, not a unique secret-role indicator. |
| Busfahrer answer | One composite event, card contact then unmistakable positive or negative feedback. |
| Game start/end | The larger, expressive musical motif is reserved for major transitions. |

Design decision: consistency means the same *meaning* shares a sound family,
not that every interaction has one identical clip. High-frequency actions
are shorter and quieter than major outcomes, and no cue is essential to
understand the game; visuals, controls and written feedback remain unchanged.

References:
- Apple WWDC, [Explore immersive sound design](https://developer.apple.com/videos/play/wwdc2023/10271/)
  (subtle interaction feedback and variation for frequent sounds).
- Apple HIG, [Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback/)
  (consistent meaning and proportional feedback).
- Xbox Accessibility Guidelines, [103: Additional channels for visual and audio cues](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103)
  (distinguishable event cues alongside visuals).

Generate with `python scripts/generate-studio-sounds.py` (or pass the names
of specific cues to regenerate only those files and produce listening reels).
Restore points, audio-specific files only:
- Original: `8e6687829d80f92e52c4c6dedd7d8572b3db9d75`.
- Studio I (+ iPhone playback fix): `cf947089f80e96ac347cb7421b460e9e13b7eb86`.
- Studio II (approved deal sound): `169b045d7f4022abd0fe139d3ec2f1ccba4af5da`.
