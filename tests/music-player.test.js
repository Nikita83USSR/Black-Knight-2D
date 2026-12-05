const assert = require('node:assert/strict');
const { createMusicPlayer } = require('../music-player.js');

class FakeAudio {
    constructor(failingTracks = []) {
        this.failingTracks = new Set(failingTracks);
        this.listeners = new Map();
        this.attempts = [];
        this.src = '';
        this.preload = '';
        this.volume = 1;
        this.loop = true;
    }
    addEventListener(type, listener) {
        const listeners = this.listeners.get(type) || [];
        listeners.push(listener);
        this.listeners.set(type, listeners);
    }
    removeEventListener(type, listener) {
        this.listeners.set(type, (this.listeners.get(type) || []).filter(item => item !== listener));
    }
    dispatch(type) {
        for (const listener of [...(this.listeners.get(type) || [])]) listener();
    }
    load() {}
    pause() {}
    removeAttribute(name) {
        if (name === 'src') this.src = '';
    }
    play() {
        this.attempts.push(this.src);
        const match = this.src.match(/\/(\d+)\.mp3$/);
        const track = match ? Number(match[1]) : 0;
        if (this.failingTracks.has(track)) {
            const error = new Error('Missing or unsupported track');
            error.name = 'NotSupportedError';
            return Promise.reject(error);
        }
        return Promise.resolve();
    }
}

async function flushPromises() {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

(async () => {
    let audio = null;
    const player = createMusicPlayer({
        basePath: 'music/',
        trackCount: 20,
        volume: 0.5,
        audioFactory: () => {
            audio = new FakeAudio([1, 3]);
            return audio;
        }
    });

    // No audio element or file request is created before Start is clicked.
    assert.equal(audio, null);
    assert.equal(player.getState().status, 'idle');

    assert.equal(player.start(), true);
    await flushPromises();
    assert.deepEqual(audio.attempts, ['music/1.mp3', 'music/2.mp3']);
    assert.equal(player.getState().status, 'playing');
    assert.equal(audio.preload, 'none');
    assert.equal(audio.volume, 0.5);

    audio.dispatch('ended');
    await flushPromises();
    assert.deepEqual(audio.attempts, ['music/1.mp3', 'music/2.mp3', 'music/3.mp3', 'music/4.mp3']);
    assert.equal(player.getState().track, 4);
    assert.equal(player.getState().status, 'playing');

    audio.dispatch('ended');
    await flushPromises();
    assert.equal(audio.attempts[4], 'music/5.mp3');

    player.setVolume(2);
    assert.equal(audio.volume, 1);
    player.stop();
    assert.equal(player.getState().status, 'idle');
    assert.equal(player.getState().started, false);

    console.log('PASS: lazy MP3 creation, numbered scan, failed-track fallback, sequential playback and volume control.');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
