# Studio sound design for BLOBBA

20 original, locally synthesized 48 kHz stereo MP3 cues. Subtle padded
percussion, tuned mallets and layered card-stock textures; no third-party
recordings. Generated reproducibly by `scripts/generate-studio-sounds.py`.

The previous sound design is retained in Git at commit
`8e6687829d80f92e52c4c6dedd7d8572b3db9d75` (including the old synthesized UI
sounds in `src/audio/audioManager.ts` and the old Blobben deal playback).
Its original MP3 assets are unchanged in `src/assets/audio/`.
Restore the audio-specific changes only if switching back, rather than
reverting unrelated game, layout or online features.

The deal cue lasts 0.508 seconds (before MP3 encoding padding) to match
the existing card-ring deal. Audio stays opt-in; volume and mute retain
the existing saved preferences. The new pack applies to all themes.
