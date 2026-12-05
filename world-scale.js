(function attachBlackKnightWorldScale(root) {
    // All world measurements are derived from the standard character export.
    // 64 source pixels enlarged by 2x and viewed through a 2x camera occupy
    // exactly 64 world units and 128 CSS pixels on screen.
    const CHARACTER_ARTWORK_SIZE = 64;
    // PixelLab atlas cells include padding and oversized weapon animation frames.
    // The billboard uses the full 112x96 cell, not just the 64x64 body bounds.
    const CHARACTER_ATLAS_CELL_WIDTH = 112;
    const CHARACTER_ATLAS_CELL_HEIGHT = 96;
    const WALL_CLEARANCE_OVER_SPRITE_CELL = 1.2;
    const PIXEL_ART_SCALE = 2;
    const CAMERA_ZOOM = 2;
    const CHARACTER_WORLD_SIZE =
        CHARACTER_ARTWORK_SIZE * PIXEL_ART_SCALE / CAMERA_ZOOM;

    const TILE_SIZE = CHARACTER_WORLD_SIZE;
    const WALL_DEPTH = CHARACTER_WORLD_SIZE / 6;
    const UPPER_WALL_OVERLAP = CHARACTER_WORLD_SIZE * 0.28;

    // Preserve the existing camera angle and movement speed in character units.
    const CAMERA_HEIGHT = CHARACTER_WORLD_SIZE * 14.0625;
    const CAMERA_DEPTH = CHARACTER_WORLD_SIZE * 8.125;
    const PLAYER_MOVE_SPEED = CHARACTER_WORLD_SIZE * 4.6875;

    const PORTAL_BASE_TOP_RADIUS = CHARACTER_WORLD_SIZE * 0.375;
    const PORTAL_BASE_BOTTOM_RADIUS = CHARACTER_WORLD_SIZE * 0.4375;
    const PORTAL_BASE_HEIGHT = CHARACTER_WORLD_SIZE * 0.046875;
    const PORTAL_BASE_Y = PORTAL_BASE_HEIGHT * (2 / 3);
    const PORTAL_RING_RADIUS = CHARACTER_WORLD_SIZE * 0.296875;
    const PORTAL_RING_TUBE = CHARACTER_WORLD_SIZE * 0.05;
    const PORTAL_RING_Y = CHARACTER_WORLD_SIZE * (5 / 64);
    const PORTAL_ACTIVATION_RADIUS = CHARACTER_WORLD_SIZE * 0.625;

    const scale = Object.freeze({
        CHARACTER_ARTWORK_SIZE, CHARACTER_ATLAS_CELL_WIDTH, CHARACTER_ATLAS_CELL_HEIGHT,
        WALL_CLEARANCE_OVER_SPRITE_CELL, PIXEL_ART_SCALE, CAMERA_ZOOM, CHARACTER_WORLD_SIZE,
        TILE_SIZE, WALL_DEPTH, UPPER_WALL_OVERLAP, CAMERA_HEIGHT, CAMERA_DEPTH,
        PLAYER_MOVE_SPEED, PORTAL_BASE_TOP_RADIUS, PORTAL_BASE_BOTTOM_RADIUS,
        PORTAL_BASE_HEIGHT, PORTAL_BASE_Y, PORTAL_RING_RADIUS, PORTAL_RING_TUBE,
        PORTAL_RING_Y, PORTAL_ACTIVATION_RADIUS
    });

    root.BlackKnightWorldScale = scale;
    if (typeof module !== 'undefined' && module.exports) module.exports = scale;
})(typeof globalThis !== 'undefined' ? globalThis : this);
