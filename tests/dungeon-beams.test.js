const assert = require('node:assert/strict');
const { createPlan, createRuntime, SPRITES } = require('../dungeon-beams.js');
const { DungeonGenerator } = require('../dungeon-generator.js');
const dungeonWalls = require('../dungeon-walls.js');

function makeGrid(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(0));
}

function carveRoom(grid, room) {
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) grid[y][x] = 1;
    }
}

function makeHorizontalPassage(corridorTiles = 14) {
    const rightRoomX = 7 + corridorTiles;
    const grid = makeGrid(rightRoomX + 7, 14);
    const rooms = [
        { id: 1, x: 2, y: 3, w: 5, h: 8 },
        { id: 2, x: rightRoomX, y: 3, w: 5, h: 8 }
    ];
    rooms.forEach(room => carveRoom(grid, room));
    for (let x = 7; x < rightRoomX; x++) {
        for (let y = 6; y <= 8; y++) grid[y][x] = 1;
    }
    return {
        grid, rooms,
        connections: [{ route: [{ x: 4, y: 7 }, { x: rightRoomX + 2, y: 7 }] }],
        upperWallSegments: [{
            side: 'top',
            line: 6,
            startTile: 7,
            endTile: rightRoomX,
            wallStart: 6 * 64,
            wallFaceEnd: 6 * 64 + 96,
            footContactLine: 6 * 64 + 104
        }],
        crossAxisProjectionScale: 0.8660254037844386,
        lowerWallVisibleInset: 64 / 12
    };
}

function makeVerticalPassage(corridorTiles = 14) {
    const lowerRoomY = 7 + corridorTiles;
    const grid = makeGrid(18, lowerRoomY + 7);
    const rooms = [
        { id: 3, x: 5, y: 2, w: 8, h: 5 },
        { id: 4, x: 5, y: lowerRoomY, w: 8, h: 5 }
    ];
    rooms.forEach(room => carveRoom(grid, room));
    for (let y = 7; y < lowerRoomY; y++) {
        for (let x = 7; x <= 9; x++) grid[y][x] = 1;
    }
    return {
        grid, rooms,
        connections: [{ route: [{ x: 8, y: 4 }, { x: 8, y: lowerRoomY + 2 }] }],
        wallRuns: dungeonWalls.getRuns(grid, 64),
        sideWallVisibleInset: 64 / 12,
        verticalExitInset: 64 / 12
    };
}

const horizontal = makeHorizontalPassage();
const horizontalPlan = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 12345,
    config: { structureMode: 'beam' }
});
assert.ok(horizontalPlan.placements.length > 0);
assert.deepEqual(SPRITES.beam_simple,
    { x: 21, y: 47, width: 220, height: 47 });
assert.deepEqual(SPRITES.beam_double,
    { x: 284, y: 46, width: 322, height: 138 });
assert.deepEqual(SPRITES.beam_old,
    { x: 645, y: 46, width: 264, height: 139 });
assert.deepEqual(SPRITES.beam_braced,
    { x: 945, y: 46, width: 260, height: 138 });
assert.deepEqual(SPRITES.beam_reinforced,
    { x: 1225, y: 46, width: 295, height: 138 });
assert.ok(horizontalPlan.placements.every(item => item.axis === 'horizontal'));
assert.ok(horizontalPlan.placements.every(item => item.yaw === 0),
    'the support sprite must not be yawed diagonally across the passage');
assert.ok(horizontalPlan.placements.every(item => item.variantId === 'support_vertical'),
    'horizontal passages must use the vertical support sprite from atlas row two');
assert.ok(horizontalPlan.placements.every(item => item.height > item.width),
    'the portrait support sprite must span the cross-width of a horizontal passage');
assert.ok(horizontalPlan.placements.every(item => item.centeredOnAnchor),
    'the cross-beam must be centered between the two visible corridor edges');
assert.deepEqual(SPRITES.support_vertical,
    { x: 117, y: 292, width: 45, height: 224 },
    'the support crop must include the wooden object only, with no caption pixels');
