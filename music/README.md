# Black Knight soundtrack

Place optional MP3 files in this folder using these exact names:

- `0.mp3` — title screen theme. It loops for as long as the player stays in the menu.
- `1.mp3` through `20.mp3` — in-game soundtrack. Tracks play in a shuffled order, without repeats until the available playlist has completed; the next round is shuffled again.

## Loading and playback

- The browser starts downloading `0.mp3` as soon as the page HTML is parsed. The intro screen displays “НАЖМИТЕ ЛЮБУЮ КЛАВИШУ” while the track buffers.
- The first real key press, click or tap dismisses the intro, reveals the main menu and starts the preloaded theme in the same user gesture.
- While the menu is open, the player shuffles the game playlist and buffers its first track in the background. Pressing Start reuses that prepared media source; the remaining tracks stay lazy-loaded.
- Preloading does not play sound. Browsers still require that real gesture before audible playback can begin.
- Preload uses the browser's media pipeline, so playback can start from a sufficient buffer without waiting for the entire MP3 to download.
- Only the first shuffled gameplay track is warmed up in the menu; the remaining tracks are requested when playback advances. Missing/unsupported files are skipped.
- Keep audio files reasonably compressed for mobile and slow connections. Track 0 is currently about 5.4 MB, so re-encoding it to a sensible MP3 bitrate would reduce first-play delay further without changing the loading logic.

GitHub Pages is static hosting and does not provide a directory-listing API, so the player checks the known numbered filenames rather than enumerating the folder.
