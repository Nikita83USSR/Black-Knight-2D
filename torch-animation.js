(function attachBlackKnightTorchAnimation(root) {
    'use strict';

    function stableRandom(key, salt) {
        const value = String(key) + '|' + String(salt);
        let hash = 2166136261;
        for (let index = 0; index < value.length; index++) {
            hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
        }
        return (hash >>> 0) / 4294967296;
    }

    function createMotionProfile(key, frameCount, baseFrameDurationMs) {
        if (typeof key !== 'string' || !key.length ||
            !Number.isInteger(frameCount) || frameCount < 1 ||
            !Number.isFinite(baseFrameDurationMs) || baseFrameDurationMs <= 0) {
            throw new TypeError('A torch key, positive frame count and frame duration are required.');
        }

        const random = salt => stableRandom(key, salt);
        const frameDurationMs = baseFrameDurationMs * (0.94 + random('frame-speed') * 0.12);
        const phaseMs = random('frame-phase') * frameCount * frameDurationMs;

        return Object.freeze({
            frameDurationMs,
            phaseMs,
            initialFrame: Math.floor(phaseMs / frameDurationMs) % frameCount,
            flickerPhaseA: random('flicker-phase-a') * Math.PI * 2,
            flickerPhaseB: random('flicker-phase-b') * Math.PI * 2,
            flickerSpeedA: 0.006 * (0.9 + random('flicker-speed-a') * 0.2),
            flickerSpeedB: 0.014 * (0.9 + random('flicker-speed-b') * 0.2)
        });
    }

    const api = Object.freeze({ createMotionProfile });
    root.BlackKnightTorchAnimation = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