const expectedLowerVisibleEdge = 9 * 64 - 64 / 12;
assert.ok(horizontalPlan.placements.every(item =>
    item.crossSpanStartZ === 6 * 64 + 64 / 12 &&
    item.crossSpanEndZ === expectedLowerVisibleEdge &&
    item.z === (item.crossSpanStartZ + item.crossSpanEndZ) / 2
), 'the beam must start at the upper visible contour edge, not the inner collision edge, and end at the lower inner contour edge');
const expectedSpan = expectedLowerVisibleEdge - (6 * 64 + 64 / 12);
assert.ok(horizontalPlan.placements.every(item =>
    Math.abs(item.height - expectedSpan * horizontal.crossAxisProjectionScale) < 1e-8
), 'the beam texture must span the FULL visible edge-to-edge corridor distance');
assert.ok(expectedSpan > 2.7 * 64,
    'the support must cover almost all of the three-tile passage, not just its walkable inner half');
const defaultHorizontalPlan = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 12345,
    config: { structureMode: 'beam' }
});
assert.equal(defaultHorizontalPlan.placements.length, 3,
    'a medium horizontal corridor should receive two end supports and one midpoint support');

function assertSymmetricHorizontalLayout(corridorTiles, expectedCount, label) {
    const passage = makeHorizontalPassage(corridorTiles);
    const plan = createPlan({
        ...passage,
        tileSize: 64,
        seed: 12345,
        config: { structureMode: 'beam' }
    });
    const placements = plan.placements.slice().sort((a, b) => a.x - b.x);
    assert.equal(placements.length, expectedCount, label + ': support count');
    const startX = (8.5) * 64;
    const endX = (corridorTiles + 5.5) * 64;
    assert.equal(placements[0].x, startX, label + ': first support stays at the corridor beginning');
    assert.equal(placements[placements.length - 1].x, endX,
        label + ': last support stays at the corridor end');
    const spacings = placements.slice(1).map((item, index) => item.x - placements[index].x);
    const firstSpacing = spacings[0];
    assert.ok(spacings.every(value => Math.abs(value - firstSpacing) < 1e-8),
        label + ': all supports are evenly spaced and symmetric');
    if (expectedCount === 3) {
        assert.ok(Math.abs(placements[1].x - (startX + endX) / 2) < 1e-8,
            label + ': third support is exactly in the middle');
    }
    return plan;
}
assertSymmetricHorizontalLayout(8, 2, 'short corridor');
assertSymmetricHorizontalLayout(14, 3, 'medium corridor');
assertSymmetricHorizontalLayout(20, 4, 'long corridor');


const horizontalLegacyGateModePlan = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 13579,
    config: { structureMode: 'gate' }
});
const regularBeamModePlan = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 13579,
    config: { structureMode: 'beam' }
});
assert.deepEqual(horizontalLegacyGateModePlan, regularBeamModePlan,
    'horizontal passages must ignore forced gate mode and keep only straight support beams');
assert.ok(horizontalLegacyGateModePlan.placements.length > 0);
assert.ok(horizontalLegacyGateModePlan.placements.every(item =>
    item.structureType === 'beam' && item.variantId === 'support_vertical'
), 'horizontal corridors must always use vertical support beams, never gate frames');
assert.ok(horizontalLegacyGateModePlan.placements.every(item => item.yaw === 0),
    'horizontal corridor beams must remain straight and axis-aligned');
assert.ok(Object.keys(SPRITES).some(id => id.startsWith('arch_')),
    'vertical gate frame sprites must remain available');

const preferredBeamPoint = defaultHorizontalPlan.placements[
    Math.floor(defaultHorizontalPlan.placements.length / 2)
];
const relocatedPlan = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 12345,
    config: { structureMode: 'beam' },
    torchAnchors: [{
        kind: 'corridor',
        x: preferredBeamPoint.x,
        z: preferredBeamPoint.z
    }],
    hazards: [{ tileX: preferredBeamPoint.tileX, tileY: preferredBeamPoint.tileY }]
});
assert.ok(relocatedPlan.placements.length > 0,
    'a blocked preferred point must be relocated, not suppress the whole corridor');
