'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(
    path.join(root, 'assets/monsters/floating-ghost-grim-reap-Idle.json'), 'utf8'
));
const sfx = fs.readFileSync(path.join(root, 'sfx-manager.js'), 'utf8');

test('ghost atlas exposes eight idle rotations, four cardinal shots and an extracted bolt', () => {
    assert.equal(manifest.spritesheet.sheet_size.width, 792);
    assert.equal(manifest.spritesheet.sheet_size.height, 440);
    assert.equal(manifest.spritesheet.rows[0].frame_count, 8);
    assert.deepEqual(
        manifest.spritesheet.rows.slice(1).map(row => row.direction).sort(),
        ['east', 'north', 'south', 'west']
    );
    assert.equal(manifest.projectile.path, 'floating-ghost-bolt.png');
    assert.ok(fs.statSync(path.join(root, 'assets/monsters', manifest.projectile.path)).size > 40);
});

test('ghost runtime remains separate from skeleton AI and is connected to startup and combat', () => {
    assert.match(index, /ghost-ai\.js/);
    assert.match(main, /ghostAI\.selectReplacementSpawns[\s\S]*?0\.2/);
    assert.match(main, /ghostAI\.updateGhost/);
    assert.match(main, /spawnGhostBolt/);
    assert.match(main, /ghostAI\.beginDissolve/);
    assert.match(main, /floatingGhostAtlasLoad/);
    assert.match(main, /ghostAI\.PRESET\.id[\s\S]*?ashenWarden/);
});

test('ghost has dedicated synthesized fire, hit and dissolve sounds', () => {
    assert.match(sfx, /ghostCrossbow/);
    assert.match(sfx, /ghostHit/);
    assert.match(sfx, /ghostDissolve/);
});