const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const torchRoot = path.join(root, 'assets', 'torches');
const manifest = JSON.parse(fs.readFileSync(path.join(torchRoot, 'manifest.json'), 'utf8'));

assert.equal(manifest.version, 1);
assert.equal(manifest.frameCount, 6);
assert.equal(manifest.frameDurationMs, 80);
assert.equal(manifest.loop, true);
assert.deepEqual(manifest.rows, ['south_front', 'east_right_side', 'west_left_side']);

for (const [key, expected] of [
    ['room_sconce', { width: 216, height: 240, cellWidth: 36, cellHeight: 80 }],
    ['corridor_wall_torch', { width: 216, height: 192, cellWidth: 36, cellHeight: 64 }]
]) {
    const asset = manifest.assets[key];
    assert.ok(asset, 'missing torch atlas ' + key);
    assert.deepEqual(
        [asset.width, asset.height, asset.cellWidth, asset.cellHeight],
        [expected.width, expected.height, expected.cellWidth, expected.cellHeight]
    );
    assert.deepEqual(asset.directions, manifest.rows);
    assert.equal(asset.license, 'CC0');

    const png = fs.readFileSync(path.join(torchRoot, asset.path));
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(png.readUInt32BE(16), asset.width);
    assert.equal(png.readUInt32BE(20), asset.height);
    assert.equal(png[25], 3, 'runtime torch sheets should stay palette-indexed');
    assert.ok(png.indexOf(Buffer.from('tRNS')) >= 0,
        'transparent palette entry must be retained');
}

for (const source of [
    'pixor-library-torch-sconce-8-sides.gif',
    'pixor-library-wall-torch-8-sides.gif'
]) {
    assert.ok(fs.existsSync(path.join(__dirname, source)), 'original GIF must remain untouched: ' + source);
}

console.log('PASS: runtime torch atlases preserve transparency, pixel dimensions and six-frame metadata.');
