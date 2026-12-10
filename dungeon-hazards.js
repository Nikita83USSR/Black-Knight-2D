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

    function getWallDartAudibilityGain(trap, target, rooms, connections, tileSize) {
        const size = Number(tileSize) || root.BlackKnightWorldScale?.TILE_SIZE || 64;
        if (!trap || !target || !Array.isArray(rooms) ||
            !Array.isArray(connections) || size <= 0 ||
            !Number.isFinite(target.x) || !Number.isFinite(target.y)) return 0;

        const centerX = target.x + (Number(target.width) || 0) / 2;
        const centerY = target.y + (Number(target.height) || 0) / 2;
        const currentZone = findZone(centerX / size, centerY / size, rooms, connections);
        if (!currentZone) return 0;
        if (currentZone.id === trap.zoneId) return 1;

        const connectionTouchesRoom = (connection, roomId) =>
            Boolean(connection) &&
            (connection.from === roomId || connection.to === roomId);

        if (trap.zoneType === 'room') {
            const roomIdSuffix = String(trap.zoneId || '');
            const parsedRoomId = roomIdSuffix.startsWith('room:')
                ? Number(roomIdSuffix.slice('room:'.length))
                : NaN;
            const trapRoomId = Number.isInteger(trap.roomId)
                ? trap.roomId
                : parsedRoomId;
            if (!Number.isInteger(trapRoomId)) return 0;

            if (currentZone.kind === 'room') {
                return connections.some(connection =>
                    connectionTouchesRoom(connection, trapRoomId) &&
                    connectionTouchesRoom(connection, currentZone.roomId)
                ) ? 0.7 : 0;
            }
            if (currentZone.kind === 'corridor') {
                return connectionTouchesRoom(
                    connections[currentZone.connectionIndex], trapRoomId
                ) ? 0.7 : 0;
            }
            return 0;
        }

        if (trap.zoneType === 'corridor') {
            const corridorSuffix = String(trap.zoneId || '');
            const parsedConnectionIndex = corridorSuffix.startsWith('corridor:')
                ? Number(corridorSuffix.slice('corridor:'.length))
                : NaN;
            const connectionIndex = Number.isInteger(trap.connectionIndex)
                ? trap.connectionIndex
                : parsedConnectionIndex;
            const trapConnection = connections[connectionIndex];
            if (currentZone.kind === 'room' &&
                connectionTouchesRoom(trapConnection, currentZone.roomId)) return 0.7;
        }
        return 0;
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

    function isCandidateBlockedByBeam(candidate, placements, tileSize, projectionScale) {
        if (!candidate || !Array.isArray(placements) || !placements.length) return false;
        const margin = tileSize * 0.12;

        for (const placement of placements) {
            if (placement?.axis === 'horizontal' &&
                (candidate.side === 'top' || candidate.side === 'bottom')) {
                const width = Math.max(0, Number(placement.width) || 0);
                const height = Math.max(0, Number(placement.height) || 0);
                const yaw = Number(placement.yaw) || 0;
                const halfExtent = (
                    Math.abs(Math.cos(yaw)) * width +
                    Math.abs(Math.sin(yaw)) * height
                ) * 0.5 + margin;
                if (Math.abs(candidate.origin.x - Number(placement.x)) <= halfExtent) {
                    return true;
                }
            }

            if (placement?.axis === 'vertical' &&
                (candidate.side === 'left' || candidate.side === 'right')) {
                const scale = Number.isFinite(projectionScale) && projectionScale > 0
                    ? projectionScale : 0.8660254037844386;
                const span = Math.max(0, Number(placement.height) || 0) / scale;
                const edge = Number(placement.z);
                if (!Number.isFinite(edge)) continue;

                let min = edge - span * 0.5;
                let max = edge + span * 0.5;
                if (placement.edgeAlignment === 'start') {
                    min = edge;
                    max = edge + span;
                } else if (placement.edgeAlignment === 'end') {
                    min = edge - span;
                    max = edge;
                }
                if (candidate.origin.z >= min - margin &&
                    candidate.origin.z <= max + margin) return true;
            }
        }
        return false;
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

        const collectedZones = collectCandidates({
            grid,
            rooms,
            connections,
            tileSize,
            portal: options.portal,
            startRoom: options.startRoom
        }, random).filter(zone => zone.candidates.length > 0);
        const avoidBeamPlacements = Array.isArray(options.avoidBeamPlacements)
            ? options.avoidBeamPlacements
            : [];
        const requestedBeamProjectionScale = Number(options.beamProjectionScale);
        const beamProjectionScale = Number.isFinite(requestedBeamProjectionScale) &&
            requestedBeamProjectionScale > 0
            ? requestedBeamProjectionScale
            : 0.8660254037844386;
        let beamBlockedCandidateCount = 0;
        const zones = collectedZones.map(zone => {
            const candidates = zone.candidates.filter(candidate => {
                const blocked = isCandidateBlockedByBeam(
                    candidate,
                    avoidBeamPlacements,
                    tileSize,
                    beamProjectionScale
                );
                if (blocked) beamBlockedCandidateCount++;
                return !blocked;
            });
            return { ...zone, candidates };
        });
        const zoneCount = collectedZones.length;
        const minCount = zoneCount >= 4 ? Math.ceil(zoneCount * DEFAULTS.minZoneDensity) : 0;
        const maxCount = zoneCount >= 4 ? Math.floor(zoneCount * DEFAULTS.maxZoneDensity) : 0;
        const targetZoneCount = maxCount > 0
            ? Math.max(minCount, Math.min(maxCount, Math.round(zoneCount * requestedDensity)))
            : 0;
        // A beam may block every candidate in a selected zone. Choose the
        // same number of zones from the remaining safe pool instead of silently
        // lowering the level's planned hazard density.
        const placeableZones = zones.filter(zone => zone.candidates.length > 0);
        const selectedZones = shuffle(placeableZones, random).slice(0, targetZoneCount);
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
                    roomId: zone.kind === 'room' ? zone.roomId : null,
                    connectionIndex: zone.kind === 'corridor' ? zone.connectionIndex : null,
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
            selectedZoneIds: Array.from(actualZoneIds).sort(),
            actualDensity: zoneCount ? actualZoneIds.size / zoneCount : 0,
            traps,
            beamBlockedCandidateCount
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


    const TYPE_FALLING_FLOOR = 'falling-floor';
    const PIT_VARIANTS = Object.freeze({
        cracked_stone: Object.freeze({
            id: 'cracked_stone',
            typeId: TYPE_FALLING_FLOOR,
            warningMs: 880,
            collapseMs: 280,
            openMs: 2600,
            recoverMs: 420,
            cooldownMs: 850,
            plateColor: 0x55514c,
            warningColor: 0x94613d,
            crackColor: 0x211f1c,
            rimColor: 0x484746,
            wallColor: 0x252629,
            depthColor: 0x08090b
        })
    });

    function rasterizeConnectionLanes(connections) {
        const lanes = new Set();
        const add = (x, y) => {
            for (let offsetY = -1; offsetY <= 1; offsetY++) {
                for (let offsetX = -1; offsetX <= 1; offsetX++) {
                    lanes.add((x + offsetX) + ':' + (y + offsetY));
                }
            }
        };
        for (const connection of connections) {
            const route = connection.route || [];
            for (let index = 0; index < route.length - 1; index++) {
                const a = route[index];
                const b = route[index + 1];
                if (a.x === b.x) {
                    const step = a.y <= b.y ? 1 : -1;
                    for (let y = a.y; ; y += step) {
                        add(a.x, y);
                        if (y === b.y) break;
                    }
                } else if (a.y === b.y) {
                    const step = a.x <= b.x ? 1 : -1;
                    for (let x = a.x; ; x += step) {
                        add(x, a.y);
                        if (x === b.x) break;
                    }
                }
            }
        }
        return lanes;
    }

    function allRoomsReachableWithoutPits(grid, rooms, startRoom, portalRoom, blockedKeys) {
        if (!grid?.length || !rooms?.length || !startRoom) return false;
        const height = grid.length;
        const width = grid[0].length;
        const startX = startRoom.cx;
        const startY = startRoom.cy;
        if (!isFloor(grid, startX, startY) || blockedKeys.has(startX + ':' + startY)) return false;

        const visited = new Uint8Array(width * height);
        const queue = new Int32Array(width * height);
        let head = 0;
        let tail = 0;
        const startId = startY * width + startX;
        visited[startId] = 1;
        queue[tail++] = startId;

        while (head < tail) {
            const id = queue[head++];
            const x = id % width;
            const y = Math.floor(id / width);
            const neighbours = [
                x > 0 ? id - 1 : -1,
                x + 1 < width ? id + 1 : -1,
                y > 0 ? id - width : -1,
                y + 1 < height ? id + width : -1
            ];
            for (const nextId of neighbours) {
                if (nextId < 0 || visited[nextId]) continue;
                const nextX = nextId % width;
                const nextY = Math.floor(nextId / width);
                if (!isFloor(grid, nextX, nextY) ||
                    blockedKeys.has(nextX + ':' + nextY)) continue;
                visited[nextId] = 1;
                queue[tail++] = nextId;
            }
        }

        for (const room of rooms) {
            if (!visited[room.cy * width + room.cx]) return false;
        }
        if (portalRoom &&
            !visited[portalRoom.cy * width + portalRoom.cx]) return false;
        return true;
    }

    function tileOverlapsUpperWallSegment(tileX, tileY, tileSize, segment) {
        if (!segment || segment.side !== 'top' ||
            ![segment.startX, segment.endX].every(Number.isFinite)) return false;
        const clearStartZ = Number.isFinite(segment.pitClearanceStartZ)
            ? segment.pitClearanceStartZ
            : segment.wallStart;
        const clearEndZ = Number.isFinite(segment.pitClearanceEndZ)
            ? segment.pitClearanceEndZ
            : (segment.footContactLine ?? segment.wallFaceEnd);
        if (![clearStartZ, clearEndZ].every(Number.isFinite)) return false;

        const tileLeft = tileX * tileSize;
        const tileRight = tileLeft + tileSize;
        const tileTop = tileY * tileSize;
        const tileBottom = tileTop + tileSize;
        // The pit rim occupies the complete cell, so test the full tile footprint.
        return tileRight > segment.startX &&
            tileLeft < segment.endX &&
            tileBottom > clearStartZ &&
            tileTop < clearEndZ;
    }

    function createRoomDoorwayApproaches(room, toward, connectionIndex, zoneId, random) {
        if (!room || !toward ||
            !Number.isFinite(toward.x) || !Number.isFinite(toward.y)) return [];
        const dx = Math.sign(toward.x - room.cx);
        const dy = Math.sign(toward.y - room.cy);
        if ((dx === 0) === (dy === 0)) return [];

        let side;
        let edgeX = room.cx;
        let edgeY = room.cy;
        if (dx > 0) {
            side = 'right';
            edgeX = room.x + room.w - 1;
        } else if (dx < 0) {
            side = 'left';
            edgeX = room.x;
        } else if (dy > 0) {
            side = 'bottom';
            edgeY = room.y + room.h - 1;
        } else {
            side = 'top';
            edgeY = room.y;
        }

        const candidates = [];
        for (let depth = 1; depth <= 2; depth++) {
            candidates.push({
                tileX: edgeX - dx * depth,
                tileY: edgeY - dy * depth,
                zoneId,
                connectionIndex,
                approach: { side, depth, lateralOffset: 0 },
                tie: random()
            });
        }
        return candidates;
    }

    function createPitPlan(options = {}) {
        const { grid, rooms, connections, startRoom, portalRoom, portal } = options;
        const tileSize = Number(options.tileSize) || root.BlackKnightWorldScale?.TILE_SIZE || 64;
        const wallDartPlan = options.wallDartPlan;
        const upperWallSegments = Array.isArray(options.upperWallSegments)
            ? options.upperWallSegments
            : [];
        if (!Array.isArray(grid) || !grid.length || !Array.isArray(rooms) ||
            !Array.isArray(connections) || !wallDartPlan ||
            !Array.isArray(wallDartPlan.selectedZoneIds) || tileSize <= 0) {
            throw new TypeError('Falling-floor planning requires a grid, room graph and wall-dart zone plan.');
        }

        const seed = (Number(options.seed) || 0) >>> 0;
        const random = createRandom(seed ^ 0x50495453);
        const selectedZoneIds = new Set(wallDartPlan.selectedZoneIds);
        const dartLaneCells = new Set();
        for (const dart of wallDartPlan.traps || []) {
            for (const cell of dart.pathCells || []) {
                // A neighbouring tile is a separate, safe lane. Only a real
                // overlap with the projectile path excludes a pit candidate.
                dartLaneCells.add(cell.x + ':' + cell.y);
            }
        }

        const monsterSpawns = Array.isArray(options.monsterSpawns) ? options.monsterSpawns : [];
        const portalX = portal?.tileX ?? (Number.isFinite(portal?.x) ? Math.floor(portal.x / tileSize) : -Infinity);
        const portalY = portal?.tileY ?? (Number.isFinite(portal?.y) ? Math.floor(portal.y / tileSize) : -Infinity);
        const occupiedPitKeys = new Set();
        const occupiedRoomIds = new Set();
        const occupiedZoneIds = new Set();
        const traps = [];
        const eligibleRooms = rooms.filter(room =>
            room.id !== startRoom?.id &&
            room.id !== portalRoom?.id &&
            room.w >= 6 && room.h >= 6
        );
        const eligibleRoomById = new Map(eligibleRooms.map(room => [room.id, room]));
        const candidatesByRoom = new Map();

        function addDoorCandidates(room, toward, connectionIndex, zoneId) {
            if (!eligibleRoomById.has(room?.id)) return;
            const candidates = createRoomDoorwayApproaches(
                room, toward, connectionIndex, zoneId, random
            );
            if (!candidates.length) return;
            if (!candidatesByRoom.has(room.id)) candidatesByRoom.set(room.id, new Map());
            const byCell = candidatesByRoom.get(room.id);
            for (const candidate of candidates) {
                const key = candidate.tileX + ':' + candidate.tileY;
                const existing = byCell.get(key);
                if (existing) {
                    if (!existing.zoneIds.includes(zoneId)) existing.zoneIds.push(zoneId);
                    continue;
                }
                byCell.set(key, { ...candidate, zoneIds: [zoneId] });
            }
        }

        // A selected corridor zone may host a pit just inside either room
        // threshold. A selected room zone may host one at one of its own doors.
        // This preserves the chosen hazard-zone budget while moving pits onto
        // the routes players actually traverse.
        for (let connectionIndex = 0; connectionIndex < connections.length; connectionIndex++) {
            const connection = connections[connectionIndex];
            const route = connection.route || [];
            if (route.length < 2) continue;
            const fromRoom = rooms.find(room => room.id === connection.from) || rooms[connection.from];
            const toRoom = rooms.find(room => room.id === connection.to) || rooms[connection.to];
            const corridorZoneId = 'corridor:' + connectionIndex;
            const corridorSelected = selectedZoneIds.has(corridorZoneId);

            const fromOrigin = route[0];
            const fromToward = route.slice(1).find(point =>
                point.x !== fromOrigin.x || point.y !== fromOrigin.y
            );
            const toOrigin = route[route.length - 1];
            const toToward = route.slice(0, -1).reverse().find(point =>
                point.x !== toOrigin.x || point.y !== toOrigin.y
            );

            for (const [room, toward] of [
                [fromRoom, fromToward],
                [toRoom, toToward]
            ]) {
                const roomZoneId = room ? 'room:' + room.id : '';
                if (corridorSelected) {
                    addDoorCandidates(room, toward, connectionIndex, corridorZoneId);
                }
                if (roomZoneId && selectedZoneIds.has(roomZoneId)) {
                    addDoorCandidates(room, toward, connectionIndex, roomZoneId);
                }
            }
        }

        const roomCandidates = [];
        for (const room of eligibleRooms) {
            const byCell = candidatesByRoom.get(room.id);
            if (!byCell?.size) continue;
            const validCandidates = [];
            for (const candidate of byCell.values()) {
                const { tileX: x, tileY: y } = candidate;
                const key = x + ':' + y;
                if (!isFloor(grid, x, y) || dartLaneCells.has(key) ||
                    occupiedPitKeys.has(key) ||
                    upperWallSegments.some(segment =>
                        tileOverlapsUpperWallSegment(x, y, tileSize, segment)
                    )) continue;

                // The plate sits on the centreline of a three-tile passage.
                // A clear 3x3 patch guarantees both side tiles remain a dodge route.
                let clearPatch = true;
                for (let oy = -1; oy <= 1 && clearPatch; oy++) {
                    for (let ox = -1; ox <= 1; ox++) {
                        if (!isFloor(grid, x + ox, y + oy)) {
                            clearPatch = false;
                            break;
                        }
                    }
                }
                if (!clearPatch) continue;

                if (Number.isFinite(portalX) &&
                    Math.hypot(x - portalX, y - portalY) < 2.4) continue;

                let nearMonster = false;
                for (const spawn of monsterSpawns) {
                    if (Math.hypot(x - spawn.tileX, y - spawn.tileY) < 1.2) {
                        nearMonster = true;
                        break;
                    }
                }
                if (nearMonster) continue;

                candidate.zoneIds.sort();
                validCandidates.push(candidate);
            }
            if (!validCandidates.length) continue;
            validCandidates.sort((a, b) =>
                a.approach.depth - b.approach.depth || a.tie - b.tie
            );
            roomCandidates.push({ room, candidates: validCandidates, tie: random() });
        }

        roomCandidates.sort((a, b) => a.tie - b.tie);
        const targetPitCount = roomCandidates.length
            ? Math.min(roomCandidates.length, Math.max(1, Math.ceil(selectedZoneIds.size * 0.18)))
            : 0;

        for (const entry of roomCandidates) {
            if (traps.length >= targetPitCount) break;
            if (occupiedRoomIds.has(entry.room.id)) continue;
            for (const candidate of entry.candidates) {
                const zoneId = candidate.zoneIds.find(id => !occupiedZoneIds.has(id));
                if (!zoneId) continue;
                const key = candidate.tileX + ':' + candidate.tileY;
                const blocked = new Set(occupiedPitKeys);
                blocked.add(key);
                if (!allRoomsReachableWithoutPits(
                    grid, rooms, startRoom, portalRoom, blocked
                )) continue;

                const variantId = 'cracked_stone';
                const variant = PIT_VARIANTS[variantId];
                traps.push({
                    id: 'falling-floor-' + String(traps.length + 1).padStart(3, '0'),
                    typeId: TYPE_FALLING_FLOOR,
                    variantId,
                    zoneId,
                    roomId: entry.room.id,
                    tileX: candidate.tileX,
                    tileY: candidate.tileY,
                    center: {
                        x: (candidate.tileX + 0.5) * tileSize,
                        z: (candidate.tileY + 0.5) * tileSize
                    },
                    approach: {
                        connectionIndex: candidate.connectionIndex,
                        side: candidate.approach.side,
                        depth: candidate.approach.depth,
                        lateralOffset: candidate.approach.lateralOffset
                    },
                    behavior: {
                        warningMs: variant.warningMs,
                        collapseMs: variant.collapseMs,
                        openMs: variant.openMs,
                        recoverMs: variant.recoverMs,
                        cooldownMs: variant.cooldownMs
                    }
                });
                occupiedPitKeys.add(key);
                occupiedRoomIds.add(entry.room.id);
                occupiedZoneIds.add(zoneId);
                break;
            }
        }

        return {
            seed,
            tileSize,
            typeId: TYPE_FALLING_FLOOR,
            variantIds: Array.from(new Set(traps.map(trap => trap.variantId))).sort(),
            eligibleRoomCount: eligibleRooms.length,
            eligibleDoorwayRoomCount: roomCandidates.length,
            targetPitCount,
            selectedZoneIds: Array.from(occupiedZoneIds).sort(),
            traps,
            blockedTileKeys: Array.from(occupiedPitKeys).sort()
        };
    }

    function createPitRuntime(THREE, scene, plan, options = {}) {
        if (!THREE || !scene || !plan || !Array.isArray(plan.traps)) {
            throw new TypeError('Falling-floor runtime requires THREE, a scene and a generated pit plan.');
        }
        const tileSize = Number(options.tileSize) || plan.tileSize || 64;
        const onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;
        const setFloorTileVisible = typeof options.setFloorTileVisible === 'function'
            ? options.setFloorTileVisible : null;
        const floorMaterial = options.floorMaterial || null;
        const variantCache = new Map();
        const states = [];
        let debugVisible = false;
        const makeMesh = (geometry, material, renderOrder = 8.82) => {
            const mesh = new THREE.Mesh(geometry, material);
            mesh.renderOrder = renderOrder;
            mesh.frustumCulled = false;
            return mesh;
        };

        const voidGeometry = new THREE.PlaneGeometry(tileSize, tileSize);
        voidGeometry.rotateX(-Math.PI / 2);
        const voidMaterial = new THREE.MeshBasicMaterial({
            color: 0x000000,
            depthWrite: true,
            toneMapped: false
        });
        const plateTopGeometry = new THREE.PlaneGeometry(tileSize, tileSize);
        plateTopGeometry.rotateX(-Math.PI / 2);
        const plateBodyGeometry = new THREE.BoxGeometry(tileSize - 2, 4, tileSize - 2);
        const debugPlaneGeometry = new THREE.PlaneGeometry(tileSize * 0.86, tileSize * 0.86);
        debugPlaneGeometry.rotateX(-Math.PI / 2);
        const debugBarGeometry = new THREE.BoxGeometry(tileSize * 0.48, 0.9, 2.4);
        const debugMarkerMaterial = new THREE.MeshBasicMaterial({
            color: 0xff294f, transparent: true, opacity: 0.25,
            depthWrite: false, depthTest: false, side: THREE.DoubleSide
        });
        const debugCrossMaterial = new THREE.MeshBasicMaterial({
            color: 0xff7185, transparent: true, opacity: 0.92,
            depthWrite: false, depthTest: false
        });

        function getMaterials(variant) {
            if (variantCache.has(variant.id)) return variantCache.get(variant.id);
            const materials = {
                depth: new THREE.MeshBasicMaterial({ color: variant.depthColor }),
                wall: new THREE.MeshBasicMaterial({ color: variant.wallColor }),
                rim: new THREE.MeshBasicMaterial({ color: variant.rimColor }),
                plate: new THREE.MeshBasicMaterial({ color: variant.plateColor }),
                warning: new THREE.MeshBasicMaterial({ color: variant.warningColor }),
                crack: new THREE.MeshBasicMaterial({ color: variant.crackColor })
            };
            variantCache.set(variant.id, materials);
            return materials;
        }
        function emit(type, trap) {
            if (!onEvent) return;
            try { onEvent({ type, trap }); } catch (_) {
                // Audio or renderer callbacks must never interrupt the trap simulation.
            }
        }
        function changeFloorTile(state, visible) {
            if (!setFloorTileVisible) return;
            try {
                setFloorTileVisible(state.definition.tileX, state.definition.tileY,
                    Boolean(visible), state.definition);
                state.floorTileHidden = !visible;
            } catch (_) {
                // Keep the trap state machine alive if a renderer callback fails.
            }
        }
        function setPlateAtRest(state, restoreFloor = true) {
            state.plate.visible = false;
            state.plate.position.set(0, 0, 0);
            state.plate.rotation.x = 0;
            state.plate.rotation.y = 0;
            state.plate.rotation.z = 0;
            state.shaft.visible = false;
            if (restoreFloor) changeFloorTile(state, true);
        }

        for (const trap of plan.traps) {
            const variant = PIT_VARIANTS[trap.variantId];
            if (!variant) continue;
            const materials = getMaterials(variant);
            const group = new THREE.Group();
            group.name = trap.id + ' — concealed falling floor';
            group.position.set(trap.center.x, 0, trap.center.z);

            const shaft = new THREE.Group();
            shaft.name = trap.id + ' — black bottomless pit';
            const voidPlane = makeMesh(voidGeometry, voidMaterial, 8.80);
            voidPlane.position.y = -0.45;
            shaft.add(voidPlane);
            shaft.visible = false;
            group.add(shaft);

            // The moving slab uses the same world-UV material as the ordinary floor.
            const plate = new THREE.Group();
            plate.name = trap.id + ' — moving stone floor slab';
            const plateBody = makeMesh(plateBodyGeometry, materials.wall, 8.82);
            plateBody.position.y = -2.05;
            plate.add(plateBody);
            const plateTop = makeMesh(plateTopGeometry, floorMaterial || materials.plate, 8.84);
            plateTop.position.y = 0.08;
            plate.add(plateTop);
            plate.visible = false;
            group.add(plate);
            scene.add(group);

            const debugGroup = new THREE.Group();
            debugGroup.name = trap.id + ' — F3 floor-trap marker';
            debugGroup.position.set(trap.center.x, 0, trap.center.z);
            const marker = makeMesh(debugPlaneGeometry, debugMarkerMaterial, 8.96);
            marker.position.y = 0.65;
            debugGroup.add(marker);
            const crossA = makeMesh(debugBarGeometry, debugCrossMaterial, 8.97);
            crossA.position.y = 1.1;
            debugGroup.add(crossA);
            const crossB = makeMesh(debugBarGeometry, debugCrossMaterial, 8.97);
            crossB.position.y = 1.1;
            crossB.rotation.y = Math.PI / 2;
            debugGroup.add(crossB);
            debugGroup.visible = debugVisible;
            scene.add(debugGroup);

            states.push({
                definition: trap, variant, materials, group, shaft, plate, debugGroup,
                phase: 'armed', timerMs: 0, animationMs: 0, soundTimerMs: 0, floorTileHidden: false
            });
        }

        function getTargetTileGap(target, trap) {
            if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y) ||
                !Number.isFinite(target.width) || !Number.isFinite(target.height) ||
                target.width <= 0 || target.height <= 0) return Infinity;
            const left = trap.tileX * tileSize;
            const top = trap.tileY * tileSize;
            const right = left + tileSize;
            const bottom = top + tileSize;
            const gapX = Math.max(left - (target.x + target.width), 0, target.x - right);
            const gapY = Math.max(top - (target.y + target.height), 0, target.y - bottom);
            return Math.hypot(gapX, gapY);
        }
        function isTargetNearTile(target, trap) {
            return getTargetTileGap(target, trap) <= tileSize * 0.5;
        }
        function isTargetOnTile(target, trap) {
            if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y) ||
                !Number.isFinite(target.width) || !Number.isFinite(target.height)) return false;
            const left = trap.tileX * tileSize, top = trap.tileY * tileSize;
            return target.x < left + tileSize && target.x + target.width > left &&
                target.y < top + tileSize && target.y + target.height > top;
        }
        function isTargetInsidePitOpening(target, trap) {
            if (!target || target.isDead || target.isFalling ||
                !Number.isFinite(target.x) || !Number.isFinite(target.y) ||
                !Number.isFinite(target.width) || !Number.isFinite(target.height) ||
                target.width <= 0 || target.height <= 0) return false;
            const openingSize = tileSize * 0.72;
            const inset = (tileSize - openingSize) / 2;
            const centerX = target.x + target.width / 2;
            const centerY = target.y + target.height / 2;
            const left = trap.tileX * tileSize + inset;
            const top = trap.tileY * tileSize + inset;
            return centerX > left && centerX < left + openingSize &&
                centerY > top && centerY < top + openingSize;
        }
        function startPlateWarning(state) {
            state.phase = 'warning';
            state.timerMs = state.variant.warningMs;
            state.soundTimerMs = 0;
            if (!state.plate.visible) {
                state.plate.visible = true;
                state.plate.position.set(0, 0.08, 0);
            }
            changeFloorTile(state, false);
            emit('warning', state.definition);
        }
        function animatePlate(state, dt, intensity) {
            state.animationMs += dt;
            const time = state.animationMs;
            // Broad, slow rocking (roughly one sway per 1.3–1.6 s), not rapid vibration.
            const swayX = Math.sin(time * 0.0048 + 0.35);
            const swayZ = Math.sin(time * 0.0039 + 1.2);
            const settling = Math.sin(time * 0.0074 + 0.4);
            state.plate.position.x = (swayX * 1.45 + settling * 0.25) * intensity;
            state.plate.position.z = (swayZ * 1.05 - settling * 0.18) * intensity;
            state.plate.position.y = 0.08 + (0.20 + Math.abs(swayX) * 0.48) * intensity;
            // Visible edge lift: the plate leans a few degrees as its supports shift.
            state.plate.rotation.x = (
                Math.sin(time * 0.0048 + 0.35) * 0.082 +
                Math.sin(time * 0.0028 + 0.8) * 0.028
            ) * intensity;
            state.plate.rotation.z = (
                Math.cos(time * 0.0044) * 0.088 +
                Math.sin(time * 0.0032 + 1.5) * 0.030
            ) * intensity;
        }
        function updateRattleSound(state, dt, intervalMs) {
            state.soundTimerMs += dt;
            if (state.soundTimerMs >= intervalMs) {
                state.soundTimerMs %= intervalMs;
                emit('rattle', state.definition);
            }
        }
        function update(deltaMs, target) {
            const dt = Math.max(0, Math.min(100, Number(deltaMs) || 0));
            const fatalHits = [];
            for (const state of states) {
                const targetActive = !target?.isDead && !target?.isFalling;
                const onTile = targetActive && isTargetOnTile(target, state.definition);
                const nearTile = targetActive && isTargetNearTile(target, state.definition);
                const insideOpening = isTargetInsidePitOpening(target, state.definition);
                const { variant } = state;

                if (state.phase === 'armed') {
                    if (onTile) {
                        startPlateWarning(state);
                    } else if (nearTile) {
                        state.phase = 'approaching';
                        state.animationMs = 0;
                        state.soundTimerMs = 0;
                        state.plate.visible = true;
                        state.plate.position.set(0, 0.08, 0);
                        changeFloorTile(state, false);
                        emit('approach', state.definition);
                    }
                } else if (state.phase === 'approaching') {
                    if (!nearTile) {
                        state.phase = 'armed';
                        state.animationMs = 0;
                        state.soundTimerMs = 0;
                        setPlateAtRest(state, true);
                        emit('reset', state.definition);
                    } else if (onTile) {
                        // The countdown starts only after actual contact with the tile.
                        startPlateWarning(state);
                    } else {
                        animatePlate(state, dt, 0.92);
                        updateRattleSound(state, dt, 700);
                    }
                } else if (state.phase === 'warning') {
                    if (!onTile) {
                        if (nearTile) {
                            // Backing off cancels the timer but keeps the proximity warning.
                            state.phase = 'approaching';
                            state.timerMs = 0;
                            state.soundTimerMs = 0;
                        } else {
                            state.phase = 'cooldown';
                            state.timerMs = variant.cooldownMs * 0.55;
                            state.animationMs = 0;
                            state.soundTimerMs = 0;
                            setPlateAtRest(state, true);
                            emit('reset', state.definition);
                        }
                    } else {
                        state.timerMs -= dt;
                        animatePlate(state, dt, 1.22);
                        updateRattleSound(state, dt, 700);
                        if (state.timerMs <= 0) {
                            state.phase = 'collapsing';
                            state.timerMs = variant.collapseMs;
                            state.animationMs = 0;
                            emit('collapse', state.definition);
                        }
                    }
                } else if (state.phase === 'collapsing') {
                    state.timerMs -= dt;
                    state.animationMs += dt;
                    const progress = Math.max(0, Math.min(1, state.animationMs / variant.collapseMs));
                    state.plate.position.x *= 1 - progress;
                    state.plate.position.z *= 1 - progress;
                    state.plate.position.y = 0.08 - tileSize * 0.94 * progress;
                    state.plate.rotation.x = -0.22 * progress;
                    state.plate.rotation.z = 0.14 * progress;
                    if (progress >= 1) {
                        state.phase = 'open';
                        state.timerMs = variant.openMs;
                        state.plate.visible = false;
                        state.shaft.visible = true;
                        emit('opened', state.definition);
                        if (insideOpening) fatalHits.push({
                            trapId: state.definition.id, typeId: TYPE_FALLING_FLOOR,
                            fatal: true, tileX: state.definition.tileX, tileY: state.definition.tileY
                        });
                    }
                } else if (state.phase === 'open') {
                    if (insideOpening) {
                        fatalHits.push({
                            trapId: state.definition.id, typeId: TYPE_FALLING_FLOOR,
                            fatal: true, tileX: state.definition.tileX, tileY: state.definition.tileY
                        });
                    } else {
                        state.timerMs -= dt;
                        if (state.timerMs <= 0) {
                            state.phase = 'recovering';
                            state.timerMs = variant.recoverMs;
                            state.animationMs = 0;
                            state.plate.visible = true;
                            state.plate.position.set(0, -tileSize * 0.94, 0);
                            state.plate.rotation.x = -0.22;
                            state.plate.rotation.z = 0.14;
                            emit('recovering', state.definition);
                        }
                    }
                } else if (state.phase === 'recovering') {
                    if (insideOpening) {
                        fatalHits.push({
                            trapId: state.definition.id, typeId: TYPE_FALLING_FLOOR,
                            fatal: true, tileX: state.definition.tileX, tileY: state.definition.tileY
                        });
                    } else {
                        state.timerMs -= dt;
                        state.animationMs += dt;
                        const progress = Math.max(0, Math.min(1, state.animationMs / variant.recoverMs));
                        state.plate.position.y = -tileSize * 0.94 * (1 - progress) + 0.08;
                        state.plate.rotation.x = -0.22 * (1 - progress);
                        state.plate.rotation.z = 0.14 * (1 - progress);
                        if (progress >= 1) {
                            setPlateAtRest(state, true);
                            state.phase = 'cooldown';
                            state.timerMs = variant.cooldownMs;
                            emit('recovered', state.definition);
                        }
                    }
                } else if (state.phase === 'cooldown') {
                    state.timerMs -= dt;
                    if (state.timerMs <= 0) state.phase = 'armed';
                }
            }
            return fatalHits;
        }

        function setDebugVisible(enabled) {
            debugVisible = Boolean(enabled);
            for (const state of states) state.debugGroup.visible = debugVisible;
            return debugVisible;
        }
        function dispose() {
            for (const state of states) {
                scene.remove(state.group);
                scene.remove(state.debugGroup);
            }
            for (const geometry of [
                voidGeometry, plateTopGeometry, plateBodyGeometry,
                debugPlaneGeometry, debugBarGeometry
            ]) geometry.dispose();
            voidMaterial.dispose();
            for (const materials of variantCache.values()) {
                for (const material of Object.values(materials)) material.dispose();
            }
            debugMarkerMaterial.dispose();
            debugCrossMaterial.dispose();
            variantCache.clear();
            states.length = 0;
        }
        return Object.freeze({
            update, setDebugVisible, dispose,
            inspect() {
                return states.map(state => ({
                    id: state.definition.id, zoneId: state.definition.zoneId,
                    variantId: state.definition.variantId,
                    tileX: state.definition.tileX, tileY: state.definition.tileY,
                    phase: state.phase, timerMs: state.timerMs, tileVisible: state.plate.visible,
                    plateTiltX: state.plate.rotation.x, plateTiltZ: state.plate.rotation.z,
                    plateOffsetX: state.plate.position.x, plateOffsetZ: state.plate.position.z,
                    shaftVisible: state.shaft.visible,
                    debugVisible: state.debugGroup.visible,
                    floorTileHidden: state.floorTileHidden
                }));
            }
        });
    }

    const api = Object.freeze({
        TYPE_WALL_DART,
        TYPE_FALLING_FLOOR,
        DEFAULT_VARIANT,
        DEFAULTS,
        VARIANTS,
        PIT_VARIANTS,
        createPlan,
        getWallDartAudibilityGain,
        createPitPlan,
        createRuntime,
        createPitRuntime,
        segmentIntersectsAabb,
        tileOverlapsUpperWallSegment,
        allRoomsReachableWithoutPits
    });
    root.DungeonHazards = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