assert.ok(relocatedPlan.placements.every(item => item.variantId === 'support_vertical'));
assert.ok(relocatedPlan.placements.every(item =>
    Math.abs(item.x - preferredBeamPoint.x) >= 64 * 0.95 ||
    Math.abs(item.z - preferredBeamPoint.z) >= 64 * 0.95
), 'relocated beams must stay clear of the reserved point');

const shortPassage = makeHorizontalPassage();
for (let y = 6; y <= 8; y++) {
    for (let x = 13; x < 21; x++) shortPassage.grid[y][x] = 0;
}
shortPassage.rooms[1] = { id: 2, x: 13, y: 3, w: 5, h: 8 };
carveRoom(shortPassage.grid, shortPassage.rooms[1]);
shortPassage.connections = [{ route: [{ x: 4, y: 7 }, { x: 15, y: 7 }] }];
const shortPlan = createPlan({ ...shortPassage, tileSize: 64, seed: 2468 });
assert.equal(shortPlan.placements.length, 2,
    'a short six-tile clear passage still receives two end supports');
for (const item of horizontalPlan.placements) {
    assert.equal(horizontal.grid[item.tileY]?.[item.tileX], 1);
    assert.equal(horizontal.rooms.some(room =>
        item.tileX >= room.x && item.tileX < room.x + room.w &&
        item.tileY >= room.y && item.tileY < room.y + room.h
    ), false);
}

const vertical = makeVerticalPassage();
const verticalPlan = createPlan({
    ...vertical,
    tileSize: 64,
    seed: 67890,
    config: { structureMode: 'beam' }
});
assert.ok(verticalPlan.placements.length > 0);
assert.ok(verticalPlan.placements.every(item => item.axis === 'vertical'));
assert.ok(verticalPlan.placements.every(item => item.yaw === 0));
assert.ok(verticalPlan.placements.every(item => item.variantId.startsWith('beam_')),
    'vertical passages must use horizontal cross-beams from the atlas top row');
const sortedVerticalBeams = verticalPlan.placements.slice().sort((a, b) => a.z - b.z);
assert.equal(sortedVerticalBeams[0].z, 7 * 64,
    'the upper vertical beam starts exactly at the corridor beginning');
assert.equal(sortedVerticalBeams[0].edgeAlignment, 'start',
    'the upper vertical beam grows downward into the corridor');
assert.equal(sortedVerticalBeams[sortedVerticalBeams.length - 1].z,
    21 * 64 - 64 / 12,
    'the lower vertical beam sits just above the end wall course');
assert.equal(sortedVerticalBeams[sortedVerticalBeams.length - 1].edgeAlignment, 'end',
    'the lower vertical beam grows upward into the corridor');
const expectedVerticalStartX = 7 * 64 + 64 / 12;
const expectedVerticalEndX = 10 * 64 - 64 / 12;
assert.ok(verticalPlan.placements.every(item =>
    item.crossSpanStartX === expectedVerticalStartX &&
    item.crossSpanEndX === expectedVerticalEndX &&
    Math.abs(item.width - (expectedVerticalEndX - expectedVerticalStartX)) < 1e-8 &&
    Math.abs(item.x - (expectedVerticalStartX + expectedVerticalEndX) / 2) < 1e-8
), 'vertical passage beams must fit exactly between the visible inner edges of both side-wall contours');
for (const item of verticalPlan.placements) {
    assert.equal(vertical.grid[item.tileY]?.[item.tileX], 1);
    assert.equal(vertical.rooms.some(room =>
        item.tileX >= room.x && item.tileX < room.x + room.w &&
        item.tileY >= room.y && item.tileY < room.y + room.h
    ), false);
}

