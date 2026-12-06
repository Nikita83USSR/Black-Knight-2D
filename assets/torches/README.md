# Black Knight torch atlases

Runtime-ready PNG sprite sheets extracted from the original Pixor GIFs.

- Room walls: `room-sconce.png` — 3 direction rows × 6 frames, 36×80 px per frame.
- Corridors: `corridor-wall-torch.png` — 3 direction rows × 6 frames, 36×64 px per frame.
- Direction rows: south/front, east/right-side, west/left-side.
- Animation: 6 frames, 80 ms per frame, looping.
- Pixel data is palette-indexed with an explicit transparent palette entry. No resampling or pixel smoothing.
- Each direction uses a shared animation bounding box; frames are bottom-aligned so the wall mount does not jitter.

Both source assets are CC0:
- [Pixor Castle Torch Sconce](https://pixor.art/library/castle/torch-sconce/)
- [Pixor Dungeon Wall Torch](https://pixor.art/library/dungeon/wall-torch/)

The original GIFs remain in `tests/` unchanged.
