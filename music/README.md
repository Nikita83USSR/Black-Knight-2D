# Black Knight soundtrack

Place optional MP3 files in this folder using these exact names:

- `0.mp3` — title screen theme. It loops for as long as the player stays in the menu.
- `1.mp3` through `20.mp3` — in-game soundtrack. Tracks play in a shuffled order, without repeats until the available playlist has completed; the next round is shuffled again.

The browser blocks audible autoplay until the player interacts with the page. The menu theme starts on the first click, tap or key press. Clicking **НАЧАТЬ ИГРУ** stops track 0 and starts the shuffled in-game playlist.

The player creates audio lazily, requests one MP3 at a time and skips files that are missing or unsupported. GitHub Pages is static hosting and does not provide a directory-listing API, so the player checks the known numbered filenames rather than enumerating the folder. Keep audio files reasonably compressed for mobile connections.