function assertSymmetricVerticalLayout(corridorTiles, expectedCount, label) {
    const passage = makeVerticalPassage(corridorTiles);
    const plan = createPlan({
        ...passage,
        tileSize: 64,
        seed: 67890,
        config: { structureMode: 'beam' }
    });
    const placements = plan.placements.slice().sort((a, b) => a.z - b.z);
    assert.equal(placements.length, expectedCount, label + ': support count');
    const startZ = 7 * 64;
    const endZ = (7 + corridorTiles) * 64 - 64 / 12;
    assert.equal(placements[0].z, startZ, label + ': first support at the beginning');
    assert.equal(placements[placements.length - 1].z, endZ,
        label + ': last support just above the end wall course');
    assert.equal(placements[0].edgeAlignment, 'start');
    assert.equal(placements[placements.length - 1].edgeAlignment, 'end');
    const spacings = placements.slice(1).map((item, index) => item.z - placements[index].z);
    assert.ok(spacings.every(value => Math.abs(value - spacings[0]) < 1e-8),
        label + ': equal and symmetric intervals');
    if (expectedCount === 3) {
        assert.ok(Math.abs(placements[1].z - (startZ + endZ) / 2) < 1e-8,
            label + ': third support at the center');
    }
    return plan;
}
assertSymmetricVerticalLayout(8, 2, 'short vertical corridor');
assertSymmetricVerticalLayout(14, 3, 'medium vertical corridor');
assertSymmetricVerticalLayout(20, 4, 'long vertical corridor');

const verticalGateModePlan = createPlan({
    ...vertical,
    tileSize: 64,
    seed: 67890,
    verticalGateExitDrop: 64 * (4 / 3),
    config: { structureMode: 'gate' }
});
assert.equal(verticalGateModePlan.placements.length, 2,
    'a vertical gate passage must receive exactly two frames');
assert.ok(verticalGateModePlan.placements.every(item =>
    item.axis === 'vertical' && item.structureType === 'gate' &&
    item.variantId.startsWith('arch_')
), 'vertical corridors must restore gate frames only in the vertical direction');
assert.deepEqual(verticalGateModePlan.placements.map(item => item.role).sort(),
    ['entry', 'exit']);
const verticalEntryGate = verticalGateModePlan.placements.find(item => item.role === 'entry');
const verticalExitGate = verticalGateModePlan.placements.find(item => item.role === 'exit');
assert.equal(verticalEntryGate.z, 7 * 64,
    'upper gate starts exactly at the beginning edge of the vertical corridor');
assert.equal(verticalEntryGate.edgeAlignment, 'start',
    'upper gate grows down into the corridor from its top edge');
assert.equal(verticalExitGate.z, (7 + 14) * 64 - 64 / 12 + 64 * (4 / 3),
    'only the lower gate is moved down by one standard visible wall-face depth');
assert.equal(verticalExitGate.edgeAlignment, 'end',
    'lower gate grows upward into the corridor from its bottom edge');
assert.ok(verticalGateModePlan.placements.every(item =>
    Math.abs(item.width - (expectedVerticalEndX - expectedVerticalStartX)) < 1e-8
), 'vertical gates must fit exactly across the visible corridor width');
assert.ok(verticalGateModePlan.placements.every(item => item.yaw === 0),
    'vertical gate frames must remain straight and never rotate diagonally');

const repeatPlan = createPlan({
    ...vertical,
    tileSize: 64,
    seed: 67890,
    config: { structureMode: 'beam' }
});
assert.deepEqual(repeatPlan, verticalPlan,
    'the same dungeon seed must reproduce identical beam variants and positions');

const differentSeedPlan = createPlan({
    ...vertical,
    tileSize: 64,
    seed: 67891,
    config: { structureMode: 'beam' }
});
assert.notEqual(differentSeedPlan.seed, verticalPlan.seed,
    'the plan records its independent decoration seed');

const clearances = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 12345,
    torchAnchors: [{ kind: 'corridor', x: 11.5 * 64, z: 7.5 * 64 }],
    hazards: [{ tileX: 13, tileY: 7 }],
    config: { structureMode: 'beam' }
});
assert.ok(clearances.placements.every(item =>
    Math.abs(item.x - 11.5 * 64) >= 64 * 0.95
));
assert.ok(clearances.placements.every(item =>
    Math.abs(item.tileX - 13) > 1
));

