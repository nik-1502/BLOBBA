# Restored Studio II palette

All 20 recordings are byte-identical to the sound release at
`169b045d7f4022abd0fe139d3ec2f1ccba4af5da`, which Niklas preferred over the
subsequent sound experiments. The approved card-circle deal remains unchanged.
The later semantic cue routing is retained, but it reuses these familiar
recordings by meaning instead of introducing additional synthesized clips.

The 16 rejected Studio III samples and all previous designs remain recoverable
from Git; they are not included in the live application.
- Original release: `8e6687829d80f92e52c4c6dedd7d8572b3db9d75`
- Studio I: `cf947089f80e96ac347cb7421b460e9e13b7eb86`
- Rejected Studio III: `e4a1a52ac39a4775e475b6b5e1ea27c6e8fd8cf2`

The iPhone now intentionally respects the Ring/Silent switch. AudioSession
uses Ambient Web Audio only, with no HTML media player on iOS, to avoid
advertising the game as a music player. Volume and mute preferences are
unchanged. Audio pauses when the app is backgrounded.
