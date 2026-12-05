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

function colorAt(pixels, x, y) {
    const offset = (y * pixels.width + x) * 4;
    return Array.from(pixels.data.slice(offset, offset + 3));
}
assert.notDeepEqual(colorAt(upper, 4, 4), colorAt(upper, 18, 18),
    'brick face must contain mortar/edge/stone detail, not a flat gray fill');
assert.notDeepEqual(colorAt(lower, 4, 4), colorAt(lower, 18, 18),
    'outer brick face must contain visible block detail');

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