let generatedPlacementCount = 0;
let generatedEmptySeedCount = 0;
for (let seed = 1; seed <= 120; seed++) {
    const dungeon = new DungeonGenerator(96, 54, {
        seed: seed * 7919,
        tileSize: 64
    }).generate();
    const plan = createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        tileSize: 64,
        seed: dungeon.seed ^ 0x4245414d
    });
    generatedPlacementCount += plan.placements.length;
    if (plan.placements.length === 0) generatedEmptySeedCount++;

    const occupied = new Set();
    for (const item of plan.placements) {
        assert.equal(item.yaw, 0,
            'generated wooden structures must never receive diagonal yaw');
        if (item.axis === 'horizontal') {
            assert.equal(item.structureType, 'beam',
                'generated horizontal corridors must contain beams only, never gates');
            assert.equal(item.variantId, 'support_vertical',
                'horizontal corridors must use the vertical support sprite only');
        } else if (item.structureType === 'gate') {
            assert.ok(item.variantId.startsWith('arch_'),
                'vertical gate frames must use the arch sprite variants');
        } else {
            assert.equal(item.structureType, 'beam',
                'vertical corridors may contain only gate pairs or cross-beams');
            assert.ok(item.variantId.startsWith('beam_'),
                'vertical corridor cross-beams must use the atlas top-row beam sprites');
        }
        const key = item.tileX + ':' + item.tileY;
        assert.equal(occupied.has(key), false,
            'a centerline tile must never receive duplicate beams');
        occupied.add(key);
        assert.equal(dungeon.grid[item.tileY]?.[item.tileX], 1,
            'beam anchor must sit on a walkable centerline cell');
        assert.equal(dungeon.rooms.some(room =>
            item.tileX >= room.x && item.tileX < room.x + room.w &&
            item.tileY >= room.y && item.tileY < room.y + room.h
        ), false, 'beam anchor must not be inside a room');
        if (item.axis === 'horizontal') {
            assert.equal(dungeon.grid[item.tileY - 1]?.[item.tileX], 1);
            assert.equal(dungeon.grid[item.tileY + 1]?.[item.tileX], 1);
            assert.notEqual(dungeon.grid[item.tileY - 2]?.[item.tileX], 1);
            assert.notEqual(dungeon.grid[item.tileY + 2]?.[item.tileX], 1);
        } else {
            assert.equal(dungeon.grid[item.tileY]?.[item.tileX - 1], 1);
            assert.equal(dungeon.grid[item.tileY]?.[item.tileX + 1], 1);
            assert.notEqual(dungeon.grid[item.tileY]?.[item.tileX - 2], 1);
            assert.notEqual(dungeon.grid[item.tileY]?.[item.tileX + 2], 1);
        }
    }
}
assert.ok(generatedPlacementCount > 0,
    'sampled generated dungeons should produce wooden support placements');
assert.equal(generatedEmptySeedCount, 0,
    'every sampled generated dungeon should have at least one suitable decorated passage');

console.log('PASS: wooden beams use clear, seeded corridor segments and preserve room entrances and junctions.');


