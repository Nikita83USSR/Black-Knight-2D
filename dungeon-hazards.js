(function attachDungeonHazards(root) {
    'use strict';

    const TYPE_WALL_DART = 'wall-dart';
    const DEFAULT_VARIANT = 'iron_single';
    const DEFAULTS = Object.freeze({
        minZoneDensity: 0.10,
        maxZoneDensity: 0.30,
        minRayTiles: 3,
        maxRayTiles: 10,
        minSpacingTiles: 2.75,
        portalClearanceTiles: 1.35
    });

    // A variant is data, not a separate trap implementation or model.
    const VARIANTS = Object.freeze({
        iron_single: Object.freeze({
            id: 'iron_single',
            typeId: TYPE_WALL_DART,
            damage: 12,
            warningMs: 900,
            cooldownMs: 2100,
            idleMinMs: 1500,
            idleMaxMs: 2900,
            projectileSpeed: 620,
            projectileRadius: 5,
            plateColor: 0x41464b,
            rimColor: 0x77736a,
            muzzleColor: 0x15191d,
            dartColor: 0xb9b8ae,
            warningColor: 0xff542c
        })
    });

    const DIRECTIONS = Object.freeze([
        { side: 'top', dx: 0, dy: 1, tangentX: true },
        { side: 'bottom', dx: 0, dy: -1, tangentX: true },
        { side: 'left', dx: 1, dy: 0, tangentX: false },
        { side: 'right', dx: -1, dy: 0, tangentX: false }
    ]);

    function createRandom(seed) {
        let state = (Number(seed) || 0) >>> 0;
        return function random() {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffle(items, random) {
        const result = items.slice();
        for (let index = result.length - 1; index > 0; index--) {
            const other = Math.floor(random() * (index + 1));
            [result[index], result[other]] = [result[other], result[index]];
        }
        return result;
    }

    function isFloor(grid, x, y) {
        return Number.isInteger(x) && Number.isInteger(y) &&
            y >= 0 && y < grid.length && x >= 0 &&
            x < (grid[0]?.length || 0) && grid[y]?.[x] === 1;
    }

    function distanceToSegment(x, y, a, b) {
        if (a.x === b.x) {
            const low = Math.min(a.y, b.y);
            const high = Math.max(a.y, b.y);
            const dy = y < low ? low - y : y > high ? y - high : 0;
            return Math.abs(x - a.x) + dy;
        }
        const low = Math.min(a.x, b.x);
        const high = Math.max(a.x, b.x);
        const dx = x < low ? low - x : x > high ? x - high : 0;
        return dx + Math.abs(y - a.y);
    }

    function findZone(x, y, rooms, connections) {
        for (const room of rooms) {
            if (x >= room.x && x < room.x + room.w &&
                y >= room.y && y < room.y + room.h) {
                return {
                    id: 'room:' + room.id,
                    kind: 'room',
                    roomId: room.id,
                    area: room.w * room.h,
                    capacity: room.w * room.h >= 170 ? 3 :
                        room.w * room.h >= 95 ? 2 : 1
                };
            }
        }

        let best = null;
        let bestDistance = Infinity;
        for (let index = 0; index < connections.length; index++) {
            const connection = connections[index];
            const route = connection.route || [];
            for (let point = 0; point < route.length - 1; point++) {
                const distance = distanceToSegment(x, y, route[point], route[point + 1]);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = { id: 'corridor:' + index, kind: 'corridor', connectionIndex: index };
                }
            }
        }
        return bestDistance <= 1.6 ? best : null;
    }

    function getMountPosition(tileX, tileY, side, tileSize) {
        const inset = tileSize * 0.12;
        if (side === 'top') return {
            x: (tileX + 0.5) * tileSize, z: tileY * tileSize + inset
        };
        if (side === 'bottom') return {
            x: (tileX + 0.5) * tileSize, z: (tileY + 1) * tileSize - inset
        };
        if (side === 'left') return {
            x: tileX * tileSize + inset, z: (tileY + 0.5) * tileSize
        };
        return {
            x: (tileX + 1) * tileSize - inset, z: (tileY + 0.5) * tileSize
        };
    }

    function touchesPortal(pathCells, portal, tileSize, clearanceTiles) {
        if (!portal || !Number.isFinite(portal.x) || !Number.isFinite(portal.y)) return false;
        const clearance = tileSize * clearanceTiles;
        const clearanceSq = clearance * clearance;
        for (const cell of pathCells) {
            const x = (cell.x + 0.5) * tileSize - portal.x;
            const z = (cell.y + 0.5) * tileSize - portal.y;
            if (x * x + z * z < clearanceSq) return true;
        }
        return false;
    }

    function collectCandidates(options, random) {
        const { grid, rooms, connections, tileSize, portal } = options;
        const candidatesByZone = new Map();
        for (let y = 0; y < grid.length; y++) {
            for (let x = 0; x < grid[y].length; x++) {
                if (!isFloor(grid, x, y)) continue;

                for (const direction of DIRECTIONS) {
                    if (isFloor(grid, x - direction.dx, y - direction.dy)) continue;

                    // Do not put a wall fixture on the end brick beside a corner or doorway.
                    const before = direction.tangentX
                        ? isFloor(grid, x - 1, y) : isFloor(grid, x, y - 1);
                    const after = direction.tangentX
                        ? isFloor(grid, x + 1, y) : isFloor(grid, x, y + 1);
                    if (!before || !after) continue;

                    const zone = findZone(x, y, rooms, connections);
                    if (!zone || (zone.kind === 'room' && zone.roomId === options.startRoom?.id)) continue;

                    const pathCells = [];
                    let rayX = x;
                    let rayY = y;
                    for (let step = 0; step < DEFAULTS.maxRayTiles; step++) {
                        if (!isFloor(grid, rayX, rayY)) break;
                        pathCells.push({ x: rayX, y: rayY });
                        rayX += direction.dx;
                        rayY += direction.dy;
                    }
                    if (pathCells.length < DEFAULTS.minRayTiles) continue;
                    if (touchesPortal(pathCells, portal, tileSize, DEFAULTS.portalClearanceTiles)) continue;

                    const key = direction.side + ':' + x + ':' + y;
                    const candidate = {
                        key,
                        side: direction.side,
                        tileX: x,
                        tileY: y,
                        dx: direction.dx,
                        dy: direction.dy,
                        origin: getMountPosition(x, y, direction.side, tileSize),
                        pathCells,
                        maxDistance: Math.max(tileSize, pathCells.length * tileSize - tileSize * 0.18),
                        tie: random()
                    };
                    if (!candidatesByZone.has(zone.id)) {
                        candidatesByZone.set(zone.id, { ...zone, candidates: [] });
                    }
                    candidatesByZone.get(zone.id).candidates.push(candidate);
                }
            }
        }

        for (const zone of candidatesByZone.values()) {
            zone.candidates.sort((a, b) => a.tie - b.tie);
            if (zone.kind === 'corridor') {
                const connection = connections[zone.connectionIndex];
                const route = connection?.route || [];
                let routeLength = 0;
                for (let index = 0; index < route.length - 1; index++) {
                    routeLength += Math.abs(route[index + 1].x - route[index].x) +
                        Math.abs(route[index + 1].y - route[index].y);
                }
                zone.capacity = routeLength >= 18 ? 2 : 1;
            }
        }
        return Array.from(candidatesByZone.values());
    }

    function pathsConflict(a, b, tileSize, minSpacingTiles) {
        const minDistance = tileSize * minSpacingTiles;
        const minDistanceSq = minDistance * minDistance;
        const dx = a.origin.x - b.origin.x;
        const dz = a.origin.z - b.origin.z;
        if (dx * dx + dz * dz < minDistanceSq) return true;
        const occupied = new Set(a.pathCells.map(cell => cell.x + ':' + cell.y));
        return b.pathCells.some(cell => occupied.has(cell.x + ':' + cell.y));
    }

    function createPlan(options = {}) {
        const grid = options.grid;
        const rooms = options.rooms;
        const connections = options.connections;
        const tileSize = Number(options.tileSize) || root.BlackKnightWorldScale?.TILE_SIZE || 64;
        if (!Array.isArray(grid) || !grid.length || !Array.isArray(rooms) ||
            !Array.isArray(connections) || tileSize <= 0) {
            throw new TypeError('Wall dart planning requires a generated grid, rooms, connections and positive tile size.');
        }

        const seed = (Number(options.seed) || 0) >>> 0;
        const random = createRandom(seed ^ 0x57414c4c);
        const requestedDensity = Number.isFinite(options.targetDensity)
            ? Math.max(DEFAULTS.minZoneDensity, Math.min(DEFAULTS.maxZoneDensity, options.targetDensity))
            : DEFAULTS.minZoneDensity + random() * (DEFAULTS.maxZoneDensity - DEFAULTS.minZoneDensity);

        const zones = collectCandidates({
            grid,
            rooms,
            connections,
            tileSize,
            portal: options.portal,
            startRoom: options.startRoom
        }, random).filter(zone => zone.candidates.length > 0);
        const zoneCount = zones.length;
        const minCount = zoneCount >= 4 ? Math.ceil(zoneCount * DEFAULTS.minZoneDensity) : 0;
        const maxCount = zoneCount >= 4 ? Math.floor(zoneCount * DEFAULTS.maxZoneDensity) : 0;
        const targetZoneCount = maxCount > 0
            ? Math.max(minCount, Math.min(maxCount, Math.round(zoneCount * requestedDensity)))
            : 0;
        const selectedZones = shuffle(zones, random).slice(0, targetZoneCount);
        const traps = [];
        const usedCandidates = [];

        for (const zone of selectedZones) {
            const candidates = shuffle(zone.candidates, random);
            const maxForZone = Math.max(1, Math.min(zone.capacity || 1, candidates.length));
            const requestedTrapCount = 1 + Math.floor(random() * maxForZone);
            let placedInZone = 0;

            for (const candidate of candidates) {
                if (placedInZone >= requestedTrapCount) break;
                if (usedCandidates.some(placed =>
                    pathsConflict(candidate, placed, tileSize, DEFAULTS.minSpacingTiles)
                )) continue;

                const variant = VARIANTS[DEFAULT_VARIANT];
                traps.push({
                    id: 'wall-dart-' + String(traps.length + 1).padStart(3, '0'),
                    typeId: TYPE_WALL_DART,
                    variantId: DEFAULT_VARIANT,
                    zoneId: zone.id,
                    zoneType: zone.kind,
                    side: candidate.side,
                    tileX: candidate.tileX,
                    tileY: candidate.tileY,
                    origin: { ...candidate.origin },
                    direction: { x: candidate.dx, z: candidate.dy },
                    pathCells: candidate.pathCells.map(cell => ({ ...cell })),
                    maxDistance: candidate.maxDistance,
                    behavior: {
                        damage: variant.damage,
                        warningMs: variant.warningMs,
                        cooldownMs: variant.cooldownMs,
                        projectileSpeed: variant.projectileSpeed,
                        projectileRadius: variant.projectileRadius
                    }
                });
                usedCandidates.push(candidate);
                placedInZone++;
            }
        }

        const actualZoneIds = new Set(traps.map(trap => trap.zoneId));
        return {
            seed,
            tileSize,
            typeId: TYPE_WALL_DART,
            targetDensity: requestedDensity,
            eligibleZoneCount: zoneCount,
            selectedZoneCount: actualZoneIds.size,
            actualDensity: zoneCount ? actualZoneIds.size / zoneCount : 0,
            traps
        };
    }

    function segmentIntersectsAabb(ax, az, bx, bz, rect, padding = 0) {
        const minX = rect.x - padding;
        const maxX = rect.x + rect.width + padding;
        const minZ = rect.y - padding;
        const maxZ = rect.y + rect.height + padding;
        let tMin = 0;
        let tMax = 1;
        const dx = bx - ax;
        const dz = bz - az;

        for (const [origin, delta, min, max] of [
            [ax, dx, minX, maxX],
            [az, dz, minZ, maxZ]
        ]) {
            if (Math.abs(delta) < 1e-8) {
                if (origin < min || origin > max) return false;
                continue;
            }
            let t1 = (min - origin) / delta;
            let t2 = (max - origin) / delta;
            if (t1 > t2) [t1, t2] = [t2, t1];
            tMin = Math.max(tMin, t1);
            tMax = Math.min(tMax, t2);
            if (tMin > tMax) return false;
        }
        return true;
    }

    function createRuntime(THREE, scene, plan, options = {}) {
        if (!THREE || !scene || !plan || !Array.isArray(plan.traps)) {
            throw new TypeError('Hazard runtime requires THREE, a scene and a generated trap plan.');
        }
        const tileSize = Number(options.tileSize) || plan.tileSize || 64;
        const getTargetHitbox = typeof options.getTargetHitbox === 'function'
            ? options.getTargetHitbox
            : target => ({
                x: target.x + target.width * 0.22,
                y: target.y + target.height * 0.18,
                width: target.width * 0.56,
                height: target.height * 0.70
            });

        const bodyGeometry = new THREE.BoxGeometry(tileSize * 0.34, 4.2, tileSize * 0.15);
        const rimGeometry = new THREE.BoxGeometry(tileSize * 0.26, 2.1, tileSize * 0.105);
        const slotGeometry = new THREE.BoxGeometry(tileSize * 0.16, 1.2, 2.2);
        const barrelGeometry = new THREE.CylinderGeometry(3.2, 4.1, tileSize * 0.13, 8);
        barrelGeometry.rotateX(Math.PI / 2);
        const lampGeometry = new THREE.SphereGeometry(2.4, 8, 6);
        const dartShaftGeometry = new THREE.CylinderGeometry(1.8, 1.8, 18, 6);
        dartShaftGeometry.rotateX(Math.PI / 2);
        const dartTipGeometry = new THREE.ConeGeometry(3.1, 8, 6);
        dartTipGeometry.rotateX(Math.PI / 2);

        const materialsByVariant = new Map();
        function getVariantMaterials(variant) {
            if (materialsByVariant.has(variant.id)) return materialsByVariant.get(variant.id);
            const variantMaterials = {
                plate: new THREE.MeshBasicMaterial({ color: variant.plateColor }),
                rim: new THREE.MeshBasicMaterial({ color: variant.rimColor }),
                slot: new THREE.MeshBasicMaterial({ color: variant.muzzleColor }),
                barrel: new THREE.MeshBasicMaterial({ color: variant.muzzleColor }),
                lampOff: new THREE.MeshBasicMaterial({ color: 0x39251f }),
                lampOn: new THREE.MeshBasicMaterial({ color: variant.warningColor }),
                dart: new THREE.MeshBasicMaterial({ color: variant.dartColor })
            };
            materialsByVariant.set(variant.id, variantMaterials);
            return variantMaterials;
        }

        const runtimeTraps = [];
        const onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;
        const random = createRandom((Number(plan.seed) || 0) ^ 0xDA47A771);
        const makeMesh = (geometry, material, renderOrder = 9.4) => {
            const mesh = new THREE.Mesh(geometry, material);
            mesh.renderOrder = renderOrder;
            mesh.frustumCulled = false;
            return mesh;
        };

        for (const trap of plan.traps) {
            const variant = VARIANTS[trap.variantId];
            if (!variant) continue;
            const trapMaterials = getVariantMaterials(variant);
            const yaw = Math.atan2(trap.direction.x, trap.direction.z);
            const launcher = new THREE.Group();
            launcher.name = trap.id + ' — wall dart launcher (' + trap.variantId + ')';
            launcher.position.set(trap.origin.x, 0, trap.origin.z);
            launcher.rotation.y = yaw;

            const body = makeMesh(bodyGeometry, trapMaterials.plate);
            body.position.set(0, 2.1, tileSize * 0.075);
            launcher.add(body);

            const rim = makeMesh(rimGeometry, trapMaterials.rim);
            rim.position.set(0, 4.3, tileSize * 0.075);
            launcher.add(rim);

            const slot = makeMesh(slotGeometry, trapMaterials.slot);
            slot.position.set(0, 5.8, tileSize * 0.13);
            launcher.add(slot);

            const barrel = makeMesh(barrelGeometry, trapMaterials.barrel);
            barrel.position.set(0, 6.1, tileSize * 0.18);
            launcher.add(barrel);

            const lamp = makeMesh(lampGeometry, trapMaterials.lampOff, 9.5);
            lamp.position.set(0, 8.2, tileSize * 0.18);
            launcher.add(lamp);
            scene.add(launcher);

            const dart = new THREE.Group();
            dart.name = trap.id + ' — flying dart';
            const shaft = makeMesh(dartShaftGeometry, trapMaterials.dart, 9.6);
            shaft.position.z = -4;
            dart.add(shaft);
            const tip = makeMesh(dartTipGeometry, trapMaterials.rim, 9.6);
            tip.position.z = 8;
            dart.add(tip);
            dart.rotation.y = yaw;
            dart.visible = false;
            scene.add(dart);

            runtimeTraps.push({
                definition: trap,
                variant,
                materials: trapMaterials,
                launcher,
                lamp,
                dart,
                phase: 'idle',
                timerMs: variant.idleMinMs +
                    random() * (variant.idleMaxMs - variant.idleMinMs),
                blinkMs: 0,
                projectileActive: false,
                projectileDistance: 0,
                previousX: trap.origin.x,
                previousZ: trap.origin.z,
                projectileX: trap.origin.x,
                projectileZ: trap.origin.z
            });
        }

        function fire(trapState) {
            const definition = trapState.definition;
            trapState.projectileActive = true;
            trapState.projectileDistance = 0;
            trapState.previousX = definition.origin.x + definition.direction.x * 8;
            trapState.previousZ = definition.origin.z + definition.direction.z * 8;
            trapState.projectileX = trapState.previousX;
            trapState.projectileZ = trapState.previousZ;
            trapState.dart.position.set(trapState.projectileX, 11, trapState.projectileZ);
            trapState.dart.visible = true;
        }

        function update(deltaMs, target) {
            const dt = Math.max(0, Math.min(100, Number(deltaMs) || 0));
            const hits = [];
            const hitbox = target && !target.isDead && target.canReceiveDamage !== false
                ? getTargetHitbox(target)
                : null;

            for (const state of runtimeTraps) {
                const { variant, definition } = state;
                if (state.phase === 'idle') {
                    state.timerMs -= dt;
                    if (state.timerMs <= 0) {
                        state.phase = 'warning';
                        state.timerMs = variant.warningMs;
                        state.blinkMs = 0;
                        state.lamp.material = state.materials.lampOn;
                        state.lamp.visible = true;
                        if (onEvent) {
                            try { onEvent({ type: 'warning', trap: definition }); } catch (_) { /* audio/UI must not interrupt simulation */ }
                        }
                    }
                } else if (state.phase === 'warning') {
                    state.timerMs -= dt;
                    state.blinkMs += dt;
                    state.lamp.visible = Math.floor(state.blinkMs / 115) % 2 === 0;
                    if (state.timerMs <= 0) {
                        state.lamp.visible = false;
                        state.phase = 'cooldown';
                        state.timerMs = variant.cooldownMs;
                        if (onEvent) {
                            try { onEvent({ type: 'fire', trap: definition }); } catch (_) { /* audio/UI must not interrupt simulation */ }
                        }
                        fire(state);
                    }
                } else if (state.phase === 'cooldown') {
                    state.timerMs -= dt;
                    if (state.timerMs <= 0) {
                        state.phase = 'idle';
                        state.timerMs = variant.idleMinMs +
                            random() * (variant.idleMaxMs - variant.idleMinMs);
                    }
                }

                if (!state.projectileActive) continue;
                const stepDistance = variant.projectileSpeed * dt / 1000;
                const remaining = Math.max(0, definition.maxDistance - state.projectileDistance);
                const travel = Math.min(stepDistance, remaining);
                const nextX = state.projectileX + definition.direction.x * travel;
                const nextZ = state.projectileZ + definition.direction.z * travel;

                if (hitbox && segmentIntersectsAabb(
                    state.projectileX, state.projectileZ, nextX, nextZ,
                    hitbox, variant.projectileRadius
                )) {
                    hits.push({
                        trapId: definition.id,
                        typeId: definition.typeId,
                        variantId: definition.variantId,
                        damage: variant.damage,
                        x: nextX,
                        z: nextZ
                    });
                    state.projectileActive = false;
                    state.dart.visible = false;
                    continue;
                }

                state.projectileDistance += travel;
                state.previousX = state.projectileX;
                state.previousZ = state.projectileZ;
                state.projectileX = nextX;
                state.projectileZ = nextZ;
                state.dart.position.set(nextX, 11, nextZ);
                if (state.projectileDistance >= definition.maxDistance - 0.001) {
                    state.projectileActive = false;
                    state.dart.visible = false;
                }
            }
            return hits;
        }

        function dispose() {
            for (const state of runtimeTraps) {
                scene.remove(state.launcher);
                scene.remove(state.dart);
            }
            for (const geometry of [
                bodyGeometry, rimGeometry, slotGeometry, barrelGeometry, lampGeometry,
                dartShaftGeometry, dartTipGeometry
            ]) geometry.dispose();
            for (const variantMaterials of materialsByVariant.values()) {
                for (const material of Object.values(variantMaterials)) material.dispose();
            }
            materialsByVariant.clear();
            runtimeTraps.length = 0;
        }

        return Object.freeze({
            update,
            dispose,
            inspect() {
                return runtimeTraps.map(state => ({
                    id: state.definition.id,
                    zoneId: state.definition.zoneId,
                    variantId: state.definition.variantId,
                    phase: state.phase,
                    projectileActive: state.projectileActive
                }));
            }
        });
    }

    const api = Object.freeze({
        TYPE_WALL_DART,
        DEFAULT_VARIANT,
        DEFAULTS,
        VARIANTS,
        createPlan,
        createRuntime,
        segmentIntersectsAabb
    });
    root.DungeonHazards = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
