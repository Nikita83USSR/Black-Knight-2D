const assert = require('node:assert/strict');
const {
    findMoonWindow,
    CONFIG,
    getMotionState,
    getHaloAlpha,
    getViewportFitScale,
    calculateMapParallaxPosition
} = require('../sky-moon.js');

function run() {
    const grid = Array.from({ length: 12 }, () => Array(14).fill(0));
    const room = { x: 5, y: 4, w: 4, h: 4, cx: 6, cy: 5 };
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) grid[y][x] = 1;
    }

    const selected = findMoonWindow(grid, room);
    assert.ok(selected, 'an empty background cell should be selected');
    assert.equal(grid[selected.cellY][selected.cellX], 0,
        'Moon must be behind a non-walkable cell');
    assert.equal(selected.cellY, room.cy,
        'Moon should use a window at the starting room screen-height');
    assert.ok(selected.cellX < room.x || selected.cellX >= room.x + room.w,
        'Moon should use a side window so the enlarged disk does not drift above the viewport');

    assert.deepEqual(findMoonWindow(grid, room), selected,
        'Moon anchor must be deterministic');

    const fullGrid = Array.from({ length: 8 }, () => Array(8).fill(1));
    assert.equal(findMoonWindow(fullGrid, { x: 2, y: 2, w: 3, h: 3 }), null,
        'the module must handle a grid with no empty cells');

    assert.equal(CONFIG.widthSegments, 72);
    assert.equal(CONFIG.heightSegments, 48);
    assert.equal(CONFIG.radius, 151.2,
        'the Moon should be 20% smaller than its previous 189-unit radius');
    assert.equal(CONFIG.depthBelowFloor + CONFIG.radius, -22,
        'the reduced sphere must remain entirely below the floor plane');
    assert.equal(CONFIG.haloScale, 2.5);
    assert.equal(CONFIG.haloOpacity, 0.14,
        'the reduced halo should use half the previous opacity');
    assert.ok(CONFIG.reliefStrength >= 5.0 && CONFIG.reliefStrength <= 5.5);
    assert.equal(CONFIG.spinCycleMs, Math.round((6 * 60 * 1000) / 0.7),
        'the lunar axial spin speed should be 30% slower than the previous six-minute cycle');
    assert.equal(CONFIG.phaseCycleMs, 5 * 60 * 1000);

    const fullMoon = getMotionState(0);
    assert.ok(Math.abs(fullMoon.lightX) < 1e-9);
    assert.ok(Math.abs(fullMoon.lightY) < 1e-9);
    assert.ok(Math.abs(fullMoon.lightZ - 1) < 1e-9,
        'the cycle should begin at full Moon');

    const quarterSpin = getMotionState(CONFIG.spinCycleMs / 4);
    assert.ok(Math.abs(quarterSpin.spinAngle - Math.PI / 2) < 1e-9,
        'one quarter of the slower cycle should rotate the lunar surface by 90 degrees');
    const completedSpin = getMotionState(CONFIG.spinCycleMs);
    assert.ok(Math.abs(completedSpin.spinAngle) < 1e-9,
        'the surface should complete one full rotation every eight minutes and thirty-four seconds');

    const waningQuarter = getMotionState(CONFIG.phaseCycleMs / 4);
    assert.ok(waningQuarter.lightX < -0.999,
        'the first quarter-cycle should illuminate the left side');
    assert.ok(Math.abs(waningQuarter.lightZ) < 1e-9);

    const newMoon = getMotionState(CONFIG.phaseCycleMs / 2);
    assert.ok(Math.abs(newMoon.lightX) < 1e-9);
    assert.ok(Math.abs(newMoon.lightZ + 1) < 1e-9,
        'half a cycle should reach new Moon');

    const waxingQuarter = getMotionState(CONFIG.phaseCycleMs * 3 / 4);
    assert.ok(waxingQuarter.lightX > 0.999,
        'the final quarter-cycle should illuminate the right side');
    assert.ok(Math.abs(waxingQuarter.lightZ) < 1e-9);

    assert.ok(getHaloAlpha(0.80) > 0.55,
        'the reduced halo should peak just beyond the visible lunar limb');
    assert.ok(getHaloAlpha(0.95) > 0,
        'the broad outer glow should remain visible while fading out');
    assert.ok(getHaloAlpha(0.99) < 0.01,
        'the glow should approach transparency smoothly near the sprite edge');
    assert.equal(getHaloAlpha(1), 0,
        'the halo should reach full transparency at the sprite edge');
    assert.equal(getHaloAlpha(1.1), 0,
        'the halo must remain transparent outside its sprite');

    const desktopCamera = { left: -480, right: 480, top: 270, bottom: -270 };
    assert.ok(Math.abs(CONFIG.radius * getViewportFitScale(desktopCamera) -
        0.8 * 0.7 * 270 * 0.96) < 1e-9,
        'a desktop viewport should show exactly 20% less than the previous fitted diameter');
    const compactCamera = { left: -400, right: 400, top: 225, bottom: -225 };
    assert.ok(Math.abs(CONFIG.radius * getViewportFitScale(compactCamera) -
        0.8 * 0.7 * 270 * 0.8) < 1e-9,
        'compact viewports should also show exactly 20% less than the previous fitted diameter');

    const mapView = {
        startTargetX: 500,
        startTargetZ: 600,
        endTargetX: 3500,
        endTargetZ: 2600,
        startScreenX: -128,
        startScreenY: -64,
        halfViewWidth: 480,
        halfViewHeight: 270,
        moonRadiusWorld: 250,
        moonY: CONFIG.depthBelowFloor,
        cameraHeight: 800,
        cameraDepth: 600
    };
    const startPosition = calculateMapParallaxPosition({
        ...mapView, targetX: mapView.startTargetX, targetZ: mapView.startTargetZ
    });
    assert.equal(startPosition.progressX, 0);
    assert.equal(startPosition.progressY, 0);
    assert.equal(startPosition.x, 372,
        'the initial screen position must stay exactly where the Moon currently appears');
    assert.equal(startPosition.screenY, mapView.startScreenY);

    const rightPosition = calculateMapParallaxPosition({
        ...mapView, targetX: mapView.endTargetX, targetZ: mapView.startTargetZ
    });
    assert.equal(rightPosition.progressX, 1);
    assert.equal(rightPosition.progressY, 0);
    assert.equal(rightPosition.screenX, 222,
        'reaching the far right of the map should move the Moon to the right screen edge');

    const bottomPosition = calculateMapParallaxPosition({
        ...mapView, targetX: mapView.startTargetX, targetZ: mapView.endTargetZ
    });
    assert.equal(bottomPosition.progressX, 0);
    assert.equal(bottomPosition.progressY, 1);
    assert.equal(bottomPosition.screenY, 12,
        'reaching the bottom of the map should move the Moon to the bottom screen edge');

    const cornerPosition = calculateMapParallaxPosition({
        ...mapView, targetX: mapView.endTargetX, targetZ: mapView.endTargetZ
    });
    assert.equal(cornerPosition.progressX, 1);
    assert.equal(cornerPosition.progressY, 1,
        'the bottom-right map corner should place the Moon at the bottom-right viewport corner');

    const midMapPosition = calculateMapParallaxPosition({
        ...mapView,
        targetX: (mapView.startTargetX + mapView.endTargetX) / 2,
        targetZ: (mapView.startTargetZ + mapView.endTargetZ) / 2
    });
    assert.equal(midMapPosition.progressX, 0.5);
    assert.equal(midMapPosition.progressY, 0.5,
        'Moon parallax should move proportionally and smoothly through the map');
    assert.ok(CONFIG.axisTiltRadians > 0.11 && CONFIG.axisTiltRadians < 0.12,
        'the lunar axis should use the approximately 6.68-degree tilt');
}

run();
console.log('Sky moon tests passed.');
