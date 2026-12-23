# Credits

The scenes in this repo are our own work under [CC0 1.0](LICENSE). Two of them
carry a sound made by someone else inside their `scene.tpscene`. Both sounds are
CC0 1.0, so no credit is required; this list is how the licence can be checked.

| scene | file inside the zip | title | author | licence | source |
|---|---|---|---|---|---|
| `contests/follow-the-beat` | `assets/8542ef29….mp3` (1,678,464 bytes) | Happy Experimental Ethno Jazz Vocal Instruments Dance Cinematic Music 120Bpm Mastered (freesound's mp3 preview of the upload) | szegvari | CC0 1.0 | <https://freesound.org/people/szegvari/sounds/622426/> |
| `games/stars-room` | `assets/9252d50b….ogg` (8,400 bytes) | Impact Glass (from the `audio-essentials` pack) | Kenney | CC0 1.0 | <https://kenney.nl/assets/impact-sounds> |

SHA-256 of the embedded files (each file in the zip is named by its hash):

- `8542ef29eb53aad159230fa8dd6cab54e6b3bedc829f9a9ecaa5758cbd80a0fb`
- `9252d50bfb85edb17d6073c4a7806e10cdb9de56d3dbfc93a4b9727146d2df6d`

A scene that adds a third-party file adds its row here.

`games/first-tide` carries no third-party file. Its waves, music and effects are
synthesised by `scripts/first-tide/audio.mjs`; its pictures are painted by
`scripts/first-tide/bake.cjs` and `icons.mjs`; its shapes are made by `geo.cjs` and
`props.cjs`. The spoken facts are speech made offline with the Kokoro-82M model
(Apache 2.0, voice `af_heart`, <https://huggingface.co/hexgrad/Kokoro-82M>) by
`voice.mjs`. The facts, the pages they come from and the sentences that support them
are in `facts.json`. Palms, ferns and boulders (`nature-kit`) and three kinds of reef
fish and two corals (`aquarium-kit`) are drawn by reference from the app's own packs
(CC0 1.0, <https://github.com/theprototype-app/packs>); the file holds no copy of them.
