(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.BlackKnightMonsterAnimation = api;
})(globalThis, function () {
    'use strict';

    const CARDINAL_DIRECTIONS = Object.freeze(['south', 'east', 'north', 'west']);
    const CARDINAL_ROTATION_INDEX = Object.freeze({
        south: 0,
        east: 2,
        north: 4,
        west: 6
    });

    function makeFrames(rowIndex, frameCount, cellWidth, cellHeight) {
        return Array.from({ length: frameCount }, (_, column) => ({
            x: column * cellWidth,
            y: rowIndex * cellHeight,
            w: cellWidth,
            h: cellHeight
        }));
    }

    function classifyAction(label) {
        const normalized = String(label || '').trim().toLowerCase();
        if (normalized === 'running' || normalized === 'run' ||
            normalized.includes('running')) return 'run';
        if (/collapse|skull rolls|pile of bones|death|dying/.test(normalized)) {
            return 'death';
        }
        return 'attack';
    }

    function createAnimationSet(manifest) {
        const character = manifest?.character;
        const sheet = manifest?.spritesheet;
        const cellWidth = Number(sheet?.cell_size?.width);
        const cellHeight = Number(sheet?.cell_size?.height);
        const columns = Number(sheet?.columns);
        const rows = sheet?.rows;

        if (!character?.size || character.size.width !== 64 || character.size.height !== 64 ||
            !sheet?.path || !Number.isInteger(cellWidth) || !Number.isInteger(cellHeight) ||
            !Number.isInteger(columns) || columns < 1 || !Array.isArray(rows) ||
            sheet.sheet_size?.width !== columns * cellWidth ||
            sheet.sheet_size?.height !== rows.length * cellHeight) {
            throw new Error('Ashen Warden atlas has unsupported character or sheet dimensions.');
        }

        const rotationRowIndex = rows.findIndex(row => row.type === 'rotations');
        const rotationRow = rows[rotationRowIndex];
        if (!rotationRow || rotationRow.frame_count !== 8 ||
            !Array.isArray(rotationRow.directions) || rotationRow.directions.length !== 8) {
            throw new Error('Ashen Warden atlas must contain all eight idle rotations.');
        }

        const animations = {
            idle: { byDirection: {}, length: 1, speed: 180, loop: true },
            run: { byDirection: {}, length: 0, speed: 90, loop: true },
            attack: { byDirection: {}, length: 0, speed: 95, loop: false },
            death: { byDirection: {}, length: 0, speed: 105, loop: false }
        };
        for (const direction of CARDINAL_DIRECTIONS) {
            const rotationIndex = CARDINAL_ROTATION_INDEX[direction];
            if (rotationRow.directions[rotationIndex] !== direction) {
                throw new Error('Ashen Warden idle rotation order does not match ' + direction + '.');
            }
            animations.idle.byDirection[direction] = [{
                x: rotationIndex * cellWidth,
                y: rotationRowIndex * cellHeight,
                w: cellWidth,
                h: cellHeight
            }];
        }

        const counts = { run: null, attack: null, death: null };
        rows.forEach((row, rowIndex) => {
            if (row.type !== 'animation') return;
            if (!CARDINAL_DIRECTIONS.includes(row.direction)) {
                throw new Error('Ashen Warden animation has an unsupported direction.');
            }
            const kind = classifyAction(row.animation);
            const frameCount = Number(row.frame_count);
            if (!Number.isInteger(frameCount) || frameCount < 1 || frameCount > columns) {
                throw new Error('Ashen Warden ' + kind + ' row has an invalid frame count.');
            }
            if (animations[kind].byDirection[row.direction]) {
                throw new Error('Duplicate Ashen Warden ' + kind + ' row for ' + row.direction + '.');
            }
            if (counts[kind] !== null && counts[kind] !== frameCount) {
                throw new Error('Ashen Warden ' + kind + ' rows have inconsistent frame counts.');
            }
            counts[kind] = frameCount;
            animations[kind].length = frameCount;
            animations[kind].byDirection[row.direction] =
                makeFrames(rowIndex, frameCount, cellWidth, cellHeight);
        });

        for (const kind of ['run', 'attack', 'death']) {
            for (const direction of CARDINAL_DIRECTIONS) {
                if (!animations[kind].byDirection[direction]) {
                    throw new Error('Ashen Warden atlas is missing ' + kind + ' for ' + direction + '.');
                }
            }
        }

        return Object.freeze({
            animations,
            cellWidth,
            cellHeight,
            artworkWidth: character.size.width,
            artworkHeight: character.size.height
        });
    }

    function advance(entity, animationSet, deltaMs) {
        const animations = animationSet?.animations;
        if (!entity || !animations) return null;
        const kind = entity.currentAnimation === 'walk'
            ? 'run'
            : (animations[entity.currentAnimation] ? entity.currentAnimation : 'idle');
        const direction = CARDINAL_DIRECTIONS.includes(entity.direction)
            ? entity.direction
            : 'south';
        const clip = animations[kind];
        const frames = clip.byDirection[direction] || clip.byDirection.south;
        if (!frames?.length) return null;

        const key = kind + ':' + direction;
        if (entity.visualAnimationKey !== key) {
            entity.visualAnimationKey = key;
            entity.currentFrame = 0;
            entity.animTime = 0;
        }

        if (frames.length > 1) {
            entity.animTime = Math.max(0, Number(entity.animTime) || 0) +
                Math.max(0, Number(deltaMs) || 0);
            let steps = 0;
            while (entity.animTime >= clip.speed && steps < frames.length * 2) {
                if (entity.currentFrame < frames.length - 1) {
                    entity.currentFrame++;
                } else if (clip.loop) {
                    entity.currentFrame = 0;
                } else {
                    entity.animTime = 0;
                    break;
                }
                entity.animTime -= clip.speed;
                steps++;
            }
        } else {
            entity.currentFrame = 0;
            entity.animTime = 0;
        }
        return frames[Math.min(entity.currentFrame, frames.length - 1)];
    }

    return Object.freeze({
        CARDINAL_DIRECTIONS,
        CARDINAL_ROTATION_INDEX,
        classifyAction,
        createAnimationSet,
        advance
    });
});
