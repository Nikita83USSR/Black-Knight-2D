const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const {
    createFloorPixels,
    createFloorHeightPixels,
    createFloorNormalPixels,
    createWallPixels,
    createWallHeightPixels,
    createWallNormalPixels,
    createWallDividerPixels,
    createDividerHeightPixels,
    createDividerNormalPixels,
    createWallCornerPixels,
    createCornerHeightPixels,
    createCornerNormalPixels,
    createFloorMaterialMaps,
    createWallMaterialMaps,
    createDividerMaterialMaps,
    createCornerMaterialMaps,
    sampleWorldWetness,
    createDungeonTextures,
    wallPattern,
    dividerPattern,
    cornerPattern
} = require('../dungeon-textures.js');

function assertPixelBuffer(pixels) {
    assert.ok(Number.isInteger(pixels.width) && pixels.width > 0);
    assert.ok(Number.isInteger(pixels.height) && pixels.height > 0);
    assert.equal(pixels.data.length, pixels.width * pixels.height * 4);
    for (let i = 3; i < pixels.data.length; i += 4) {
        assert.equal(pixels.data[i], 255, 'stone texture must be opaque');
    }
}

const floor = createFloorPixels(12345);
const floorHeight = createFloorHeightPixels(12345);
const floorNormal = createFloorNormalPixels(12345);
const wall = createWallPixels(12345);
const wallHeight = createWallHeightPixels(12345);
const wallNormal = createWallNormalPixels(12345);
const divider = createWallDividerPixels(12345);
const dividerHeight = createDividerHeightPixels(12345);
const dividerNormal = createDividerNormalPixels(12345);
const corner = createWallCornerPixels(12345);
const cornerHeight = createCornerHeightPixels(12345);
const cornerNormal = createCornerNormalPixels(12345);
const floorMaterialMaps = createFloorMaterialMaps(12345);
const wallMaterialMaps = createWallMaterialMaps(12345);
const dividerMaterialMaps = createDividerMaterialMaps(12345);
const cornerMaterialMaps = createCornerMaterialMaps(12345);
assertPixelBuffer(floor);
assertPixelBuffer(floorHeight);
assertPixelBuffer(floorNormal);
assert.deepEqual(floorHeight.data, createFloorHeightPixels(12345).data,
    'floor height must be deterministic for a seed');
assert.notDeepEqual(floorHeight.data, createFloorHeightPixels(54321).data,
    'small floor wear marks should follow the dungeon seed');
assert.notDeepEqual(floorNormal.data, createFloorNormalPixels(54321).data,
    'normal variation should follow the same floor seed');
assert.equal(floorHeight.width, floor.width);
assert.equal(floorHeight.height, floor.height);
assert.equal(floorNormal.width, floor.width);
assert.equal(floorNormal.height, floor.height);
function heightAt(x, y) {
    return floorHeight.data[(y * floorHeight.width + x) * 4];
}
assert.ok(heightAt(10, 10) > heightAt(0, 0) + 100,
    'the raised stone face must sit above recessed mortar');
assert.ok(floorNormal.data.some((value, index) => index % 4 === 0 && value !== 128),
    'normal map must contain non-flat bevel directions');
assertPixelBuffer(wall);
assertPixelBuffer(wallHeight);
assertPixelBuffer(wallNormal);
assertPixelBuffer(divider);
assertPixelBuffer(dividerHeight);
assertPixelBuffer(dividerNormal);
assertPixelBuffer(corner);
assertPixelBuffer(cornerHeight);
assertPixelBuffer(cornerNormal);
for (const [name, maps, base] of [
    ['floor', floorMaterialMaps, floor],
    ['wall', wallMaterialMaps, wall],
    ['divider', dividerMaterialMaps, divider],
    ['corner', cornerMaterialMaps, corner]
]) {
    assertPixelBuffer(maps.roughness);
    for (const propertyMap of [maps.roughness]) {
        assert.equal(propertyMap.width, base.width, name + ' material map width must match albedo');
        assert.equal(propertyMap.height, base.height, name + ' material map height must match albedo');
    }
    assert.deepEqual(maps.roughness.data,
        (name === 'floor' ? createFloorMaterialMaps(12345)
            : name === 'wall' ? createWallMaterialMaps(12345)
                : name === 'divider' ? createDividerMaterialMaps(12345)
                    : createCornerMaterialMaps(12345)).roughness.data,
        name + ' roughness map must be deterministic for a seed');
}
assert.equal(sampleWorldWetness(77, 7, 12345),
    sampleWorldWetness(77, 7, 12345),
    'world moisture must be deterministic for a dungeon seed');
assert.notEqual(sampleWorldWetness(77, 7, 12345),
    sampleWorldWetness(77, 7, 54321),
    'world moisture must vary with the dungeon seed');
