const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const {
    createFloorPixels,
    createFloorHeightPixels,
    createFloorNormalPixels,
    createWallPixels,
    createWallDividerPixels,
    createWallCornerPixels,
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
const divider = createWallDividerPixels(12345);
const corner = createWallCornerPixels(12345);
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
assertPixelBuffer(divider);
assertPixelBuffer(corner);
assert.notDeepEqual(wall.data, createWallPixels(54321).data,
    'brick variation should be deterministic but seed-dependent');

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
    RepeatWrapping: 'repeat'
};
const textures = createDungeonTextures(THREE, 77);
assert.deepEqual(Object.keys(textures).sort(), ['corner', 'divider', 'floor', 'floorHeight', 'floorNormal', 'wall']);
for (const texture of Object.values(textures)) {
    assert.equal(texture.colorSpace,
        texture === textures.floorHeight || texture === textures.floorNormal
            ? THREE.NoColorSpace
            : THREE.SRGBColorSpace);
    assert.equal(texture.magFilter, THREE.NearestFilter);
    assert.equal(texture.minFilter, THREE.NearestFilter);
    assert.equal(texture.wrapS, THREE.RepeatWrapping);
    assert.equal(texture.wrapT, THREE.RepeatWrapping);
    assert.equal(texture.generateMipmaps, false);
    assert.equal(texture.needsUpdate, true);
}

console.log('PASS: readable stone floor, seeded height/normal maps, flat dividers and upper wall-face texture.');
