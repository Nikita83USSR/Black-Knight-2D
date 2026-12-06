(function attachBlackKnightCharacterRenderOrder(root) {
    'use strict';

    function fromProjectedY(projectedNdcY, baseOrder = 10, tieBreak = 0) {
        const ndcY = Number.isFinite(projectedNdcY)
            ? Math.max(-1, Math.min(1, projectedNdcY))
            : 0;
        // NDC +1 is the top of the screen; NDC -1 is the bottom.
        // Higher renderOrder is drawn later, so lower screen positions win.
        const screenDepth = (1 - ndcY) * 0.5;
        const stableTieBreak = Number.isFinite(tieBreak)
            ? Math.max(0, tieBreak) * 0.00001
            : 0;
        return baseOrder + 0.05 + screenDepth * 0.85 + stableTieBreak;
    }

    const api = Object.freeze({ fromProjectedY });
    root.BlackKnightCharacterRenderOrder = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