assert.notEqual(sampleWorldWetness(77, 7, 12345),
    sampleWorldWetness(77 + WORLD_SCALE.CHARACTER_WORLD_SIZE, 7, 12345),
    'world moisture must not repeat at the floor texture tile interval');

function sampleMoistureDistribution(seed) {
    const halves = [0, 0];
    const halfSamples = [0, 0];
    let wetSamples = 0;
    let totalSamples = 0;
    let tileOffsetDifference = 0;
    for (let z = 0; z < 1536; z += 32) {
        for (let x = 0; x < 1536; x += 32) {
            const worldX = x + 13;
            const worldZ = z + 7;
            const moisture = sampleWorldWetness(worldX, worldZ, seed);
            const half = z >= 768 ? 1 : 0;
            halfSamples[half]++;
            if (moisture > 0.35) {
                halves[half]++;
                wetSamples++;
            }
            totalSamples++;
            tileOffsetDifference += Math.abs(
                moisture - sampleWorldWetness(
                    worldX + WORLD_SCALE.CHARACTER_WORLD_SIZE, worldZ, seed
                )
            );
        }
    }
    return {
        topCoverage: halves[0] / halfSamples[0],
        bottomCoverage: halves[1] / halfSamples[1],
        overallCoverage: wetSamples / totalSamples,
        tileOffsetDifference: tileOffsetDifference / totalSamples
    };
}
for (const seed of [12345, 54321, 77, 98765]) {
    const distribution = sampleMoistureDistribution(seed);
    assert.ok(distribution.topCoverage > 0.10 && distribution.topCoverage < 0.30,
        'world moisture must appear across the upper half, seed ' + seed);
    assert.ok(distribution.bottomCoverage > 0.10 && distribution.bottomCoverage < 0.30,
        'world moisture must also appear across the lower half, seed ' + seed);
    assert.ok(Math.abs(distribution.topCoverage - distribution.bottomCoverage) < 0.14,
        'world moisture must not strongly favor the upper or lower half, seed ' + seed);
    assert.ok(distribution.tileOffsetDifference > 0.08,
        'world moisture must not repeat with the albedo tile, seed ' + seed);
}
function averageChannel(pixels, predicate) {
    let total = 0;
    let count = 0;
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
        if (predicate(offset)) {
            total += pixels.data[offset];
            count++;
        }
    }
    return count ? total / count : 0;
}
const averageMortarRoughness = averageChannel(
    floorMaterialMaps.roughness,
    offset => floorHeight.data[offset] < 80
);
const averageStoneRoughness = averageChannel(
    floorMaterialMaps.roughness,
    offset => floorHeight.data[offset] >= 170
);
assert.ok(averageMortarRoughness > averageStoneRoughness,
    'recessed mortar must remain rougher than worn stone faces');
assert.equal(wallHeight.width, wall.width);
assert.equal(wallHeight.height, wall.height);
assert.equal(wallNormal.width, wall.width);
assert.equal(wallNormal.height, wall.height);
assert.equal(dividerHeight.width, divider.width);
assert.equal(dividerHeight.height, divider.height);
assert.equal(dividerNormal.width, divider.width);
assert.equal(dividerNormal.height, divider.height);
assert.equal(cornerHeight.width, corner.width);
assert.equal(cornerHeight.height, corner.height);
assert.equal(cornerNormal.width, corner.width);
assert.equal(cornerNormal.height, corner.height);
assert.ok(wallHeight.data[(10 * wallHeight.width + 10) * 4] >
    wallHeight.data[0] + 100, 'wall stones must rise above recessed mortar');
assert.ok(dividerHeight.data[(10 * dividerHeight.width + 10) * 4] >
    dividerHeight.data[0] + 100, 'room contour stones must rise above mortar');
assert.ok(cornerHeight.data[(10 * cornerHeight.width + 10) * 4] >
    cornerHeight.data[0] + 100, 'corner cap must rise above mortar');
for (const [name, map] of [['wall', wallNormal], ['divider', dividerNormal], ['corner', cornerNormal]]) {
    assert.ok(map.data.some((value, index) => index % 4 === 0 && value !== 128),
        name + ' normal map must contain non-flat bevel directions');
}
assert.notDeepEqual(wall.data, createWallPixels(54321).data,
    'brick variation should be deterministic but seed-dependent');
assert.deepEqual(wallHeight.data, createWallHeightPixels(12345).data);
assert.notDeepEqual(wallHeight.data, createWallHeightPixels(54321).data);
assert.deepEqual(wallNormal.data, createWallNormalPixels(12345).data);
assert.notDeepEqual(wallNormal.data, createWallNormalPixels(54321).data);

