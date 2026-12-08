(function attachBlackKnightPlayerAtlas(root) {
    'use strict';

    const CARDINAL_DIRECTIONS = Object.freeze(['south', 'east', 'north', 'west']);

    function classifyAnimation(row) {
        const label = String(row?.animation || '').trim().toLowerCase();
        if (label === 'idle') return 'idle';
        if (label === 'running' || label === 'run') return 'run';
        if (/death|dead|dying|collapse|defeat/.test(label)) return 'death';
        if (/attack|sword|swing|slash|wind up/.test(label)) return 'attack';
        return null;
    }

    function buildAnimations(manifest, speeds = {}) {
        const character = manifest?.character;
        const sheet = manifest?.spritesheet;
        const cellWidth = Number(sheet?.cell_size?.width);
        const cellHeight = Number(sheet?.cell_size?.height);
        const sheetWidth = Number(sheet?.sheet_size?.width);
        const sheetHeight = Number(sheet?.sheet_size?.height);
        const columns = Number(sheet?.columns);
        const rows = sheet?.rows;

        if (!character?.size?.width || !character?.size?.height ||
            !sheet?.path || !Number.isInteger(cellWidth) || cellWidth <= 0 ||
            !Number.isInteger(cellHeight) || cellHeight <= 0 ||
            !Number.isInteger(sheetWidth) || !Number.isInteger(sheetHeight) ||
            !Number.isInteger(columns) || columns <= 0 || !Array.isArray(rows) ||
            columns * cellWidth !== sheetWidth || rows.length * cellHeight !== sheetHeight) {
            throw new Error('PixelLab player atlas manifest has invalid sheet or cell dimensions.');
        }

        const animations = {
            idle: { frames: [], byDirection: {}, length: 0, speed: speeds.idle ?? 180 },
            run: { frames: [], byDirection: {}, length: 0, speed: speeds.run ?? 70 },
            attack: { frames: [], byDirection: {}, length: 0, speed: speeds.attack ?? 58 },
            death: { frames: [], byDirection: {}, length: 0, speed: speeds.death ?? 115 }
        };

        rows.forEach((row, rowIndex) => {
            if (row?.type !== 'animation') return;

            const kind = classifyAnimation(row);
            if (!kind) return;

            // The current game deliberately uses four cardinal movement facings.
            // Incomplete diagonal rows in the export are ignored until an x8 set
            // exists for every clip, rather than being mirrored or misassigned.
            if (!CARDINAL_DIRECTIONS.includes(row.direction)) return;

            const frameCount = Number(row.frame_count);
            if (!Number.isInteger(frameCount) || frameCount < 1 || frameCount > columns) {
                throw new Error('Invalid PixelLab ' + kind + ' frame count in row ' + rowIndex + '.');
            }
            if (animations[kind].length && animations[kind].length !== frameCount) {
                throw new Error('PixelLab ' + kind + ' rows have inconsistent frame counts.');
            }
            if (animations[kind].byDirection[row.direction]) {
                throw new Error('Duplicate PixelLab ' + kind + ' row for ' + row.direction + '.');
            }

            animations[kind].length = frameCount;
            animations[kind].byDirection[row.direction] = Array.from(
                { length: frameCount },
                (_, column) => ({
                    x: column * cellWidth,
                    y: rowIndex * cellHeight,
                    w: cellWidth,
                    h: cellHeight
                })
            );
        });

        for (const kind of ['idle', 'run', 'attack', 'death']) {
            for (const direction of CARDINAL_DIRECTIONS) {
                if (!animations[kind].byDirection[direction]) {
                    throw new Error('PixelLab atlas is missing ' + kind + ' frames for ' + direction + '.');
                }
            }
        }

        animations.shield = {
            frames: [],
            byDirection: animations.idle.byDirection,
            length: animations.idle.length,
            speed: animations.idle.speed
        };

        return Object.freeze({
            animations,
            directions: CARDINAL_DIRECTIONS,
            cellWidth,
            cellHeight,
            artworkWidth: Number(character.size.width),
            artworkHeight: Number(character.size.height),
            sheetWidth,
            sheetHeight,
            imagePath: sheet.path
        });
    }

    const api = Object.freeze({ CARDINAL_DIRECTIONS, classifyAnimation, buildAnimations });
    root.BlackKnightPlayerAtlas = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
