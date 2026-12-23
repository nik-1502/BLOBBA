# Studio II — new, cohesive action cues

The 17 unchanged original Studio II samples are the reference, not substitutes
for newly designed actions. Unique new UI cues are rendered with the same
resonators, palette, spatial effects and mastering chain as the preferred
release. The approved reference card draw (Karte 1) uses Kenney’s CC0 card-slide-8.ogg
recording, with minimal trimming, rumble removal, gain matching and edge fades.
The previous A draw source is retained for restoration (see scripts/audio-source). The full card-turn cue retains the original slide and adds a quiet air/paper
sweep timed to the 900 ms rotation. Reduced-motion and private-back views
use the unchanged approved slide. Weiter uses one low ascending Kenney
interface gesture synchronized to the 180 ms card departure. The two Busfahrer answer
effects combine physical card texture with their own result motif.

Use `python scripts/generate-studio-sounds.py` to recreate the original 20,
then `python scripts/generate-studio-extensions.py` to render the 20 new or reworked cues.
The approved card-circle deal remains byte-for-byte unchanged.

The iPhone respects the Ring/Silent switch, with Ambient Web Audio only and
no HTML media player on iOS. The existing volume and mute controls remain.
Sound restore points:
- Original: `8e6687829d80f92e52c4c6dedd7d8572b3db9d75`.
- Studio II: `169b045d7f4022abd0fe139d3ec2f1ccba4af5da`.
- Rejected Studio III: `e4a1a52ac39a4775e475b6b5e1ea27c6e8fd8cf2`.
- Restored Studio II with ambient audio: `e1ab1c9092687908a06328a02c82398385c31e0d`.