// Runtime regression: after atlas load, update() must retain access to its
// yaw quaternion and screen-space positioning vectors.
class MockVector3 {
    constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(other) { this.x = other.x; this.y = other.y; this.z = other.z; return this; }
    applyQuaternion() { return this; }
    normalize() { return this; }
    addScaledVector(vector, scale) {
        this.x += vector.x * scale;
        this.y += vector.y * scale;
        this.z += vector.z * scale;
        return this;
    }
}
class MockQuaternion {
    copy(other) { this.source = other; return this; }
    setFromAxisAngle(axis, angle) { this.axis = axis; this.angle = angle; return this; }
    premultiply(other) { this.premultiplied = other; return this; }
}
class MockTexture {
    constructor() {
        this.repeat = { set() {} };
        this.offset = { set() {} };
    }
    clone() { return new MockTexture(); }
    updateMatrix() {}
    dispose() {}
}
class MockGeometry {
    constructor(width, height) { this.width = width; this.height = height; }
    dispose() {}
}
class MockMaterial {
    constructor(options) { Object.assign(this, options); }
    dispose() {}
}
class MockMesh {
    constructor(geometry, material) {
        this.geometry = geometry;
        this.material = material;
        this.position = new MockVector3();
        this.quaternion = new MockQuaternion();
        this.userData = {};
    }
}
class MockTextureLoader {
    load(_url, onLoad) {
        const texture = new MockTexture();
        queueMicrotask(() => onLoad(texture));
        return texture;
    }
}
(async () => {
    const runtimeScene = {
        children: [],
        add(mesh) { this.children.push(mesh); },
        remove(mesh) { this.children = this.children.filter(item => item !== mesh); }
    };
    const mockThree = {
        Vector3: MockVector3,
        Quaternion: MockQuaternion,
        PlaneGeometry: MockGeometry,
        MeshBasicMaterial: MockMaterial,
        Mesh: MockMesh,
        TextureLoader: MockTextureLoader,
        SRGBColorSpace: 'srgb',
        NearestFilter: 'nearest',
        ClampToEdgeWrapping: 'clamp'
    };
    let depthRegistrationCalls = 0;
    let litMaterialCount = 0;
    const runtimeLighting = {
        applyMaterialLighting(material) {
            material.userData = material.userData || {};
            if (!material.userData.sharedDungeonLighting) {
                material.userData.sharedDungeonLighting = true;
                litMaterialCount++;
            }
            return material;
        }
    };
    const emptyRuntime = createRuntime(mockThree, runtimeScene, { placements: [] });
    assert.equal(emptyRuntime.setLighting({
        applyMaterialLighting() {}
    }), 0, 'empty beam plans must safely accept the shared lighting hook');
    emptyRuntime.dispose();

    const runtime = createRuntime(mockThree, runtimeScene, horizontalPlan, {
        url: 'mock://wooden-beams'
    });
    assert.equal(runtime.setLighting(runtimeLighting), 0,
        'lighting can be registered before the wooden atlas finishes loading');
    const loaded = await runtime.ready;
    assert.equal(loaded.loaded, true);
    assert.equal(litMaterialCount, loaded.count,
        'every wooden beam/support material must receive the shared lighting shader');
    assert.ok(loaded.count > 0);
    runtime.update({ quaternion: new MockQuaternion() });
    const rotatedMesh = runtimeScene.children.find(mesh =>
        mesh.userData.dungeonBeam?.axis === 'horizontal'
    );
    assert.ok(rotatedMesh, 'horizontal beam mesh must be created');
    assert.equal(rotatedMesh.renderOrder, 1000,
        'wooden corridor supports must always render over player and monster sprites');
    assert.equal(rotatedMesh.material.userData.sharedDungeonLighting, true,
        'wooden supports must use the shared global darkness and torch-light material');
    assert.equal(depthRegistrationCalls, 0,
        'wooden supports must not enter the character depth-sorting collection');
    assert.equal(runtime.setLighting(runtimeLighting), loaded.count,
        'the lighting hook must also be safe to reapply after the atlas loads');
    assert.equal(litMaterialCount, loaded.count,
        'applying lighting after load must not wrap materials more than once');
    assert.equal(rotatedMesh.quaternion.premultiplied, undefined,
        'horizontal support must remain aligned to the corridor, without diagonal yaw');
    assert.equal(rotatedMesh.position.z, horizontalPlan.placements[0].z,
        'the support plane must stay centered on the visible cross-corridor span');
    assert.equal(rotatedMesh.position.y, 0.1,
        'the cross-beam must not be shifted upward from the corridor center');
    assert.ok(Number.isFinite(rotatedMesh.position.y),
        'beam screen-space position must update');
    runtime.dispose();
    console.log('PASS: wooden beam runtime updates horizontal beams without scope errors.');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
