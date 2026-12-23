# Studio II sound design for BLOBBA

20 original 48 kHz stereo MP3 cues, rendered at 192 kb/s from individually
designed tuned resonators, warm percussion, FM liquid glides and short stereo
reflections. Menu and feedback cues contain no card noise. Actual draws,
flips, collection/removal and card-circle dealing use carefully edited and
remastered real BLOBBA card recordings, retaining the existing source credit
(CC0 for the original card-draw source; see `../LICENSE-card-draw.txt`).

Generate reproducibly with `scripts/generate-studio-sounds.py`.

Restore points (audio-specific files only, not unrelated game features):
- Original sound design: `8e6687829d80f92e52c4c6dedd7d8572b3db9d75`.
- First Studio pack: `cf947089f80e96ac347cb7421b460e9e13b7eb86`.
  Preserve the iOS playback and media-session fixes from this commit when
  restoring only the older audio assets.
The original MP3 assets are unchanged in `src/assets/audio/`.

The deal cue lasts 0.508 seconds (before MP3 encoding padding) to match the
existing card-ring animation. Sound remains opt-in, preserving saved volume
and mute preferences. All themes use the new sounds.
