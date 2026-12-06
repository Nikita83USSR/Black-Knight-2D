(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.BlackKnightBloodStains = api;
})(globalThis, function () {
    'use strict';

    const OUTLINE_SEGMENTS = 24;
    const MERGE_RADIUS_SCALE = 1.34;
    const MERGE_PADDING = 1.25;

    function randomValue(random) {
        const value = Number(random());
        return Number.isFinite(value) ? Math.max(0, Math.min(0.999999, value)) : 0.5;
    }

    function createBlob(x, z, radius, random = Math.random) {
        const centerX = Number(x);
        const centerZ = Number(z);
        const size = Number(radius);
        if (![centerX, centerZ, size].every(Number.isFinite) || size <= 0) {
            throw new TypeError('Blood blob coordinates and radius must be finite; radius must be positive.');
        }
        if (typeof random !== 'function') throw new TypeError('Blood blob random source must be a function.');

        const shapeSeed = randomValue(random) * Math.PI * 2;
        const elongationX = 0.82 + randomValue(random) * 0.38;
        const elongationZ = 0.82 + randomValue(random) * 0.42;
        const points = [];

        for (let index = 0; index < OUTLINE_SEGMENTS; index++) {
            const angle = index / OUTLINE_SEGMENTS * Math.PI * 2;
            const wave = Math.sin(angle * 3 + shapeSeed) * 0.11 +
                Math.sin(angle * 5 - shapeSeed * 0.7) * 0.07 +
                Math.sin(angle * 7 + shapeSeed * 1.4) * 0.035;
            const jitter = 0.88 + randomValue(random) * 0.22;
            const pointRadius = size * (1 + wave) * jitter;
            points.push({
                x: Math.cos(angle) * pointRadius * elongationX,
                z: Math.sin(angle) * pointRadius * elongationZ
            });
        }

        const extent = Math.max(...points.map(point => Math.hypot(point.x, point.z)));
        const reflectionAngle = randomValue(random) * Math.PI * 2;
        return { x: centerX, z: centerZ, radius: size, extent, reflectionAngle, points };
    }

    function blobsOverlap(first, second) {
        if (!first || !second) return false;
        const dx = first.x - second.x;
        const dz = first.z - second.z;
        const firstExtent = Number.isFinite(first.extent) ? first.extent : first.radius * MERGE_RADIUS_SCALE;
        const secondExtent = Number.isFinite(second.extent) ? second.extent : second.radius * MERGE_RADIUS_SCALE;
        const reach = firstExtent + secondExtent + MERGE_PADDING;
        return dx * dx + dz * dz <= reach * reach;
    }

    function collectMerge(stains, incomingBlob) {
        const blobs = [incomingBlob];
        const entries = [];
        const included = new Set();
        let changed = true;

        while (changed) {
            changed = false;
            for (const stain of stains) {
                if (included.has(stain) || !Array.isArray(stain.blobs)) continue;
                const touchesMergedShape = stain.blobs.some(existing =>
                    blobs.some(candidate => blobsOverlap(existing, candidate))
                );
                if (!touchesMergedShape) continue;

                included.add(stain);
                entries.push(stain);
                blobs.push(...stain.blobs);
                changed = true;
            }
        }

        return { entries, blobs };
    }

    // Resolve a batch of new drops against existing stains before any Canvas
    // textures or Three.js surfaces are rebuilt. Temporary groups allow one
    // incoming blob to bridge several old stains, or several new drops to
    // become one connected stain, without an intermediate texture per drop.
    function collectMergeBatch(stains, incomingBlobs) {
        const working = Array.isArray(stains) ? stains.slice() : [];
        const pendingGroups = [];

        for (const incomingBlob of incomingBlobs || []) {
            if (!incomingBlob) continue;
            const merge = collectMerge(working, incomingBlob);
            const previousEntries = new Set();

            for (const entry of merge.entries) {
                const index = working.indexOf(entry);
                if (index >= 0) working.splice(index, 1);

                if (entry.isBloodMergeBatch === true && Array.isArray(entry.entries)) {
                    for (const previous of entry.entries) previousEntries.add(previous);
                } else {
                    previousEntries.add(entry);
                }
            }

            const group = {
                isBloodMergeBatch: true,
                entries: [...previousEntries],
                blobs: merge.blobs
            };
            working.push(group);
            pendingGroups.push(group);
        }

        return pendingGroups
            .filter(group => working.includes(group))
            .map(group => ({ entries: group.entries, blobs: group.blobs }));
    }

    return Object.freeze({
        OUTLINE_SEGMENTS,
        MERGE_RADIUS_SCALE,
        MERGE_PADDING,
        createBlob,
        blobsOverlap,
        collectMerge,
        collectMergeBatch
    });
});
