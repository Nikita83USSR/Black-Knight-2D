# Black Knight music tracks

Place optional MP3 files in this folder using these exact names:

- \`1.mp3\` through \`20.mp3\`

The player scans the numbered paths only after the player clicks **НАЧАТЬ ИГРУ**. It requests one file at a time, skips files that are missing or cannot play, and advances when a track ends. Once the scan is complete, it cycles through the tracks that played successfully.

GitHub Pages is static hosting and does not provide a directory-listing API, so the player checks the known numbered filenames rather than enumerating the folder. Keep audio files reasonably compressed for mobile connections.
