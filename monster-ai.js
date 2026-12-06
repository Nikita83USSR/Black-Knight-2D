(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.BlackKnightMonsterAI = api;
})(globalThis, function () {
    'use strict';

    const PRESETS = Object.freeze({
        ashenWarden: Object.freeze({
            id: 'ashen-warden',
            name: 'Пепельный страж',
            aggressionMode: 'aggressive',
            detectionRadiusTiles: 5,
            viewAngle: 150,
            requiresLineOfSight: true,
            reactionDelayMs: 300,
            targetMemoryMs: 2500,
            leashRadiusTiles: 8,
            patrolRadiusTiles: 0,
            moveSpeedFactor: 0.75,
            maxHp: 40,
            attackRangeTiles: 0.475,
            attackApproachRangeTiles: 0.95,
            attackDamage: 10,
            attackCooldownMs: 1500,
            attackWindupMs: 450,
            attackActiveMs: 160,
            attackRecoveryMs: 550,
            bodyWidthFactor: 0.54,
            bodyHeightFactor: 0.7,
            attackWidthFactor: 0.72
        })
    });

    let nextMonsterId = 1;

    function createMonster(presetId, x, y, options) {
        const preset = PRESETS[presetId];
        if (!preset) throw new Error('Unknown monster preset: ' + presetId);
        const settings = options || {};
        const tileSize = Number(settings.tileSize) || 64;
        const playerMoveSpeed = Number(settings.playerMoveSpeed) || 300;
        return {
            id: preset.id + '-' + nextMonsterId++,
            presetId,
            name: preset.name,
            aggressionMode: preset.aggressionMode,
            provoked: false,
            x, y,
            width: tileSize,
            height: tileSize,
            spawnX: x,
            spawnY: y,
            moveSpeed: playerMoveSpeed * preset.moveSpeedFactor,
            hp: preset.maxHp,
            maxHp: preset.maxHp,
            canReceiveDamage: true,
            isDead: false,
            hitFlashMs: 0,
            hitStunRemainingMs: 0,
            hitKnockbackX: 0,
            hitKnockbackY: 0,
            direction: 'south',
            currentAnimation: 'idle',
            state: 'idle',
            stateTimerMs: 0,
            attackPhase: null,
            attackTimerMs: 0,
            attackCooldownRemainingMs: 0,
            attackHasHit: false,
            attackSerial: 0,
            lastKnownTarget: null,
            targetMemoryRemainingMs: 0,
            leashReturning: false,
            homeDirection: 'south',
            idleScanIndex: 0,
            idleScanRemainingMs: 650,
            repositionTarget: null,
            repositionTargetCellKey: '',
            repositionRefreshMs: 0,
            path: [],
            pathIndex: 0,
            pathRefreshMs: 0,
            pathTargetKey: '',
            preset,
            detectionRadius: preset.detectionRadiusTiles * tileSize,
            leashRadius: preset.leashRadiusTiles * tileSize,
            attackRange: preset.attackRangeTiles * tileSize,
            attackApproachRange: (preset.attackApproachRangeTiles ?? preset.attackRangeTiles) * tileSize,
            reactionDelayMs: preset.reactionDelayMs,
            targetMemoryMs: preset.targetMemoryMs,
            attackDamage: preset.attackDamage,
            attackCooldownMs: preset.attackCooldownMs,
            attackWindupMs: preset.attackWindupMs,
            attackActiveMs: preset.attackActiveMs,
            attackRecoveryMs: preset.attackRecoveryMs,
            hitboxes: {
                body: {
                    width: tileSize * preset.bodyWidthFactor,
                    height: tileSize * preset.bodyHeightFactor
                },
                attack: {
                    range: tileSize * preset.attackRangeTiles,
                    crossWidth: tileSize * preset.attackWidthFactor,
                    originAtCenter: true
                }
            }
        };
    }

    function cellOf(value, tileSize) {
        return Math.floor(value / tileSize);
    }

    function hasLineOfSight(grid, fromX, fromY, toX, toY) {
        if (!Array.isArray(grid) || !grid.length) return false;
        const height = grid.length;
        const width = grid[0].length;
        let x = fromX;
        let y = fromY;
        const dx = Math.abs(toX - fromX);
        const dy = Math.abs(toY - fromY);
        const sx = fromX < toX ? 1 : -1;
        const sy = fromY < toY ? 1 : -1;
        let error = dx - dy;

        while (!(x === toX && y === toY)) {
            const twice = error * 2;
            if (twice > -dy) {
                error -= dy;
                x += sx;
            }
            if (twice < dx) {
                error += dx;
                y += sy;
            }
            if (x === toX && y === toY) break;
            if (x < 0 || y < 0 || x >= width || y >= height || grid[y][x] !== 1) {
                return false;
            }
        }
        return true;
    }

    function isPlayerVisible(monster, player, grid, tileSize) {
        const mx = monster.x + monster.width / 2;
        const my = monster.y + monster.height / 2;
        const px = player.x + player.width / 2;
        const py = player.y + player.height / 2;
        const dx = px - mx;
        const dy = py - my;
        const distance = Math.hypot(dx, dy);
        if (distance > monster.detectionRadius) return false;
        if (distance > 0.001) {
            const direction = {
                north: { x: 0, y: -1 },
                south: { x: 0, y: 1 },
                west: { x: -1, y: 0 },
                east: { x: 1, y: 0 }
            }[monster.direction] || { x: 0, y: 1 };
            const dot = (direction.x * dx + direction.y * dy) / distance;
            const halfAngle = (monster.preset.viewAngle * Math.PI / 180) / 2;
            if (dot < Math.cos(halfAngle)) return false;
        }
        if (monster.preset.requiresLineOfSight) {
            return hasLineOfSight(
                grid,
                cellOf(mx, tileSize),
                cellOf(my, tileSize),
                cellOf(px, tileSize),
                cellOf(py, tileSize)
            );
        }
        return true;
    }

    function findPath(grid, startX, startY, targetX, targetY) {
        if (!Array.isArray(grid) || !grid.length) return [];
        const height = grid.length;
        const width = grid[0].length;
        const valid = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
        if (!valid(startX, startY) || !valid(targetX, targetY) ||
            grid[startY][startX] !== 1 || grid[targetY][targetX] !== 1) return [];

        const total = width * height;
        const previous = new Int32Array(total);
        previous.fill(-1);
        const start = startY * width + startX;
        const target = targetY * width + targetX;
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        previous[start] = start;
        const offsets = [[0, -1], [1, 0], [0, 1], [-1, 0]];

        while (head < tail && previous[target] === -1) {
            const current = queue[head++];
            const cx = current % width;
            const cy = Math.floor(current / width);
            for (const offset of offsets) {
                const nx = cx + offset[0];
                const ny = cy + offset[1];
                if (!valid(nx, ny) || grid[ny][nx] !== 1) continue;
                const next = ny * width + nx;
                if (previous[next] !== -1) continue;
                previous[next] = current;
                queue[tail++] = next;
                if (next === target) break;
            }
        }
        if (previous[target] === -1) return [];
        const path = [];
        let cursor = target;
        while (cursor !== start) {
            path.push({ x: cursor % width, y: Math.floor(cursor / width) });
            cursor = previous[cursor];
        }
        path.push({ x: startX, y: startY });
        path.reverse();
        return path;
    }

    function faceTarget(monster, x, y) {
        const dx = x - (monster.x + monster.width / 2);
        const dy = y - (monster.y + monster.height / 2);
        if (Math.abs(dx) > Math.abs(dy)) monster.direction = dx >= 0 ? 'east' : 'west';
        else if (Math.abs(dx) + Math.abs(dy) > 0.001) monster.direction = dy >= 0 ? 'south' : 'north';
    }

    function distanceToBody(monster, player, combat) {
        return combat.gapBetween(combat.getBodyHitbox(monster), combat.getBodyHitbox(player));
    }

    const IDLE_SCAN_DIRECTIONS = Object.freeze(['south', 'west', 'north', 'east']);

    function getCurrentAttackDirection(monster, player, combat) {
        const attackerBody = combat.getBodyHitbox(monster);
        const targetBody = combat.getBodyHitbox(player);
        const dx = targetBody.x + targetBody.width / 2 -
            (attackerBody.x + attackerBody.width / 2);
        const dy = targetBody.y + targetBody.height / 2 -
            (attackerBody.y + attackerBody.height / 2);
        const horizontal = dx >= 0 ? 'east' : 'west';
        const vertical = dy >= 0 ? 'south' : 'north';
        const directions = Math.abs(dx) >= Math.abs(dy)
            ? [horizontal, vertical]
            : [vertical, horizontal];
        for (const direction of directions) {
            const hitbox = combat.createDirectionalAttackHitbox(
                monster, direction, monster.hitboxes.attack
            );
            if (combat.intersects(hitbox, targetBody)) return direction;
        }
        return null;
    }

    function findAttackPosition(monster, player, world) {
        const combat = world.combat;
        const currentDirection = getCurrentAttackDirection(monster, player, combat);
        if (currentDirection) {
            return {
                x: monster.x,
                y: monster.y,
                direction: currentDirection,
                currentPosition: true,
                pathLength: 0
            };
        }

        const tileSize = world.tileSize;
        const monsterCellX = cellOf(monster.x + monster.width / 2, tileSize);
        const monsterCellY = cellOf(monster.y + monster.height / 2, tileSize);
        const targetBody = combat.getBodyHitbox(player);
        const targetCenterX = targetBody.x + targetBody.width / 2;
        const targetCenterY = targetBody.y + targetBody.height / 2;
        const attackRange = monster.hitboxes.attack.range;
        const contactEpsilon = 0.5;
        const candidates = [
            {
                direction: 'east',
                centerX: targetBody.x - attackRange + contactEpsilon,
                centerY: targetCenterY
            },
            {
                direction: 'west',
                centerX: targetBody.x + targetBody.width + attackRange - contactEpsilon,
                centerY: targetCenterY
            },
            {
                direction: 'south',
                centerX: targetCenterX,
                centerY: targetBody.y - attackRange + contactEpsilon
            },
            {
                direction: 'north',
                centerX: targetCenterX,
                centerY: targetBody.y + targetBody.height + attackRange - contactEpsilon
            }
        ];

        const reachablePositions = [];
        for (const position of candidates) {
            const candidate = {
                ...monster,
                x: position.centerX - monster.width / 2,
                y: position.centerY - monster.height / 2,
                direction: position.direction
            };
            const candidateCellX = cellOf(candidate.x + candidate.width / 2, tileSize);
            const candidateCellY = cellOf(candidate.y + candidate.height / 2, tileSize);
            if (!world.grid[candidateCellY] ||
                world.grid[candidateCellY][candidateCellX] !== 1) continue;

            // The short attack may require the movement bounds to overlap slightly,
            // but the actual damage bodies must remain separate.
            if (combat.intersects(combat.getBodyHitbox(candidate), targetBody)) continue;

            const attackHitbox = combat.createDirectionalAttackHitbox(
                candidate, candidate.direction, candidate.hitboxes.attack
            );
            if (!combat.intersects(attackHitbox, targetBody)) continue;

            const path = findPath(
                world.grid, monsterCellX, monsterCellY, candidateCellX, candidateCellY
            );
            if (!path.length) continue;
            reachablePositions.push({
                x: candidate.x,
                y: candidate.y,
                direction: candidate.direction,
                currentPosition: false,
                pathLength: path.length
            });
        }

        reachablePositions.sort((a, b) => a.pathLength - b.pathLength);
        return reachablePositions[0] || null;
    }

    function beginMonsterAttack(monster, direction) {
        monster.direction = direction;
        monster.state = 'attack';
        monster.attackPhase = 'windup';
        monster.attackTimerMs = monster.attackWindupMs;
        monster.attackCooldownRemainingMs = monster.attackCooldownMs;
        monster.attackHasHit = false;
        monster.attackSerial++;
        monster.repositionTarget = null;
        monster.repositionTargetCellKey = '';
    }

    function scanWhileIdle(monster, dt) {
        if (monster.aggressionMode !== 'aggressive' && !monster.provoked) return;
        monster.idleScanRemainingMs -= dt;
        if (monster.idleScanRemainingMs > 0) return;
        monster.idleScanIndex = (monster.idleScanIndex + 1) % IDLE_SCAN_DIRECTIONS.length;
        monster.direction = IDLE_SCAN_DIRECTIONS[monster.idleScanIndex];
        monster.idleScanRemainingMs = 650;
    }

    function moveTowards(monster, targetX, targetY, dt, world) {
        const tileSize = world.tileSize;
        const currentCellX = cellOf(monster.x + monster.width / 2, tileSize);
        const currentCellY = cellOf(monster.y + monster.height / 2, tileSize);
        const targetCellX = cellOf(targetX, tileSize);
        const targetCellY = cellOf(targetY, tileSize);
        const targetKey = targetCellX + ':' + targetCellY;
        monster.pathRefreshMs -= dt;

        if (monster.pathRefreshMs <= 0 || monster.pathTargetKey !== targetKey ||
            !monster.path.length) {
            monster.path = findPath(
                world.grid, currentCellX, currentCellY, targetCellX, targetCellY
            );
            monster.pathIndex = Math.min(1, Math.max(0, monster.path.length - 1));
            monster.pathTargetKey = targetKey;
            monster.pathRefreshMs = 350;
        }

        let waypointX = targetX;
        let waypointY = targetY;
        if (monster.path.length > 1 && monster.pathIndex < monster.path.length) {
            const waypoint = monster.path[monster.pathIndex];
            waypointX = (waypoint.x + 0.5) * tileSize;
            waypointY = (waypoint.y + 0.5) * tileSize;
            const cx = monster.x + monster.width / 2;
            const cy = monster.y + monster.height / 2;
            if (Math.hypot(waypointX - cx, waypointY - cy) < tileSize * 0.18 &&
                monster.pathIndex < monster.path.length - 1) {
                monster.pathIndex++;
                const next = monster.path[monster.pathIndex];
                waypointX = (next.x + 0.5) * tileSize;
                waypointY = (next.y + 0.5) * tileSize;
            }
            if (monster.pathIndex >= monster.path.length - 1 &&
                currentCellX === targetCellX && currentCellY === targetCellY) {
                waypointX = targetX;
                waypointY = targetY;
            }
        }

        const centerX = monster.x + monster.width / 2;
        const centerY = monster.y + monster.height / 2;
        let dx = waypointX - centerX;
        let dy = waypointY - centerY;
        const distance = Math.hypot(dx, dy);
        if (distance < 0.5) return false;
        faceTarget(monster, waypointX, waypointY);
        const step = Math.min(distance, monster.moveSpeed * dt / 1000);
        dx = dx / distance * step;
        dy = dy / distance * step;
        let movement;
        if (world.collision && typeof world.collision.moveWithWallSlide === 'function') {
            movement = world.collision.moveWithWallSlide(
                monster,
                { dx, dy },
                world.grid,
                {
                    tileSize,
                    epsilon: world.epsilon || 0.001,
                    upperWallSegments: world.upperWallSegments || []
                }
            );
        } else {
            movement = { x: monster.x + dx, y: monster.y + dy };
        }
        const moved = Math.hypot(movement.x - monster.x, movement.y - monster.y) > 0.001;
        monster.x = movement.x;
        monster.y = movement.y;
        if (!moved) monster.pathRefreshMs = 0;
        return moved;
    }

    const HIT_STUN_DURATION_MS = 300;
    const HIT_KNOCKBACK_SPEED = 155;
    const HIT_KNOCKBACK_DRAG = 5;

    function applyHitStun(monster, attacker) {
        if (!monster || monster.isDead) return false;

        // Preserve the normal aggro / target-memory response, then interrupt
        // every active attack phase before the next combat frame is resolved.
        provoke(monster, attacker);
        const monsterCenterX = monster.x + monster.width / 2;
        const monsterCenterY = monster.y + monster.height / 2;
        const attackerCenterX = attacker
            ? attacker.x + (Number(attacker.width) || 0) / 2
            : monsterCenterX;
        const attackerCenterY = attacker
            ? attacker.y + (Number(attacker.height) || 0) / 2
            : monsterCenterY;
        let awayX = monsterCenterX - attackerCenterX;
        let awayY = monsterCenterY - attackerCenterY;
        let length = Math.hypot(awayX, awayY);

        if (length < 0.001) {
            const fallback = {
                north: { x: 0, y: 1 },
                south: { x: 0, y: -1 },
                east: { x: -1, y: 0 },
                west: { x: 1, y: 0 }
            }[monster.direction] || { x: 0, y: 1 };
            awayX = fallback.x;
            awayY = fallback.y;
            length = 1;
        }

        monster.hitKnockbackX = awayX / length * HIT_KNOCKBACK_SPEED;
        monster.hitKnockbackY = awayY / length * HIT_KNOCKBACK_SPEED;
        monster.hitStunRemainingMs = HIT_STUN_DURATION_MS;
        monster.attackPhase = null;
        monster.attackTimerMs = 0;
        monster.attackHasHit = false;
        monster.repositionTarget = null;
        monster.repositionTargetCellKey = '';
        monster.pathRefreshMs = 0;
        monster.state = 'hitstun';
        monster.currentAnimation = 'idle';
        return true;
    }

    function moveDuringHitStun(monster, deltaMs, world) {
        const elapsedMs = Math.min(deltaMs, monster.hitStunRemainingMs);
        const seconds = elapsedMs / 1000;
        const damping = Math.exp(-HIT_KNOCKBACK_DRAG * seconds);
        const scale = (1 - damping) / HIT_KNOCKBACK_DRAG;
        const dx = monster.hitKnockbackX * scale;
        const dy = monster.hitKnockbackY * scale;
        let movement = { x: monster.x + dx, y: monster.y + dy };

        if (world.collision && typeof world.collision.moveWithWallSlide === 'function') {
            movement = world.collision.moveWithWallSlide(
                monster, { dx, dy }, world.grid, {
                    tileSize: world.tileSize,
                    epsilon: world.epsilon || 0.001,
                    upperWallSegments: world.upperWallSegments || []
                }
            );
        }

        const moved = Math.hypot(movement.x - monster.x, movement.y - monster.y) > 0.001;
        monster.x = movement.x;
        monster.y = movement.y;
        monster.hitKnockbackX *= damping;
        monster.hitKnockbackY *= damping;
        monster.hitStunRemainingMs = Math.max(0, monster.hitStunRemainingMs - deltaMs);

        if (monster.hitStunRemainingMs <= 0) {
            monster.hitKnockbackX = 0;
            monster.hitKnockbackY = 0;
            monster.state = 'chase';
            monster.pathRefreshMs = 0;
            monster.currentAnimation = 'idle';
        }
        return moved;
    }

    function updateMonster(monster, player, deltaMs, world) {
        if (!monster) {
            return { seesPlayer: false, attackHitbox: null, moved: false };
        }
        if (monster.isDead) {
            monster.currentAnimation = 'death';
            monster.attackPhase = null;
            return { seesPlayer: false, attackHitbox: null, moved: false };
        }
        const dt = Math.max(0, Math.min(100, Number(deltaMs) || 0));
        const combat = world.combat;
        monster.attackCooldownRemainingMs = Math.max(
            0, monster.attackCooldownRemainingMs - dt
        );
        if (monster.hitFlashMs > 0) monster.hitFlashMs = Math.max(0, monster.hitFlashMs - dt);

        // Hit-stun suppresses AI decisions and active hitboxes for the full 300 ms.
        if (monster.hitStunRemainingMs > 0) {
            const moved = moveDuringHitStun(monster, dt, world);
            return { seesPlayer: false, attackHitbox: null, moved, hitStunned: true };
        }

        const playerX = player.x + player.width / 2;
        const playerY = player.y + player.height / 2;
        const seesPlayer = isPlayerVisible(monster, player, world.grid, world.tileSize);
        const hostile = monster.aggressionMode === 'aggressive' || monster.provoked;
        if (seesPlayer && hostile) {
            monster.lastKnownTarget = { x: playerX, y: playerY };
            monster.targetMemoryRemainingMs = monster.targetMemoryMs;
        } else {
            monster.targetMemoryRemainingMs = Math.max(0, monster.targetMemoryRemainingMs - dt);
        }

        if (!hostile && monster.state !== 'dead') {
            monster.state = 'idle';
            monster.currentAnimation = 'idle';
            return { seesPlayer, attackHitbox: null, moved: false };
        }

        const leashDistance = Math.hypot(
            (monster.x + monster.width / 2) - (monster.spawnX + monster.width / 2),
            (monster.y + monster.height / 2) - (monster.spawnY + monster.height / 2)
        );
        if (monster.state !== 'attack' && monster.state !== 'return' &&
            leashDistance > monster.leashRadius) {
            monster.state = 'return';
            monster.leashReturning = true;
            monster.attackPhase = null;
            monster.pathRefreshMs = 0;
        }

        let moved = false;
        if (monster.state === 'idle') {
            if (seesPlayer) {
                faceTarget(monster, playerX, playerY);
                monster.state = 'alert';
                monster.stateTimerMs = 0;
            } else {
                scanWhileIdle(monster, dt);
            }
        } else if (monster.state === 'alert') {
            if (seesPlayer) faceTarget(monster, playerX, playerY);
            monster.stateTimerMs += dt;
            if (monster.stateTimerMs >= monster.reactionDelayMs) {
                monster.state = 'chase';
                monster.pathRefreshMs = 0;
            }
        } else if (monster.state === 'chase') {
            if (seesPlayer) {
                faceTarget(monster, playerX, playerY);
                const gap = distanceToBody(monster, player, combat);
                if (gap <= monster.attackApproachRange) {
                    const attackPosition = findAttackPosition(monster, player, world);
                    if (attackPosition?.currentPosition) {
                        monster.direction = attackPosition.direction;
                        if (monster.attackCooldownRemainingMs <= 0) {
                            beginMonsterAttack(monster, attackPosition.direction);
                        }
                    } else if (attackPosition) {
                        monster.state = 'reposition';
                        monster.repositionTarget = attackPosition;
                        monster.repositionTargetCellKey =
                            cellOf(playerX, world.tileSize) + ':' +
                            cellOf(playerY, world.tileSize);
                        monster.repositionRefreshMs = 350;
                        monster.pathRefreshMs = 0;
                        moved = moveTowards(
                            monster,
                            attackPosition.x + monster.width / 2,
                            attackPosition.y + monster.height / 2,
                            dt,
                            world
                        );
                    } else {
                        moved = moveTowards(monster, playerX, playerY, dt, world);
                    }
                } else {
                    moved = moveTowards(monster, playerX, playerY, dt, world);
                }
            } else if (monster.targetMemoryRemainingMs > 0 && monster.lastKnownTarget) {
                monster.state = 'search';
                monster.pathRefreshMs = 0;
            } else {
                monster.state = 'return';
                monster.pathRefreshMs = 0;
            }
        } else if (monster.state === 'reposition') {
            if (!seesPlayer) {
                monster.repositionTarget = null;
                if (monster.targetMemoryRemainingMs > 0 && monster.lastKnownTarget) {
                    monster.state = 'search';
                } else {
                    monster.state = 'return';
                }
                monster.pathRefreshMs = 0;
            } else {
                const currentDirection = getCurrentAttackDirection(monster, player, combat);
                if (currentDirection) {
                    monster.direction = currentDirection;
                    monster.repositionTarget = null;
                    monster.state = 'chase';
                    if (monster.attackCooldownRemainingMs <= 0) {
                        beginMonsterAttack(monster, currentDirection);
                    }
                } else {
                    const targetCellKey = cellOf(playerX, world.tileSize) + ':' +
                        cellOf(playerY, world.tileSize);
                    monster.repositionRefreshMs -= dt;
                    if (!monster.repositionTarget ||
                        monster.repositionTargetCellKey !== targetCellKey ||
                        monster.repositionRefreshMs <= 0) {
                        const nextPosition = findAttackPosition(monster, player, world);
                        monster.repositionTargetCellKey = targetCellKey;
                        monster.repositionRefreshMs = 350;
                        monster.repositionTarget = nextPosition && !nextPosition.currentPosition
                            ? nextPosition
                            : null;
                    }

                    if (monster.repositionTarget) {
                        const target = monster.repositionTarget;
                        const targetCenterX = target.x + monster.width / 2;
                        const targetCenterY = target.y + monster.height / 2;
                        const remaining = Math.hypot(
                            targetCenterX - (monster.x + monster.width / 2),
                            targetCenterY - (monster.y + monster.height / 2)
                        );
                        if (remaining <= world.tileSize * 0.18) {
                            monster.direction = target.direction;
                        }
                        moved = moveTowards(monster, targetCenterX, targetCenterY, dt, world);
                    } else {
                        monster.state = 'chase';
                        moved = moveTowards(monster, playerX, playerY, dt, world);
                    }
                }
            }
        } else if (monster.state === 'search') {
            if (seesPlayer) {
                monster.state = 'chase';
            } else if (monster.lastKnownTarget &&
                monster.targetMemoryRemainingMs > 0) {
                moved = moveTowards(
                    monster,
                    monster.lastKnownTarget.x,
                    monster.lastKnownTarget.y,
                    dt,
                    world
                );
                const remaining = Math.hypot(
                    monster.lastKnownTarget.x - (monster.x + monster.width / 2),
                    monster.lastKnownTarget.y - (monster.y + monster.height / 2)
                );
                if (remaining < world.tileSize * 0.2) {
                    monster.targetMemoryRemainingMs = 0;
                    monster.state = 'return';
                    monster.pathRefreshMs = 0;
                }
            } else {
                monster.state = 'return';
                monster.pathRefreshMs = 0;
            }
        } else if (monster.state === 'return') {
            const homeX = monster.spawnX + monster.width / 2;
            const homeY = monster.spawnY + monster.height / 2;
            if (seesPlayer && !monster.leashReturning) {
                faceTarget(monster, playerX, playerY);
                monster.state = 'alert';
                monster.stateTimerMs = 0;
            } else if (Math.hypot(homeX - (monster.x + monster.width / 2),
                homeY - (monster.y + monster.height / 2)) < world.tileSize * 0.18) {
                monster.x = monster.spawnX;
                monster.y = monster.spawnY;
                monster.state = 'idle';
                monster.leashReturning = false;
                monster.lastKnownTarget = null;
                monster.repositionTarget = null;
                monster.direction = monster.homeDirection || 'south';
                const homeScanIndex = IDLE_SCAN_DIRECTIONS.indexOf(monster.direction);
                monster.idleScanIndex = homeScanIndex >= 0 ? homeScanIndex : 0;
                monster.idleScanRemainingMs = 650;
            } else {
                moved = moveTowards(monster, homeX, homeY, dt, world);
            }
        }

        if (monster.state === 'attack') {
            if (monster.attackPhase === 'windup') {
                monster.attackTimerMs -= dt;
                if (monster.attackTimerMs <= 0) {
                    monster.attackPhase = 'active';
                    monster.attackTimerMs = monster.attackActiveMs;
                }
            } else if (monster.attackPhase === 'active') {
                monster.attackTimerMs -= dt;
                if (monster.attackTimerMs <= 0) {
                    monster.attackPhase = 'recovery';
                    monster.attackTimerMs = monster.attackRecoveryMs;
                }
            } else if (monster.attackPhase === 'recovery') {
                monster.attackTimerMs -= dt;
                if (monster.attackTimerMs <= 0) {
                    monster.attackPhase = null;
                    monster.state = 'chase';
                }
            }
        }

        if (monster.state === 'dead') {
            monster.currentAnimation = 'death';
        } else if (monster.state === 'attack') {
            monster.currentAnimation = 'attack';
        } else if (moved) {
            monster.currentAnimation = 'walk';
        } else {
            monster.currentAnimation = 'idle';
        }

        const attackHitbox = monster.state === 'attack' &&
            monster.attackPhase === 'active'
            ? combat.createDirectionalAttackHitbox(
                monster, monster.direction, monster.hitboxes.attack
            )
            : null;
        return { seesPlayer, attackHitbox, moved };
    }

    function provoke(monster, attacker) {
        if (!monster || monster.isDead) return false;
        monster.provoked = true;

        // A successful hit tells the monster exactly where its attacker is,
        // even when the attack came from outside its current view cone.
        if (attacker && Number.isFinite(attacker.x) && Number.isFinite(attacker.y)) {
            const attackerX = attacker.x + (Number(attacker.width) || 0) / 2;
            const attackerY = attacker.y + (Number(attacker.height) || 0) / 2;
            monster.lastKnownTarget = { x: attackerX, y: attackerY };
            monster.targetMemoryRemainingMs = monster.targetMemoryMs;
            faceTarget(monster, attackerX, attackerY);
            monster.pathRefreshMs = 0;
            monster.repositionTarget = null;
            monster.repositionTargetCellKey = '';

            const homeDistance = Math.hypot(
                (monster.x + monster.width / 2) - (monster.spawnX + monster.width / 2),
                (monster.y + monster.height / 2) - (monster.spawnY + monster.height / 2)
            );
            // A hit near the post interrupts an ordinary return. The leash
            // still applies when the monster is genuinely far from its home.
            if (homeDistance <= monster.leashRadius) {
                monster.leashReturning = false;
            }
        }

        if (monster.state === 'idle' || monster.state === 'return' ||
            monster.state === 'search') {
            monster.state = 'alert';
            monster.stateTimerMs = 0;
        }
        return true;
    }

    return Object.freeze({
        PRESETS,
        createMonster,
        hasLineOfSight,
        isPlayerVisible,
        findPath,
        findAttackPosition,
        updateMonster,
        provoke,
        applyHitStun,
        HIT_STUN_DURATION_MS
    });
});
