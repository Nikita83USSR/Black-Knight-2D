const assert = require('node:assert/strict');
const { createAudioManager } = require('../audio-manager.js');

class FakeAudio {
    constructor(src) {
        this.src = src; this.preload = ''; this.volume = 1; this.paused = true;
        this.ended = false; this.currentTime = 0; this.loadCalls = 0;
        this.playCalls = 0; this.listeners = new Map();
    }
    addEventListener(type, callback) {
        const listeners = this.listeners.get(type) || [];
        listeners.push(callback); this.listeners.set(type, listeners);
    }
    load() { this.loadCalls++; }
    play() { this.playCalls++; this.paused = false; this.ended = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    finish() {
        this.ended = true; this.paused = true;
        for (const callback of this.listeners.get('ended') || []) callback();
    }
}

const created = [];
const audio = createAudioManager({
    basePath: 'assets/', volume: 0.9, random: () => 0,
    audioFactory: src => { const clip = new FakeAudio(src); created.push(clip); return clip; },
    files: {
        dungeonIntro: 'Голос по описанию.mp3', playerDamage: 'черт.mp3', playerDeath: 'смерть.mp3',
        enemyKills: ['на.mp3', 'Лови.mp3', 'Получай.mp3']
    }
});
assert.equal(audio.preload(), 6, 'intro and death use separate preloaded clips');
assert.equal(created.length, 6);
assert.ok(created.every(clip => clip.preload === 'auto' && clip.loadCalls === 1));
const clip = file => created.find(item => item.src === 'assets/' + file);

assert.equal(audio.play('dungeonIntro'), true);
assert.equal(clip('Голос по описанию.mp3').playCalls, 1);
assert.equal(audio.getState().activeEvent, 'dungeonIntro');
assert.equal(audio.playRandomKill(), false, 'kill voice cannot cut the intro');

clip('Голос по описанию.mp3').finish();
assert.equal(audio.playRandomKill(), true);
assert.equal(audio.getState().activeFile, 'на.mp3');
clip('на.mp3').finish();
assert.equal(audio.playRandomKill(), true);
assert.equal(audio.getState().activeFile, 'Лови.mp3', 'consecutive kills vary');
assert.equal(audio.playRandomKill(), false, 'voice lines do not overlap');

assert.equal(audio.play('playerDamage'), true);
assert.equal(clip('Лови.mp3').paused, true);
assert.equal(audio.getState().activeEvent, 'playerDamage');
assert.equal(audio.playRandomKill(), false);
assert.equal(audio.play('playerDeath'), true);
assert.equal(audio.getState().activeEvent, 'playerDeath');
assert.equal(audio.getState().activeFile, 'смерть.mp3');
assert.equal(clip('черт.mp3').paused, true);
assert.equal(clip('смерть.mp3').playCalls, 1);
assert.equal(audio.stop(), true);
assert.equal(audio.getState().activeEvent, null);
assert.equal(audio.setVolume(0.35), 0.35);
assert.ok(created.every(item => item.volume === 0.35),
    'changing voice volume must also update clips that were already preloaded');
assert.equal(audio.getState().volume, 0.35);
console.log('PASS: Black Knight voice preload, priority, kill variation, volume control and death voice.');
