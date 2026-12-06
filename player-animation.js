(function attachBlackKnightAnimation(root) {
    // Keep the attack's opening and recovery mobile, pausing only for its
    // central impact frames. This also works with the shorter fallback clip.
    function canMoveDuringAttack(frameIndex, frameCount) {
        const totalFrames = Math.max(0, Math.floor(Number(frameCount) || 0));
        if (totalFrames === 0) return true;

        const frame = Math.max(
            0,
            Math.min(totalFrames - 1, Math.floor(Number(frameIndex) || 0))
        );
        const lastMovementStart = Math.max(2, totalFrames - 2);
        return frame < 2 || frame >= lastMovementStart;
    }

    const api = { canMoveDuringAttack };
    root.BlackKnightAnimation = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
