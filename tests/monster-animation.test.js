const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const animation = require('../monster-animation.js');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(
    path.join(root, 'assets/monsters/ashen-warden.json'), 'utf8'
));
const atlasPath = path.join(root, 'assets/monsters', manifest.spritesheet.path);
const png = fs.readFileSync(atlasPath);
assert.equal(png.readUInt32BE(16), 792);
assert.equal(png.readUInt32BE(20), 1144);
assert.equal(png[25], 6, 'Ashen Warden atlas must keep alpha transparency');

const set = animation.createAnimationSet(manifest);
assert.equal(set.cellWidth, 88);
assert.equal(set.cellHeight, 88);
assert.equal(set.artworkWidth, 64);
assert.equal(set.artworkHeight, 64);
assert.equal(set.animations.idle.length, 1);
assert.equal(set.animations.run.length, 8);
assert.equal(set.animations.attack.length, 9);
assert.equal(set.animations.death.length, 9);
assert.equal(set.animations.idle.byDirection.south[0].x, 0);
assert.equal(set.animations.idle.byDirection.east[0].x, 176);
assert.equal(set.animations.idle.byDirection.north[0].x, 352);
assert.equal(set.animations.idle.byDirection.west[0].x, 528);

for (const direction of ['south', 'east', 'north', 'west']) {
    assert.equal(set.animations.run.byDirection[direction].length, 8);
    assert.equal(set.animations.attack.byDirection[direction].length, 9);
    assert.equal(set.animations.death.byDirection[direction].length, 9);
}

const monster = { currentAnimation: 'walk', direction: 'east', currentFrame: 0, animTime: 0 };
animation.advance(monster, set, 0);
assert.equal(animation.advance(monster, set, 90).x, 88);
assert.equal(monster.currentFrame, 1);
animation.advance(monster, set, 90 * 8);
assert.equal(monster.currentFrame, 1, 'run animation must loop');

monster.currentAnimation = 'attack';
animation.advance(monster, set, 0);
for (let i = 0; i < 20; i++) animation.advance(monster, set, 100);
assert.equal(monster.currentFrame, 8, 'attack should hold the final frame until AI leaves attack');

monster.currentAnimation = 'death';
animation.advance(monster, set, 0);
for (let i = 0; i < 20; i++) animation.advance(monster, set, 110);
assert.equal(monster.currentFrame, 8, 'death must finish and hold its last corpse frame');

console.log('PASS: Ashen Warden atlas layout, cardinal idle rotations, walk, attack and death clips.');
