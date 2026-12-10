(function attachBlackKnightGhostAI(root) {
    'use strict';

    const CARDINAL_DIRECTIONS = Object.freeze(['south', 'east', 'north', 'west']);
    const IDLE_DIRECTIONS = Object.freeze([
        'south', 'south-east', 'east', 'north-east',
        'north', 'north-west', 'west', 'south-west'
    ]);
    const PRESET = Object.freeze({
        id: 'floating-ghost',
        name: 'Потусторонний арбалетчик',
        aggressionMode: 'aggressive',
        detectionRadiusTiles: 9,
        maxHp: 30,
        moveSpeedFactor: 0.62,
        bodyWidthFactor: 0.48,
        bodyHeightFactor: 0.58,
        projectileDamage: 9,
        projectileSpeed: 430,
        projectileRangeTiles: 8.5,
        minimumAttackRangeTiles: 2.05,
        maximumAttackRangeTiles: 5.4,
        shotFrameMs: 82,
        shotFrameCount: 9,
        projectileReleaseFrame: 5,
        attackCooldownMs: 2250,
        teleportCooldownMinMs: 4800,
        teleportCooldownMaxMs: 6900,
        teleportNearRadiusTiles: 1.85,
        teleportBlockedSightMs: 950,
        vanishDurationMs: 190,
        appearDurationMs: 260,
        dissolveDurationMs: 820,
        hoverHeight: 13,
        hoverAmplitude: 3.4,
        hoverFrequency: 0.00185
    });

    let nextGhostId = 1;

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, Number(value) || 0));
    }

    function createRandom(seed) {
        let state = (Number(seed) || 0) >>> 0;
        if (!state) state = 0x6d2b79f5;
        return function random() {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function getRoomReplacementChance(monsterCount) {
        const count = Math.max(0, Math.floor(Number(monsterCount) || 0));
        if (count <= 0) return 0;
        if (count === 1) return 0.20;
        if (count === 2) return 0.30;
        if (count === 3) return 0.50;
        return 1;
    }

    function selectReplacementSpawns(spawns, seed) {
        if (!Array.isArray(spawns)) return [];
        const random = createRandom(seed);
        const rooms = new Map();
        for (const spawn of spawns) {
            const roomKey = String(spawn?.roomId ?? 'unassigned');
            if (!rooms.has(roomKey)) rooms.set(roomKey, []);
            rooms.get(roomKey).push(spawn);
        }

        const replacements = [];
        for (const roomSpawns of rooms.values()) {
            if (!roomSpawns.length ||
                random() >= getRoomReplacementChance(roomSpawns.length)) continue;
            const selected = roomSpawns[Math.floor(random() * roomSpawns.length)];
            replacements.push({ ...selected, monsterType: PRESET.id });
        }
        return replacements;
    }

    function createGhost(x, y, options = {}) {
        const tileSize = Number(options.tileSize) || 64;
        const playerMoveSpeed = Number(options.playerMoveSpeed) || 300;
        const random = createRandom(options.seed);
        const side = random() < 0.5 ? -1 : 1;
        return {
            id: PRESET.id + '-' + nextGhostId++,
            presetId: PRESET.id,
            name: PRESET.name,
            preset: PRESET,
            aggressionMode: PRESET.aggressionMode,
            provoked: false,
            x, y,
            width: tileSize,
            height: tileSize,
            spawnX: x,
            spawnY: y,
            moveSpeed: playerMoveSpeed * PRESET.moveSpeedFactor,
            detectionRadius: PRESET.detectionRadiusTiles * tileSize,
            targetMemoryMs: 2200,
            targetMemoryRemainingMs: 0,
            lastKnownTarget: null,
            hp: PRESET.maxHp,
            maxHp: PRESET.maxHp,
            canReceiveDamage: true,
            isDead: false,
            hitFlashMs: 0,
            direction: 'south',
            idleDirection: 'south',
            currentAnimation: 'idle',
            currentFrame: 0,
            animTime: 0,
            state: 'hover',
            vx: 0,
            vy: 0,
            floatTimeMs: random() * 6000,
            aimAxis: random() < 0.78 ? 'vertical' : 'horizontal',
            aimSign: side,
            targetX: null,
            targetY: null,
            blockedMs: 0,
            blockedSightMs: 0,
            teleportPhase: null,
            teleportPhaseRemainingMs: 0,
            teleportTarget: null,
            teleportAimAxis: null,
            teleportCooldownRemainingMs: 2600 + random() * 900,
            teleportTimerRemainingMs: PRESET.teleportCooldownMinMs +
                random() * (PRESET.teleportCooldownMaxMs - PRESET.teleportCooldownMinMs),
            attackCooldownRemainingMs: 650 + random() * 700,
            shotElapsedMs: 0,
            projectileSpawned: false,
            deathElapsedMs: 0,
            randomState: (Number(options.seed) || 0x9e3779b9) >>> 0,
            hitboxes: {
                body: {
                    width: tileSize * PRESET.bodyWidthFactor,
                    height: tileSize * PRESET.bodyHeightFactor
                },
                attack: {
                    range: tileSize * PRESET.maximumAttackRangeTiles,
                    crossWidth: tileSize * 0.12,
                    originAtCenter: true
                }
            },
            attackDamage: PRESET.projectileDamage,
            attackCooldownMs: PRESET.attackCooldownMs
        };
    }

    function createAnimationSet(manifest) {
        const character = manifest?.character;
        const sheet = manifest?.spritesheet;
        const cellWidth = Number(sheet?.cell_size?.width);
        const cellHeight = Number(sheet?.cell_size?.height);
        const columns = Number(sheet?.columns);
        const rows = sheet?.rows;
        if (!character?.size || !sheet?.path ||
            !Number.isInteger(cellWidth) || !Number.isInteger(cellHeight) ||
            !Number.isInteger(columns) || columns < 1 || !Array.isArray(rows) ||
            sheet.sheet_size?.width !== columns * cellWidth ||
            sheet.sheet_size?.height !== rows.length * cellHeight) {
            throw new Error('Floating Ghost atlas has unsupported dimensions.');
        }

        const idleRowIndex = rows.findIndex(row => row.type === 'rotations');
        const idleRow = rows[idleRowIndex];
        if (!idleRow || idleRow.frame_count !== 8 ||
            !Array.isArray(idleRow.directions) || idleRow.directions.length !== 8) {
            throw new Error('Floating Ghost atlas must contain eight idle rotations.');
        }
        const idleByDirection = {};
        IDLE_DIRECTIONS.forEach((direction, column) => {
            if (idleRow.directions[column] !== direction) {
                throw new Error('Floating Ghost idle order does not match ' + direction + '.');
            }
            idleByDirection[direction] = [{
                x: column * cellWidth,
                y: idleRowIndex * cellHeight,
                w: cellWidth,
                h: cellHeight
            }];
        });

        const shootByDirection = {};
        for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
            const row = rows[rowIndex];
            if (row.type !== 'animation') continue;
            if (!CARDINAL_DIRECTIONS.includes(row.direction) ||
                row.frame_count !== PRESET.shotFrameCount) {
                throw new Error('Floating Ghost has an invalid crossbow animation row.');
            }
            if (shootByDirection[row.direction]) {
                throw new Error('Duplicate Floating Ghost shooting direction: ' + row.direction);
            }
            shootByDirection[row.direction] = Array.from(
                { length: row.frame_count },
                (_, column) => ({
                    x: column * cellWidth,
                    y: rowIndex * cellHeight,
                    w: cellWidth,
                    h: cellHeight
                })
            );
        }
        for (const direction of CARDINAL_DIRECTIONS) {
            if (!shootByDirection[direction]) {
                throw new Error('Floating Ghost atlas is missing its ' + direction + ' shot.');
            }
        }

        return Object.freeze({
            cellWidth,
            cellHeight,
            artworkWidth: Number(character.size.width) || 64,
            artworkHeight: Number(character.size.height) || 64,
            idle: Object.freeze({ byDirection: Object.freeze(idleByDirection) }),
            shoot: Object.freeze({
                byDirection: Object.freeze(shootByDirection),
                length: PRESET.shotFrameCount,
                speed: PRESET.shotFrameMs,
                loop: false
            })
        });
    }

    function getFrame(ghost, animationSet) {
        if (!ghost || !animationSet) return null;
        const direction = CARDINAL_DIRECTIONS.includes(ghost.direction)
            ? ghost.direction
            : 'south';
        if (ghost.currentAnimation === 'shoot') {
            const frames = animationSet.shoot.byDirection[direction];
            return frames?.[clamp(ghost.currentFrame, 0, frames.length - 1)] || null;
        }
        const idleDirection = IDLE_DIRECTIONS.includes(ghost.idleDirection)
            ? ghost.idleDirection
            : direction;
        return animationSet.idle.byDirection[idleDirection]?.[0] ||
            animationSet.idle.byDirection.south[0];
    }

    function lineIsClear(grid, fromX, fromY, toX, toY, tileSize) {
        if (!Array.isArray(grid) || !grid.length) return false;
        const width = grid[0]?.length || 0;
        const height = grid.length;
        let x = Math.floor(fromX / tileSize);
        let y = Math.floor(fromY / tileSize);
        const endX = Math.floor(toX / tileSize);
        const endY = Math.floor(toY / tileSize);
        const dx = Math.abs(endX - x);
        const dy = Math.abs(endY - y);
        const sx = x < endX ? 1 : -1;
        const sy = y < endY ? 1 : -1;
        let error = dx - dy;
        while (!(x === endX && y === endY)) {
            const twice = error * 2;
            if (twice > -dy) { error -= dy; x += sx; }
            if (twice < dx) { error += dx; y += sy; }
            if (x === endX && y === endY) break;
            if (x < 0 || y < 0 || x >= width || y >= height || grid[y][x] !== 1) return false;
        }
        return true;
    }

    function isOpenPosition(grid, x, y, tileSize) {
        const cellX = Math.floor(x / tileSize);
        const cellY = Math.floor(y / tileSize);
        for (let offsetY = -1; offsetY <= 1; offsetY++) {
            for (let offsetX = -1; offsetX <= 1; offsetX++) {
                if (grid[cellY + offsetY]?.[cellX + offsetX] !== 1) return false;
            }
        }
        return true;
    }

    function nextRandom(ghost) {
        let state = (ghost.randomState + 0x6D2B79F5) >>> 0;
        ghost.randomState = state;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    }

    function chooseTeleportDestination(ghost, player, world) {
        const tileSize = world.tileSize;
        const playerX = player.x + player.width / 2;
        const playerY = player.y + player.height / 2;
        const currentX = ghost.x + ghost.width / 2;
        const currentY = ghost.y + ghost.height / 2;

        for (let attempt = 0; attempt < 24; attempt++) {
            const roll = nextRandom(ghost);
            let dx = 0;
            let dy = 0;
            let aimAxis = 'vertical';
            if (roll < 0.45) {
                dy = (nextRandom(ghost) < 0.5 ? -1 : 1) * (2.9 + nextRandom(ghost) * 0.8);
                dx = (nextRandom(ghost) - 0.5) * 0.18;
            } else if (roll < 0.80) {
                dx = (nextRandom(ghost) < 0.5 ? -1 : 1) * (0.75 + nextRandom(ghost) * 0.55);
                dy = (nextRandom(ghost) < 0.5 ? -1 : 1) * (2.7 + nextRandom(ghost) * 0.7);
            } else {
                aimAxis = 'horizontal';
                dx = (nextRandom(ghost) < 0.5 ? -1 : 1) * (3.0 + nextRandom(ghost) * 0.7);
                dy = (nextRandom(ghost) - 0.5) * 0.18;
            }
            const candidateX = playerX + dx * tileSize;
            const candidateY = playerY + dy * tileSize;
            const distance = Math.hypot(candidateX - playerX, candidateY - playerY);
            if (distance < tileSize * 2.2 || distance > tileSize * 4.7) continue;
            if (!isOpenPosition(world.grid, candidateX, candidateY, tileSize)) continue;
            if (Math.hypot(candidateX - currentX, candidateY - currentY) < tileSize * 1.4) continue;
            return {
                x: candidateX - ghost.width / 2,
                y: candidateY - ghost.height / 2,
                aimAxis,
                aimSign: aimAxis === 'vertical'
                    ? (dy >= 0 ? 1 : -1)
                    : (dx >= 0 ? 1 : -1)
            };
        }
        return null;
    }

    function beginTeleport(ghost, player, world) {
        const target = chooseTeleportDestination(ghost, player, world);
        if (!target) return false;
        ghost.teleportTarget = target;
        ghost.teleportAimAxis = target.aimAxis;
        ghost.teleportPhase = 'vanishing';
        ghost.teleportPhaseRemainingMs = PRESET.vanishDurationMs;
        ghost.currentAnimation = 'idle';
        ghost.currentFrame = 0;
        ghost.state = 'teleport';
        ghost.vx = 0;
        ghost.vy = 0;
        ghost.blockedMs = 0;
        ghost.blockedSightMs = 0;
        return true;
    }

    function getAimTarget(ghost, player, tileSize) {
        const playerX = player.x + player.width / 2;
        const playerY = player.y + player.height / 2;
        const centerX = ghost.x + ghost.width / 2;
        const centerY = ghost.y + ghost.height / 2;
        if (!ghost.aimAxis) {
            ghost.aimAxis = Math.abs(centerY - playerY) >= Math.abs(centerX - playerX) * 0.72
                ? 'vertical' : 'horizontal';
        }

        if (ghost.aimAxis === 'vertical') {
            const sign = Math.sign(centerY - playerY) || ghost.aimSign || 1;
            let distance = Math.abs(centerY - playerY) / tileSize;
            if (distance < 2.75) distance = 3.25;
            if (distance > 4.25) distance = 3.75;
            ghost.aimSign = sign;
            return { x: playerX, y: playerY + sign * distance * tileSize };
        }

        const sign = Math.sign(centerX - playerX) || ghost.aimSign || 1;
        let distance = Math.abs(centerX - playerX) / tileSize;
        if (distance < 2.75) distance = 3.25;
        if (distance > 4.25) distance = 3.75;
        ghost.aimSign = sign;
        return { x: playerX + sign * distance * tileSize, y: playerY };
    }

    function facePlayer(ghost, player) {
        const dx = player.x + player.width / 2 - (ghost.x + ghost.width / 2);
        const dy = player.y + player.height / 2 - (ghost.y + ghost.height / 2);
        if (ghost.aimAxis === 'vertical') {
            ghost.direction = dy >= 0 ? 'south' : 'north';
        } else {
            ghost.direction = dx >= 0 ? 'east' : 'west';
        }
        const angle = Math.atan2(dy, dx);
        const idleDirectionsByAngle = [
            'east', 'south-east', 'south', 'south-west',
            'west', 'north-west', 'north', 'north-east'
        ];
        ghost.idleDirection = idleDirectionsByAngle[
            (Math.round(angle / (Math.PI / 4)) + 8) % 8
        ];
    }

    function updateMovement(ghost, target, deltaMs, world) {
        const tileSize = world.tileSize;
        const centerX = ghost.x + ghost.width / 2;
        const centerY = ghost.y + ghost.height / 2;
        const dx = target.x - centerX;
        const dy = target.y - centerY;
        const distance = Math.hypot(dx, dy);
        const maxStep = ghost.moveSpeed * deltaMs / 1000;
        const desiredX = distance > 0.5 ? dx / distance * ghost.moveSpeed : 0;
        const desiredY = distance > 0.5 ? dy / distance * ghost.moveSpeed : 0;
        const smoothing = 1 - Math.exp(-deltaMs / 310);
        ghost.vx += (desiredX - ghost.vx) * smoothing;
        ghost.vy += (desiredY - ghost.vy) * smoothing;

        let moveX = ghost.vx * deltaMs / 1000;
        let moveY = ghost.vy * deltaMs / 1000;
        const moveLength = Math.hypot(moveX, moveY);
        if (moveLength > maxStep && moveLength > 0) {
            moveX *= maxStep / moveLength;
            moveY *= maxStep / moveLength;
        }
        if (Math.hypot(moveX, moveY) < 0.02) return false;

        const movement = world.collision?.moveWithWallSlide
            ? world.collision.moveWithWallSlide(
                ghost,
                { dx: moveX, dy: moveY },
                world.grid,
                {
                    tileSize,
                    epsilon: world.epsilon || 0.001,
                    upperWallSegments: world.upperWallSegments || []
                }
            )
            : { x: ghost.x + moveX, y: ghost.y + moveY };
        const actualX = movement.x - ghost.x;
        const actualY = movement.y - ghost.y;
        const moved = Math.hypot(actualX, actualY) > 0.05;
        ghost.x = movement.x;
        ghost.y = movement.y;
        if (!moved && Math.hypot(moveX, moveY) > 0.4) ghost.blockedMs += deltaMs;
        else ghost.blockedMs = Math.max(0, ghost.blockedMs - deltaMs * 1.5);
        return moved;
    }

    function beginDissolve(ghost) {
        if (!ghost || ghost.state === 'dissolving') return false;
        ghost.isDead = true;
        ghost.canReceiveDamage = false;
        ghost.state = 'dissolving';
        ghost.currentAnimation = 'idle';
        ghost.currentFrame = 0;
        ghost.deathElapsedMs = 0;
        ghost.teleportPhase = null;
        ghost.teleportTarget = null;
        ghost.vx = 0;
        ghost.vy = 0;
        return true;
    }

    function updateGhost(ghost, player, deltaMs, world) {
        if (!ghost) return { fireProjectile: false, dissolved: false, moved: false };
        const dt = clamp(deltaMs, 0, 100);
        if (ghost.state === 'dissolving' || ghost.isDead) {
            if (ghost.state !== 'dissolving') beginDissolve(ghost);
            ghost.deathElapsedMs += dt;
            return {
                fireProjectile: false,
                dissolved: ghost.deathElapsedMs >= PRESET.dissolveDurationMs,
                moved: false
            };
        }

        ghost.floatTimeMs += dt;
        ghost.attackCooldownRemainingMs = Math.max(0, ghost.attackCooldownRemainingMs - dt);
        ghost.teleportCooldownRemainingMs = Math.max(0, ghost.teleportCooldownRemainingMs - dt);
        ghost.teleportTimerRemainingMs = Math.max(0, ghost.teleportTimerRemainingMs - dt);

        if (ghost.teleportPhase) {
            ghost.teleportPhaseRemainingMs -= dt;
            if (ghost.teleportPhaseRemainingMs <= 0 && ghost.teleportPhase === 'vanishing') {
                const destination = ghost.teleportTarget;
                ghost.x = destination.x;
                ghost.y = destination.y;
                ghost.aimAxis = ghost.teleportAimAxis;
                ghost.aimSign = destination.aimSign;
                ghost.teleportPhase = 'appearing';
                ghost.teleportPhaseRemainingMs = PRESET.appearDurationMs;
                facePlayer(ghost, player);
            } else if (ghost.teleportPhaseRemainingMs <= 0) {
                ghost.teleportPhase = null;
                ghost.teleportTarget = null;
                ghost.teleportCooldownRemainingMs = 3400;
                ghost.teleportTimerRemainingMs = PRESET.teleportCooldownMinMs +
                    nextRandom(ghost) * (PRESET.teleportCooldownMaxMs - PRESET.teleportCooldownMinMs);
                ghost.state = 'hover';
            }
            return { fireProjectile: false, dissolved: false, moved: false, teleported: ghost.teleportPhase === 'appearing' };
        }

        if (ghost.state === 'shooting') {
            ghost.shotElapsedMs += dt;
            ghost.currentFrame = Math.min(
                PRESET.shotFrameCount - 1,
                Math.floor(ghost.shotElapsedMs / PRESET.shotFrameMs)
            );
            let fireProjectile = false;
            if (!ghost.projectileSpawned && ghost.currentFrame >= PRESET.projectileReleaseFrame) {
                ghost.projectileSpawned = true;
                fireProjectile = true;
            }
            if (ghost.shotElapsedMs >= PRESET.shotFrameCount * PRESET.shotFrameMs) {
                ghost.state = 'hover';
                ghost.currentAnimation = 'idle';
                ghost.currentFrame = 0;
                ghost.shotElapsedMs = 0;
                ghost.attackCooldownRemainingMs = PRESET.attackCooldownMs + nextRandom(ghost) * 350;
            }
            return { fireProjectile, dissolved: false, moved: false };
        }

        const playerX = player.x + player.width / 2;
        const playerY = player.y + player.height / 2;
        const centerX = ghost.x + ghost.width / 2;
        const centerY = ghost.y + ghost.height / 2;
        const distance = Math.hypot(playerX - centerX, playerY - centerY);
        const visible = lineIsClear(world.grid, centerX, centerY, playerX, playerY, world.tileSize);
        const visibleInRange = visible && distance <= ghost.detectionRadius;
        if (visibleInRange) {
            ghost.lastKnownTarget = { x: playerX, y: playerY };
            ghost.targetMemoryRemainingMs = ghost.targetMemoryMs;
            ghost.blockedSightMs = Math.max(0, ghost.blockedSightMs - dt * 2);
        } else {
            ghost.targetMemoryRemainingMs = Math.max(0, ghost.targetMemoryRemainingMs - dt);
            ghost.blockedSightMs += dt;
        }

        const shouldTeleport = (ghost.targetMemoryRemainingMs > 0 &&
            (distance < PRESET.teleportNearRadiusTiles * world.tileSize ||
                ghost.blockedSightMs >= PRESET.teleportBlockedSightMs)) ||
            (ghost.teleportTimerRemainingMs <= 0 && ghost.teleportCooldownRemainingMs <= 0 &&
                ghost.targetMemoryRemainingMs > 0);
        if (shouldTeleport && ghost.teleportCooldownRemainingMs <= 0) {
            if (beginTeleport(ghost, player, world)) {
                ghost.teleportCooldownRemainingMs = 4200;
                return { fireProjectile: false, dissolved: false, moved: false, teleportStarted: true };
            }
        }

        const canReact = visibleInRange || ghost.provoked || ghost.targetMemoryRemainingMs > 0;
        if (!canReact) {
            ghost.state = 'hover';
            ghost.currentAnimation = 'idle';
            ghost.currentFrame = 0;
            ghost.vx *= Math.exp(-dt / 260);
            ghost.vy *= Math.exp(-dt / 260);
            return { fireProjectile: false, dissolved: false, moved: false };
        }
        const tracked = ghost.lastKnownTarget || { x: playerX, y: playerY };
        const targetPlayer = {
            x: tracked.x - player.width / 2,
            y: tracked.y - player.height / 2,
            width: player.width,
            height: player.height
        };
        const target = getAimTarget(ghost, targetPlayer, world.tileSize);
        ghost.targetX = target.x - ghost.width / 2;
        ghost.targetY = target.y - ghost.height / 2;
        facePlayer(ghost, targetPlayer);
        const moved = updateMovement(ghost, target, dt, world);
        const targetCenterX = targetPlayer.x + targetPlayer.width / 2;
        const targetCenterY = targetPlayer.y + targetPlayer.height / 2;
        const aligned = ghost.aimAxis === 'vertical'
            ? Math.abs((ghost.x + ghost.width / 2) - targetCenterX) <= world.tileSize * 0.18
            : Math.abs((ghost.y + ghost.height / 2) - targetCenterY) <= world.tileSize * 0.18;
        const range = ghost.aimAxis === 'vertical'
            ? Math.abs((ghost.y + ghost.height / 2) - targetCenterY)
            : Math.abs((ghost.x + ghost.width / 2) - targetCenterX);
        const canShoot = visibleInRange && aligned &&
            range >= PRESET.minimumAttackRangeTiles * world.tileSize &&
            range <= PRESET.maximumAttackRangeTiles * world.tileSize &&
            lineIsClear(world.grid, ghost.x + ghost.width / 2, ghost.y + ghost.height / 2,
                playerX, playerY, world.tileSize);
        if (canShoot && ghost.attackCooldownRemainingMs <= 0) {
            ghost.state = 'shooting';
            ghost.currentAnimation = 'shoot';
            ghost.currentFrame = 0;
            ghost.shotElapsedMs = 0;
            ghost.projectileSpawned = false;
            ghost.attackCooldownRemainingMs = PRESET.attackCooldownMs;
            ghost.vx = 0;
            ghost.vy = 0;
        }
        return { fireProjectile: false, dissolved: false, moved };
    }

    function getVisualOpacity(ghost) {
        if (!ghost) return 0;
        if (ghost.state === 'dissolving') {
            return clamp(1 - ghost.deathElapsedMs / PRESET.dissolveDurationMs, 0, 1);
        }
        if (ghost.teleportPhase === 'vanishing') {
            return clamp(ghost.teleportPhaseRemainingMs / PRESET.vanishDurationMs, 0, 1);
        }
        if (ghost.teleportPhase === 'appearing') {
            return clamp(1 - ghost.teleportPhaseRemainingMs / PRESET.appearDurationMs, 0, 1);
        }
        return 1;
    }

    function getHoverOffset(ghost) {
        if (!ghost) return 0;
        return PRESET.hoverHeight + Math.sin(ghost.floatTimeMs * PRESET.hoverFrequency) * PRESET.hoverAmplitude;
    }

    function interruptOnHit(ghost, attacker = null) {
        if (!ghost || ghost.isDead) return false;
        ghost.provoked = true;
        if (attacker && Number.isFinite(attacker.x) && Number.isFinite(attacker.y)) {
            ghost.lastKnownTarget = {
                x: attacker.x + (Number(attacker.width) || 0) / 2,
                y: attacker.y + (Number(attacker.height) || 0) / 2
            };
            ghost.targetMemoryRemainingMs = ghost.targetMemoryMs;
        }
        ghost.state = 'hover';
        ghost.currentAnimation = 'idle';
        ghost.currentFrame = 0;
        ghost.shotElapsedMs = 0;
        ghost.projectileSpawned = false;
        ghost.attackCooldownRemainingMs = Math.max(ghost.attackCooldownRemainingMs, 650);
        return true;
    }

    const api = Object.freeze({
        PRESET,
        CARDINAL_DIRECTIONS,
        IDLE_DIRECTIONS,
        createRandom,
        getRoomReplacementChance,
        selectReplacementSpawns,
        createGhost,
        createAnimationSet,
        getFrame,
        lineIsClear,
        chooseTeleportDestination,
        updateGhost,
        beginDissolve,
        getVisualOpacity,
        getHoverOffset,
        interruptOnHit
    });
    root.BlackKnightGhostAI = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);