function countDeepGroovePixels(map, left, top, right, bottom) {
    let count = 0;
    for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
            const value = map.data[(y * map.width + x) * 4];
            if (value > 35 && value < 130) count++;
        }
    }
    return count;
}
const fracturedFloor = createFloorHeightPixels(31);
const fracturedWall = createWallHeightPixels(31);
const fracturedDivider = createDividerHeightPixels(5);
assert.ok(countDeepGroovePixels(fracturedFloor, 91, 91, 122, 122) > 8,
    'floor stone fracture must cut deeply across the stone face');
assert.ok(countDeepGroovePixels(fracturedWall, 91, 48, 122, 61) > 8,
    'upper wall fracture must cut deeply across the stone face');
assert.ok(countDeepGroovePixels(fracturedDivider, 91, 6, 122, 16) > 8,
    'wall contour fracture must cut deeply across the stone face');
assert.deepEqual(fracturedFloor.data, createFloorHeightPixels(31).data,
    'stone chips and fractures must be deterministic for a dungeon seed');

function luminanceAt(pixels, x, y) {
    const offset = (y * pixels.width + x) * 4;
    return pixels.data[offset] * 0.2126 +
        pixels.data[offset + 1] * 0.7152 +
        pixels.data[offset + 2] * 0.0722;
}
assert.ok(luminanceAt(wall, 20, 10) - luminanceAt(wall, 0, 0) > 45,
    'light grey bricks must be clearly visible against dark mortar');
assert.ok(luminanceAt(divider, 10, 10) - luminanceAt(divider, 0, 0) > 45,
    'flat grey bricks must be clearly visible against dark mortar');
assert.ok(luminanceAt(floor, 10, 10) - luminanceAt(floor, 0, 0) > 20,
    'grey floor flagstones must be clearly visible against their dark joints');
assert.ok(luminanceAt(corner, 10, 10) - luminanceAt(corner, 0, 0) > 45,
    'square corner stones must be clearly visible against dark mortar');
assert.equal(floor.width, WORLD_SCALE.CHARACTER_WORLD_SIZE * WORLD_SCALE.CAMERA_ZOOM);
assert.equal(floor.height, WORLD_SCALE.CHARACTER_WORLD_SIZE * WORLD_SCALE.CAMERA_ZOOM);
assert.equal(wall.width, wallPattern.textureWidth);
assert.equal(wall.height, wallPattern.textureHeight);
assert.equal(wall.width, 128);
assert.equal(wall.height, 171);
assert.equal(divider.width, 128);
assert.equal(divider.height, 21);
assert.equal(divider.width, dividerPattern.textureWidth);
assert.equal(divider.height, dividerPattern.textureHeight);
assert.deepEqual(dividerPattern, {
    bricksPerTile: 3,
    textureWidth: 128,
    textureHeight: 21,
    targetScreenRatio: 2
});
assert.equal(corner.width, 21);
assert.equal(corner.height, 21);
assert.equal(corner.width, cornerPattern.textureWidth);
assert.equal(corner.height, cornerPattern.textureHeight);
assert.deepEqual(wallPattern, {
    bricksPerTile: 3,
    courses: 8,
    textureWidth: 128,
    textureHeight: 171,
    targetScreenRatio: 2,
    depthOverCharacter: 4 / 3
});

class FakeDataTexture {
    constructor(data, width, height, format) {
        Object.assign(this, { data, width, height, format });
        this.repeat = { set(x, y) { this.x = x; this.y = y; } };
    }
}
const THREE = {
    DataTexture: FakeDataTexture,
    RGBAFormat: 'rgba',
    SRGBColorSpace: 'srgb',
    NoColorSpace: 'none',
    NearestFilter: 'nearest',
    RepeatWrapping: 'repeat',
    ClampToEdgeWrapping: 'clamp'
};
const textures = createDungeonTextures(THREE, 77);
assert.deepEqual(Object.keys(textures).sort(), [
    'corner', 'cornerHeight', 'cornerNormal', 'cornerRoughness',
    'divider', 'dividerHeight', 'dividerNormal', 'dividerRoughness',
    'floor', 'floorHeight', 'floorNormal', 'floorRoughness',
    'wall', 'wallHeight', 'wallNormal', 'wallRoughness'
]);
for (const [name, texture] of Object.entries(textures)) {
    assert.equal(texture.colorSpace,
        /Height$|Normal$|Roughness$/.test(name)
            ? THREE.NoColorSpace
            : THREE.SRGBColorSpace);
    assert.equal(texture.magFilter, THREE.NearestFilter);
    assert.equal(texture.minFilter, THREE.NearestFilter);
    assert.equal(texture.wrapS, THREE.RepeatWrapping);
    assert.equal(texture.wrapT, /^wall(?:Normal|Roughness)$/.test(name)
        ? THREE.ClampToEdgeWrapping
        : THREE.RepeatWrapping);
    assert.equal(texture.generateMipmaps, false);
    assert.equal(texture.needsUpdate, true);
}

console.log('PASS: seeded height, normal and roughness maps plus balanced non-repeating world-space moisture.');
