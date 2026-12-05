const assert = require('node:assert/strict');
const {
    createFloorPixels,
    createBrickPixels,
    createSidePixels,
    createCapPixels,
    createDungeonTextures
} = require('../dungeon-textures.js');

function assertPixelBuffer(pixels) {
    assert.ok(Number.isInteger(pixels.width) && pixels.width > 0);
    assert.ok(Number.isInteger(pixels.height) && pixels.height > 0);
    assert.equal(pixels.data.length, pixels.width * pixels.height * 4);
    for (let i = 3; i < pixels.data.length; i += 4) {
        assert.equal(pixels.data[i], 255, 'stone textures must be fully opaque');
    }
}

const floor = createFloorPixels(12345);
const upper = createBrickPixels(12345, 50);
const lower = createBrickPixels(12345, 69);
const side = createSidePixels(12345);
const cap = createCapPixels(12345);
[floor, upper, lower, side, cap].forEach(assertPixelBuffer);

assert.notDeepEqual(upper.data, lower.data, 'inner and outer faces need separate readable values');
assert.notDeepEqual(floor.data, createFloorPixels(54321).data,
    'floor surface detail should vary with the dungeon seed');

function countUniqueColors(pixels) {
    const colors = new Set();
    for (let i = 0; i < pixels.data.length; i += 4) {
        colors.add(`${pixels.data[i]},${pixels.data[i + 1]},${pixels.data[i + 2]}`);
    }
    return colors.size;
}
assert.ok(countUniqueColors(floor) > 8, 'floor must not be a flat gray fill');
assert.ok(countUniqueColors(upper) > 8, 'upper masonry must show blocks, joints and edges');
assert.ok(countUniqueColors(lower) > 8, 'lower masonry must show blocks, joints and edges');

function luminanceAt(pixels, x, y) {
    const offset = (y * pixels.width + x) * 4;
    return (pixels.data[offset] * 0.2126 + pixels.data[offset + 1] * 0.7152
        + pixels.data[offset + 2] * 0.0722);
}
assert.ok(luminanceAt(upper, 20, 20) - luminanceAt(upper, 0, 0) > 25,
    'brick faces must have clear contrast against the dark mortar');
assert.ok(luminanceAt(lower, 20, 20) - luminanceAt(lower, 0, 0) > 35,
    'foreground brick faces must stand out from their mortar joints');

class FakeDataTexture {
    constructor(data, width, height, format) {
        Object.assign(this, { data, width, height, format });
    }
}
const THREE = {
    DataTexture: FakeDataTexture,
    RGBAFormat: 'rgba',
    SRGBColorSpace: 'srgb',
    NearestFilter: 'nearest',
    RepeatWrapping: 'repeat'
};
const textures = createDungeonTextures(THREE, 77);
assert.deepEqual(Object.keys(textures).sort(),
    ['cap', 'floor', 'lowerFace', 'side', 'upperFace'].sort());
for (const texture of Object.values(textures)) {
    assert.equal(texture.colorSpace, THREE.SRGBColorSpace);
    assert.equal(texture.magFilter, THREE.NearestFilter);
    assert.equal(texture.minFilter, THREE.NearestFilter);
    assert.equal(texture.wrapS, THREE.RepeatWrapping);
    assert.equal(texture.wrapT, THREE.RepeatWrapping);
    assert.equal(texture.generateMipmaps, false);
    assert.equal(texture.needsUpdate, true);
}
assert.equal(textures.side.width, 30);
assert.equal(textures.side.height, 168);

console.log('PASS: deterministic floor, face, side and cap DataTextures with distinct masonry detail.');
