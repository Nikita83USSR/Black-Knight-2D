(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.BlackKnightCombat = api;
})(globalThis, function () {
    'use strict';

    const HIT_FLASH_DURATION_MS = 100;

    const DIAGONAL = Math.SQRT1_2;
    const DIRECTIONS = Object.freeze({
        north: { x: 0, y: -1 },
        south: { x: 0, y: 1 },
        west: { x: -1, y: 0 },
        east: { x: 1, y: 0 },
        'north-west': { x: -DIAGONAL, y: -DIAGONAL },
        'north-east': { x: DIAGONAL, y: -DIAGONAL },
        'south-west': { x: -DIAGONAL, y: DIAGONAL },
        'south-east': { x: DIAGONAL, y: DIAGONAL }
    });

    function getBodyHitbox(entity) {
        if (!entity) return null;
        const spec = entity.hitboxes && entity.hitboxes.body
            ? entity.hitboxes.body
            : { width: entity.width, height: entity.height };
        const width = Math.max(0, Number(spec.width) || 0);
        const height = Math.max(0, Number(spec.height) || 0);
        return {
            x: entity.x + (entity.width - width) / 2 + (Number(spec.offsetX) || 0),
            y: entity.y + (entity.height - height) / 2 + (Number(spec.offsetY) || 0),
            width,
            height
        };
    }

    function getMovementHitbox(entity) {
        if (!entity) return null;
        return { x: entity.x, y: entity.y, width: entity.width, height: entity.height };
    }

    function createDirectionalAttackHitbox(entity, direction, spec) {
        if (!entity || !spec || !DIRECTIONS[direction]) return null;
        const forward = DIRECTIONS[direction];
        const range = Math.max(0, Number(spec.range) || 0);
        const crossWidth = Math.max(0, Number(spec.crossWidth) || 0);
        const centerX = entity.x + entity.width / 2;
        const centerY = entity.y + entity.height / 2;
        const distance = spec.originAtCenter
            ? range / 2
            : (entity.width / 2 + range / 2);

        if (forward.x !== 0 && forward.y !== 0) {
            // Keep the true diagonal attack rectangle for accurate collision
            // checks; its AABB is only a broad-phase/debug representation.
            const perpendicular = { x: -forward.y, y: forward.x };
            const halfLength = range / 2;
            const halfWidth = crossWidth / 2;
            const attackCenterX = centerX + forward.x * distance;
            const attackCenterY = centerY + forward.y * distance;
            const corners = [
                [-1, -1], [1, -1], [1, 1], [-1, 1]
            ].map(([along, across]) => ({
                x: attackCenterX +
                    forward.x * halfLength * along +
                    perpendicular.x * halfWidth * across,
                y: attackCenterY +
                    forward.y * halfLength * along +
                    perpendicular.y * halfWidth * across
            }));
            const minX = Math.min(...corners.map(point => point.x));
            const maxX = Math.max(...corners.map(point => point.x));
            const minY = Math.min(...corners.map(point => point.y));
            const maxY = Math.max(...corners.map(point => point.y));
            return {
                x: minX,
                y: minY,
                width: maxX - minX,
                height: maxY - minY,
                oriented: {
                    centerX: attackCenterX,
                    centerY: attackCenterY,
                    forwardX: forward.x,
                    forwardY: forward.y,
                    halfLength,
                    halfWidth
                }
            };
        }

        if (forward.x !== 0) {
            return {
                x: centerX + forward.x * distance - range / 2,
                y: centerY - crossWidth / 2,
                width: range,
                height: crossWidth
            };
        }
        return {
            x: centerX - crossWidth / 2,
            y: centerY + forward.y * distance - range / 2,
            width: crossWidth,
            height: range
        };
    }

    function intersectsOrientedAttack(attack, target) {
        const oriented = attack.oriented;
        const centerDeltaX = target.x + target.width / 2 - oriented.centerX;
        const centerDeltaY = target.y + target.height / 2 - oriented.centerY;
        const rightX = -oriented.forwardY;
        const rightY = oriented.forwardX;
        const axes = [
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: oriented.forwardX, y: oriented.forwardY },
            { x: rightX, y: rightY }
        ];

        for (const axis of axes) {
            const projectedDistance = Math.abs(
                centerDeltaX * axis.x + centerDeltaY * axis.y
            );
            const attackRadius =
                oriented.halfLength * Math.abs(
                    oriented.forwardX * axis.x + oriented.forwardY * axis.y
                ) +
                oriented.halfWidth * Math.abs(rightX * axis.x + rightY * axis.y);
            const targetRadius =
                target.width / 2 * Math.abs(axis.x) +
                target.height / 2 * Math.abs(axis.y);
            if (projectedDistance > attackRadius + targetRadius) return false;
        }
        return true;
    }

    function intersects(a, b) {
        if (!a || !b) return false;
        if (a.oriented) return intersectsOrientedAttack(a, b);
        if (b.oriented) return intersectsOrientedAttack(b, a);
        return a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y;
    }

    function gapBetween(a, b) {
        if (!a || !b) return Infinity;
        const dx = Math.max(0, Math.abs((a.x + a.width / 2) - (b.x + b.width / 2)) -
            (a.width + b.width) / 2);
        const dy = Math.max(0, Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)) -
            (a.height + b.height) / 2);
        return Math.hypot(dx, dy);
    }

    function isAttackFrameActive(frame, frameCount) {
        if (!Number.isInteger(frameCount) || frameCount < 3 ||
            !Number.isInteger(frame) || frame < 0 || frame >= frameCount) return false;
        const first = Math.floor((frameCount - 1) * 0.25);
        const last = Math.floor((frameCount - 1) * 0.75);
        return frame >= first && frame <= last;
    }

    function applyDamage(target, amount) {
        if (!target || target.isDead || target.canReceiveDamage === false) {
            return { applied: false, killed: false, hp: target ? target.hp : 0 };
        }
        const damage = Math.max(0, Number(amount) || 0);
        if (!damage) return { applied: false, killed: false, hp: target.hp };
        const before = Math.max(0, Number(target.hp) || 0);
        const preserveHp = target.debugNoHpLoss === true;
        target.hp = preserveHp ? before : Math.max(0, before - damage);
        target.hitFlashMs = Math.max(target.hitFlashMs || 0, HIT_FLASH_DURATION_MS);
        const killed = !preserveHp && target.hp <= 0;
        if (killed) {
            target.isDead = true;
            target.canReceiveDamage = false;
            if (target.state !== undefined) target.state = 'dead';
        }
        return preserveHp
            ? { applied: true, killed, hp: target.hp, damage: 0, hpPreserved: true }
            : { applied: true, killed, hp: target.hp, damage: before - target.hp };
    }

    return Object.freeze({
        HIT_FLASH_DURATION_MS,
        DIRECTIONS,
        getBodyHitbox,
        getMovementHitbox,
        createDirectionalAttackHitbox,
        intersects,
        gapBetween,
        isAttackFrameActive,
        applyDamage
    });
});
