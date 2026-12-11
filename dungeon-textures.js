(function attachDungeonTextures(root) {
    const WORLD_SCALE = root.BlackKnightWorldScale;
    if (!WORLD_SCALE) throw new Error('Character-based world scale must load before dungeon textures.');
    const FLOOR_PATTERN = Object.freeze({
        textureWidth: 1024,
        textureHeight: 1024,
        averageCourseHeight: 72,
        averageStoneWidth: 82
    });

    const WALL_PATTERN = Object.freeze({
        bricksPerTile: 3,
        courses: 8,
        textureWidth: 2048,
        textureHeight: 512,
        targetScreenRatio: 2,
        depthOverCharacter: WORLD_SCALE.UPPER_WALL_DEPTH_OVER_CHARACTER
    });

    const WALL_EDGE_PATTERN = Object.freeze({
        bricksPerTile: 2,
        tilesPerTexture: 16,
        courses: 1,
        textureWidth: 2048,
        textureHeight: 36
    });

    const DIVIDER_PATTERN = Object.freeze({
        bricksPerTile: 3,
        tilesPerTexture: 8,
        courses: 1,
        textureWidth: 1024,
        textureHeight: 21,
        targetScreenRatio: 2
    });

    const CORNER_PATTERN = Object.freeze({
        textureWidth: DIVIDER_PATTERN.textureHeight,
        textureHeight: DIVIDER_PATTERN.textureHeight
    });

    function hash32(x, y, seed) {
        return (Math.imul(x + 31, 374761393) ^
            Math.imul(y + 17, 668265263) ^
            Math.imul(seed ^ 0x5bd1e995, 2246822519)) >>> 0;
    }

    function createPixels(width, height, color) {
        const data = new Uint8Array(width * height * 4);
        for (let i = 0; i < width * height; i++) {
            const offset = i * 4;
            data[offset] = color[0];
            data[offset + 1] = color[1];
            data[offset + 2] = color[2];
            data[offset + 3] = 255;
        }
        return data;
    }

    function pixel(data, width, height, x, y, color) {
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const offset = (y * width + x) * 4;
        data[offset] = color[0];
        data[offset + 1] = color[1];
        data[offset + 2] = color[2];
        data[offset + 3] = 255;
    }

    function rect(data, width, height, x, y, w, h, color) {
        const left = Math.max(0, Math.floor(x));
        const top = Math.max(0, Math.floor(y));
        const right = Math.min(width, Math.ceil(x + w));
        const bottom = Math.min(height, Math.ceil(y + h));
        for (let py = top; py < bottom; py++) {
            for (let px = left; px < right; px++) pixel(data, width, height, px, py, color);
        }
    }

    const STONE_TONE_PALETTES = Object.freeze({
        floor: Object.freeze([57, 65, 71]),
        wall: Object.freeze([106, 114, 121]),
        divider: Object.freeze([102, 110, 117]),
        corner: Object.freeze([101, 109, 116])
    });

    function stoneShade(hash, palette) {
        const base = palette[(hash >>> 4) % palette.length];
        return base + ((hash >>> 12) % 5) - 2;
    }

    function createStoneRandom(seed) {
        let state = seed >>> 0;
        return function nextRandom() {
            state = (state + 0x6d2b79f5) >>> 0;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    // Smooth value noise lives in each brick's own rotated space. This creates
    // broad worn patches without a visible grid or repeated fractal pattern.
    function sampleStoneReliefNoise(x, y, seed) {
        const cellX = Math.floor(x);
        const cellY = Math.floor(y);
        const fractionX = x - cellX;
        const fractionY = y - cellY;
        const smoothX = fractionX * fractionX * (3 - 2 * fractionX);
        const smoothY = fractionY * fractionY * (3 - 2 * fractionY);
        const valueAt = (sampleX, sampleY) =>
            hash32(sampleX, sampleY, seed) / 4294967295;
        const top = valueAt(cellX, cellY) * (1 - smoothX) +
            valueAt(cellX + 1, cellY) * smoothX;
        const bottom = valueAt(cellX, cellY + 1) * (1 - smoothX) +
            valueAt(cellX + 1, cellY + 1) * smoothX;
        return top * (1 - smoothY) + bottom * smoothY;
    }

    function appendStoneLine(points, start, end) {
        let x = Math.round(start.x);
        let y = Math.round(start.y);
        const targetX = Math.round(end.x);
        const targetY = Math.round(end.y);
        const dx = Math.abs(targetX - x);
        const sx = x < targetX ? 1 : -1;
        const dy = -Math.abs(targetY - y);
        const sy = y < targetY ? 1 : -1;
        let error = dx + dy;

        while (true) {
            const previous = points[points.length - 1];
            if (!previous || previous.x !== x || previous.y !== y) {
                points.push({ x, y });
            }
            if (x === targetX && y === targetY) break;
            const doubledError = error * 2;
            if (doubledError >= dy) {
                error += dy;
                x += sx;
            }
            if (doubledError <= dx) {
                error += dx;
                y += sy;
            }
        }
    }

    function createIrregularStonePath(start, end, random, amplitude = 1.7) {
        const deltaX = end.x - start.x;
        const deltaY = end.y - start.y;
        const length = Math.hypot(deltaX, deltaY);
        const segments = Math.max(2, Math.min(18, Math.ceil(length / (2.8 + random() * 1.4))));
        const normalX = length > 0 ? -deltaY / length : 0;
        const normalY = length > 0 ? deltaX / length : 1;
        const points = [];
        let previous = start;

        for (let index = 1; index <= segments; index++) {
            const progress = index / segments;
            const envelope = Math.sin(progress * Math.PI);
            const offset = index === segments
                ? 0
                : (random() * 2 - 1) * amplitude * envelope;
            const next = {
                x: start.x + deltaX * progress + normalX * offset,
                y: start.y + deltaY * progress + normalY * offset
            };
            appendStoneLine(points, previous, next);
            previous = next;
        }
        return points;
    }

    function createStoneFracturePaths(x, y, width, height, hash) {
        const random = createStoneRandom(hash ^ 0x4f1bbcdc);
        const inset = 1.5;
        const left = x + inset;
        const right = x + width - 1 - inset;
        const top = y + inset;
        const bottom = y + height - 1 - inset;
        const center = {
            x: left + (right - left) * (0.28 + random() * 0.44),
            y: top + (bottom - top) * (0.28 + random() * 0.44)
        };
        const angle = random() * Math.PI;
        const direction = { x: Math.cos(angle), y: Math.sin(angle) };
        let minimum = -Infinity;
        let maximum = Infinity;

        for (const [position, delta, low, high] of [
            [center.x, direction.x, left, right],
            [center.y, direction.y, top, bottom]
        ]) {
            if (Math.abs(delta) < 0.0001) continue;
            const first = (low - position) / delta;
            const second = (high - position) / delta;
            minimum = Math.max(minimum, Math.min(first, second));
            maximum = Math.min(maximum, Math.max(first, second));
        }

        const start = {
            x: center.x + direction.x * minimum,
            y: center.y + direction.y * minimum
        };
        const end = {
            x: center.x + direction.x * maximum,
            y: center.y + direction.y * maximum
        };
        const mainPath = createIrregularStonePath(start, end, random, 1.5 + random() * 1.8);
        const paths = [mainPath];

        if (random() < 0.34 && mainPath.length > 7) {
            const branchIndex = Math.floor(mainPath.length * (0.24 + random() * 0.52));
            const origin = mainPath[branchIndex];
            const mainAngle = Math.atan2(direction.y, direction.x);
            const branchAngle = mainAngle +
                (random() < 0.5 ? -1 : 1) * (0.62 + random() * 0.75);
            const branchLength = Math.min(
                Math.min(width, height) * (0.34 + random() * 0.18),
                5 + random() * 8
            );
            const branchEnd = {
                x: Math.max(left, Math.min(right,
                    origin.x + Math.cos(branchAngle) * branchLength)),
                y: Math.max(top, Math.min(bottom,
                    origin.y + Math.sin(branchAngle) * branchLength))
            };
            if (Math.hypot(branchEnd.x - origin.x, branchEnd.y - origin.y) >= 3) {
                paths.push(createIrregularStonePath(
                    origin, branchEnd, random, 1.1 + random() * 1.1
                ));
            }
        }
        return paths;
    }

    function createStoneChip(x, y, width, height, random) {
        const edge = Math.floor(random() * 4);
        const alongLength = edge < 2 ? width : height;
        const span = Math.min(alongLength - 8, 3 + Math.floor(random() * 5));
        if (span < 3) return null;

        const start = 4 + Math.floor(random() * Math.max(1, alongLength - span - 8));
        const peak = Math.floor(random() * (span + 1));
        const cut = [];
        const rim = [];

        for (let index = 0; index <= span; index++) {
            const distanceFromPeak = Math.abs(index - peak);
            const irregularTaper = Math.max(0.18, 1 - distanceFromPeak / (span * 0.78 + 1));
            let depth = 1 + Math.floor(random() * 2 + irregularTaper * (1 + random() * 2));
            if (index === peak) depth += 1 + Math.floor(random() * 2);
            if (random() < 0.18) depth = Math.max(1, depth - 1);
            depth = Math.min(5, depth);

            const along = start + index;
            for (let inward = 0; inward < depth; inward++) {
                let pointOnCut;
                let pointOnRim;
                if (edge === 0) {
                    pointOnCut = { x: x + along, y: y + 1 + inward };
                    pointOnRim = { x: x + along, y: y + 1 + depth };
                } else if (edge === 1) {
                    pointOnCut = { x: x + along, y: y + height - 2 - inward };
                    pointOnRim = { x: x + along, y: y + height - 2 - depth };
                } else if (edge === 2) {
                    pointOnCut = { x: x + 1 + inward, y: y + along };
                    pointOnRim = { x: x + 1 + depth, y: y + along };
                } else {
                    pointOnCut = { x: x + width - 2 - inward, y: y + along };
                    pointOnRim = { x: x + width - 2 - depth, y: y + along };
                }
                cut.push(pointOnCut);
                if (inward === depth - 1 && random() > 0.22) rim.push(pointOnRim);
            }
        }
        return { pixels: cut, rim };
    }

    function getStoneFeatureLayout(x, y, width, height, hash) {
        // Keep feature decisions independent of the repeating masonry grid.
        const stoneX = Math.floor(x);
        const stoneY = Math.floor(y);
        const stoneWidth = Math.max(1, Math.ceil(x + width) - stoneX);
        const stoneHeight = Math.max(1, Math.ceil(y + height) - stoneY);
        const featureSeed = hash32(
            Math.round(stoneWidth),
            Math.round(stoneHeight),
            hash ^ 0xa511e9b3
        );
        const random = createStoneRandom(featureSeed);
        const pitCount = random() < 0.07 ? 1 : 0;
        const pits = [];

        for (let index = 0; index < pitCount; index++) {
            const usableWidth = Math.max(1, Math.floor(stoneWidth - 12));
            const usableHeight = Math.max(1, Math.floor(stoneHeight - 12));
            pits.push({
                x: Math.floor(stoneX + 6 + random() * usableWidth),
                y: Math.floor(stoneY + 6 + random() * usableHeight),
                radius: random() < 0.72 ? 1 : 2
            });
        }

        const damageRoll = random();
        let fracture = null;
        let crack = null;
        const canCrack = stoneWidth >= 16 && stoneHeight >= 14;

        if (canCrack && damageRoll < 0.022) {
            fracture = {
                paths: createStoneFracturePaths(
                    stoneX, stoneY, stoneWidth, stoneHeight, featureSeed
                )
            };
        } else if (canCrack && damageRoll < 0.067) {
            const start = {
                x: stoneX + stoneWidth * (0.18 + random() * 0.64),
                y: stoneY + stoneHeight * (0.18 + random() * 0.64)
            };
            const angle = random() * Math.PI * 2;
            const length = Math.min(
                4 + random() * 8,
                Math.min(stoneWidth, stoneHeight) * (0.32 + random() * 0.12)
            );
            const end = {
                x: Math.max(stoneX + 3, Math.min(stoneX + stoneWidth - 4,
                    start.x + Math.cos(angle) * length)),
                y: Math.max(stoneY + 3, Math.min(stoneY + stoneHeight - 4,
                    start.y + Math.sin(angle) * length))
            };
            crack = createIrregularStonePath(start, end, random, 1.0 + random() * 1.1);
        }

        const chips = [];
        if (!fracture && !crack && stoneWidth >= 14 && stoneHeight >= 12 &&
            random() < 0.008) {
            const chip = createStoneChip(
                stoneX, stoneY, stoneWidth, stoneHeight, random
            );
            if (chip) chips.push(chip);
        }

        return { pits, chips, crack, fracture };
    }

    function adjustStoneHeight(data, width, height, x, y, amount) {
        const px = Math.round(x);
        const py = Math.round(y);
        if (px < 0 || py < 0 || px >= width || py >= height) return;
        const offset = (py * width + px) * 4;
        const value = Math.max(18, Math.min(255, data[offset] + amount));
        pixel(data, width, height, px, py, [value, value, value]);
    }

    function writeStonePathColor(data, width, height, path, shade, depth, hash) {
        if (!path || path.length < 2) return;
        const preferredSide = (hash & 1) === 0 ? 1 : -1;

        for (let index = 0; index < path.length; index++) {
            const pointOnCrack = path[index];
            const previous = path[Math.max(0, index - 1)];
            const next = path[Math.min(path.length - 1, index + 1)];
            const tangentX = next.x - previous.x;
            const tangentY = next.y - previous.y;
            const length = Math.hypot(tangentX, tangentY) || 1;
            const normalX = -tangentY / length;
            const normalY = tangentX / length;
            const sideX = Math.round(normalX * preferredSide);
            const sideY = Math.round(normalY * preferredSide);
            const oppositeX = -sideX;
            const oppositeY = -sideY;

            pixel(data, width, height, pointOnCrack.x, pointOnCrack.y, [
                Math.max(10, shade - depth),
                Math.max(12, shade - depth + 2),
                Math.max(15, shade - depth + 5)
            ]);
            if ((index & 1) === 0) {
                pixel(data, width, height,
                    pointOnCrack.x + oppositeX,
                    pointOnCrack.y + oppositeY,
                    [Math.max(18, shade - 31), Math.max(20, shade - 29), Math.max(23, shade - 25)]);
            }
            if (index % 3 === 0) {
                pixel(data, width, height,
                    pointOnCrack.x + sideX,
                    pointOnCrack.y + sideY,
                    [shade + 9, shade + 10, shade + 12]);
            }
        }
    }

    function writeFractureColor(data, width, height, fracture, shade, hash) {
        if (!fracture) return;
        fracture.paths.forEach((path, index) => {
            writeStonePathColor(data, width, height, path, shade, 58, hash + index * 97);
        });
    }

    function writeStoneColorDetails(data, width, height, x, y, stoneWidth, stoneHeight, hash, shade) {
        const features = getStoneFeatureLayout(x, y, stoneWidth, stoneHeight, hash);
        for (const pit of features.pits) {
            pixel(data, width, height, pit.x, pit.y, [shade - 25, shade - 24, shade - 21]);
            pixel(data, width, height, pit.x - 1, pit.y, [shade - 9, shade - 8, shade - 5]);
            pixel(data, width, height, pit.x, pit.y - 1, [shade + 7, shade + 8, shade + 11]);
        }
        for (const chip of features.chips) {
            for (const pointOnChip of chip.pixels) {
                pixel(data, width, height, pointOnChip.x, pointOnChip.y, [28, 30, 34]);
            }
            for (const pointOnRim of chip.rim) {
                pixel(data, width, height, pointOnRim.x, pointOnRim.y,
                    [shade + 13, shade + 14, shade + 17]);
            }
        }
        if (features.crack) {
            writeStonePathColor(data, width, height, features.crack, shade, 45, hash);
        }
        writeFractureColor(data, width, height, features.fracture, shade, hash);
    }

    function writeStoneFaceHeight(data, width, height, x, y, stoneWidth, stoneHeight, hash, baseHeight) {
        const startX = Math.floor(x + 3);
        const endX = Math.ceil(x + stoneWidth - 3);
        const startY = Math.floor(y + 3);
        const endY = Math.ceil(y + stoneHeight - 3);
        const tiltX = ((hash >>> 4) % 25) - 12;
        const tiltY = ((hash >>> 10) % 25) - 12;

        for (let py = startY; py < endY; py++) {
            const fy = (py - y) / Math.max(1, stoneHeight - 1) - 0.5;
            for (let px = startX; px < endX; px++) {
                const fx = (px - x) / Math.max(1, stoneWidth - 1) - 0.5;
                const wrappedX = (px % width + width) % width;
                const wrappedY = (py % height + height) % height;
                const grainHash = hash32(Math.floor(wrappedX / 2), Math.floor(wrappedY / 2), hash ^ 0x6d2b79f5);
                const grain = ((grainHash >>> 6) % 5) - 2;
                const value = Math.max(0, Math.min(255,
                    Math.round(baseHeight + tiltX * fx + tiltY * fy + grain)));
                pixel(data, width, height, px, py, [value, value, value]);
            }
        }

        const features = getStoneFeatureLayout(x, y, stoneWidth, stoneHeight, hash);
        for (const pit of features.pits) {
            const radius = pit.radius + 0.35;
            for (let dy = -pit.radius; dy <= pit.radius; dy++) {
                for (let dx = -pit.radius; dx <= pit.radius; dx++) {
                    const distance = Math.hypot(dx, dy);
                    if (distance > radius) continue;
                    const px = pit.x + dx;
                    const py = pit.y + dy;
                    if (px < 0 || py < 0 || px >= width || py >= height) continue;
                    const depression = Math.round((1 - distance / (radius + 0.001)) * 38);
                    const rim = distance > pit.radius - 0.8 ? 7 : 0;
                    adjustStoneHeight(data, width, height, px, py, -depression + rim);
                }
            }
        }
        for (const chip of features.chips) {
            for (const pointOnChip of chip.pixels) {
                adjustStoneHeight(data, width, height,
                    pointOnChip.x, pointOnChip.y, -82);
            }
            for (const pointOnRim of chip.rim) {
                adjustStoneHeight(data, width, height,
                    pointOnRim.x, pointOnRim.y, 13);
            }
        }

        const applyCrackHeight = (path, depth, pathHash) => {
            if (!path || path.length < 2) return;
            const preferredSide = (pathHash & 1) === 0 ? 1 : -1;
            for (let index = 0; index < path.length; index++) {
                const pointOnCrack = path[index];
                const previous = path[Math.max(0, index - 1)];
                const next = path[Math.min(path.length - 1, index + 1)];
                const tangentX = next.x - previous.x;
                const tangentY = next.y - previous.y;
                const length = Math.hypot(tangentX, tangentY) || 1;
                const normalX = -tangentY / length;
                const normalY = tangentX / length;
                const sideX = Math.round(normalX * preferredSide);
                const sideY = Math.round(normalY * preferredSide);

                adjustStoneHeight(data, width, height,
                    pointOnCrack.x, pointOnCrack.y, -depth);
                if ((index & 1) === 0) {
                    adjustStoneHeight(data, width, height,
                        pointOnCrack.x + sideX,
                        pointOnCrack.y + sideY,
                        Math.max(7, Math.round(depth * 0.12)));
                }
                if (index % 3 === 0) {
                    adjustStoneHeight(data, width, height,
                        pointOnCrack.x - sideX,
                        pointOnCrack.y - sideY,
                        -Math.round(depth * 0.22));
                }
            }
        };

        applyCrackHeight(features.crack, 56, hash);
        if (features.fracture) {
            features.fracture.paths.forEach((path, index) => {
                applyCrackHeight(path, 116, hash + index * 97);
            });
        }
    }

    function createStonePolygon(x, y, width, height, random) {
        const insetLeft = 1.5 + random() * 3.0;
        const insetRight = 1.5 + random() * 3.0;
        const insetTop = 1.5 + random() * 2.5;
        const insetBottom = 1.5 + random() * 2.5;
        const corners = [
            { x: x + insetLeft + random() * 2, y: y + insetTop + random() * 1.5 },
            { x: x + width - insetRight, y: y + insetTop + (random() - 0.5) * 3 },
            { x: x + width - insetRight + (random() - 0.5) * 3, y: y + height - insetBottom },
            { x: x + insetLeft + (random() - 0.5) * 3, y: y + height - insetBottom + (random() - 0.5) * 2 }
        ];
        const points = [];

        for (let side = 0; side < corners.length; side++) {
            const start = corners[side];
            const end = corners[(side + 1) % corners.length];
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const length = Math.hypot(dx, dy) || 1;
            const normal = { x: -dy / length, y: dx / length };
            const segments = 1 + Math.floor(random() * 3);

            for (let step = 0; step < segments; step++) {
                const progress = step / segments;
                const envelope = Math.sin(progress * Math.PI);
                const offset = (random() - 0.5) * (3.0 + random() * 4.5) * envelope;
                points.push({
                    x: start.x + dx * progress + normal.x * offset,
                    y: start.y + dy * progress + normal.y * offset
                });
            }
        }

        const angle = (random() - 0.5) * 0.12;
        const cosine = Math.cos(angle);
        const sine = Math.sin(angle);
        const centerX = x + width * 0.5;
        const centerY = y + height * 0.5;
        return points.map(point => {
            const dx = point.x - centerX;
            const dy = point.y - centerY;
            return {
                x: centerX + dx * cosine - dy * sine,
                y: centerY + dx * sine + dy * cosine
            };
        });
    }

    function createRoundedStonePolygon(
        x, y, width, height, random, rounding = 0.22,
        insetProfile = null, rotationAmplitude = 0.09
    ) {
        const horizontalMin = insetProfile?.horizontalMin ?? 1.4;
        const horizontalRange = insetProfile?.horizontalRange ?? 2.2;
        const verticalMin = insetProfile?.verticalMin ?? 1.1;
        const verticalRange = insetProfile?.verticalRange ?? 1.8;
        const insetLeft = horizontalMin + random() * horizontalRange;
        const insetRight = horizontalMin + random() * horizontalRange;
        const insetTop = verticalMin + random() * verticalRange;
        const insetBottom = verticalMin + random() * verticalRange;
        const left = x + insetLeft;
        const right = x + width - insetRight;
        const top = y + insetTop;
        const bottom = y + height - insetBottom;
        const maximumRadius = Math.max(1.5, Math.min(
            height * rounding,
            (right - left) * 0.14
        ));
        const radii = Array.from(
            { length: 4 },
            () => maximumRadius * (0.76 + random() * 0.46)
        );
        const [topLeftRadius, topRightRadius, bottomRightRadius, bottomLeftRadius] = radii;
        const points = [];

        const appendSoftEdge = (start, end, amplitude) => {
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const length = Math.hypot(dx, dy) || 1;
            const normal = { x: dy / length, y: -dx / length };
            const segments = Math.max(1, Math.min(4, Math.round(length / 9)));

            for (let step = 0; step < segments; step++) {
                const progress = step / segments;
                const envelope = Math.sin(progress * Math.PI);
                const offset = (random() - 0.5) * 2 * amplitude * envelope;
                points.push({
                    x: start.x + dx * progress + normal.x * offset,
                    y: start.y + dy * progress + normal.y * offset
                });
            }
        };

        const appendRoundedCorner = (center, radius, startAngle, endAngle) => {
            const segments = 4;
            for (let step = 0; step < segments; step++) {
                const progress = step / segments;
                const angle = startAngle + (endAngle - startAngle) * progress;
                const softVariation = 1 + (random() - 0.5) * 0.055 *
                    Math.sin(progress * Math.PI);
                const localRadius = radius * softVariation;
                points.push({
                    x: center.x + Math.cos(angle) * localRadius,
                    y: center.y + Math.sin(angle) * localRadius
                });
            }
        };

        const topLeftTop = { x: left + topLeftRadius, y: top };
        const topRightTop = { x: right - topRightRadius, y: top };
        appendSoftEdge(topLeftTop, topRightTop, 0.85);
        appendRoundedCorner(
            { x: right - topRightRadius, y: top + topRightRadius },
            topRightRadius, -Math.PI / 2, 0
        );

        const topRightSide = { x: right, y: top + topRightRadius };
        const bottomRightSide = { x: right, y: bottom - bottomRightRadius };
        appendSoftEdge(topRightSide, bottomRightSide, 0.48);
        appendRoundedCorner(
            { x: right - bottomRightRadius, y: bottom - bottomRightRadius },
            bottomRightRadius, 0, Math.PI / 2
        );

        const bottomRightBottom = { x: right - bottomRightRadius, y: bottom };
        const bottomLeftBottom = { x: left + bottomLeftRadius, y: bottom };
        appendSoftEdge(bottomRightBottom, bottomLeftBottom, 0.85);
        appendRoundedCorner(
            { x: left + bottomLeftRadius, y: bottom - bottomLeftRadius },
            bottomLeftRadius, Math.PI / 2, Math.PI
        );

        const bottomLeftSide = { x: left, y: bottom - bottomLeftRadius };
        const topLeftSide = { x: left, y: top + topLeftRadius };
        appendSoftEdge(bottomLeftSide, topLeftSide, 0.48);
        appendRoundedCorner(
            { x: left + topLeftRadius, y: top + topLeftRadius },
            topLeftRadius, Math.PI, Math.PI * 1.5
        );

        const angle = (random() - 0.5) * rotationAmplitude;
        const cosine = Math.cos(angle);
        const sine = Math.sin(angle);
        const centerX = x + width * 0.5;
        const centerY = y + height * 0.5;
        return points.map(point => {
            const dx = point.x - centerX;
            const dy = point.y - centerY;
            return {
                x: centerX + dx * cosine - dy * sine,
                y: centerY + dx * sine + dy * cosine
            };
        });
    }

    function applyStoneNotch(polygon, hash) {
        if (!polygon || polygon.length < 6) return polygon;
        const random = createStoneRandom(hash ^ 0x713b4a21);
        const edgeIndex = Math.floor(random() * polygon.length);
        const start = polygon[edgeIndex];
        const end = polygon[(edgeIndex + 1) % polygon.length];
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.hypot(dx, dy);
        if (length < 7) return polygon;

        const tangent = { x: dx / length, y: dy / length };
        // The generated polygon is clockwise in screen coordinates.
        const inward = { x: -tangent.y, y: tangent.x };
        const centerT = 0.34 + random() * 0.32;
        const halfT = 0.09 + random() * 0.08;
        const firstT = Math.max(0.08, centerT - halfT);
        const lastT = Math.min(0.92, centerT + halfT);
        const depth = 2.5 + random() * 3.5;
        const pointAt = t => ({
            x: start.x + dx * t,
            y: start.y + dy * t
        });
        const first = pointAt(firstT);
        const last = pointAt(lastT);
        const firstLip = {
            x: first.x + inward.x * depth * (0.25 + random() * 0.3),
            y: first.y + inward.y * depth * (0.25 + random() * 0.3)
        };
        const deepPoint = {
            x: (first.x + last.x) * 0.5 + inward.x * depth * (1.0 + random() * 0.35) +
                tangent.x * (random() - 0.5) * depth * 0.45,
            y: (first.y + last.y) * 0.5 + inward.y * depth * (1.0 + random() * 0.35) +
                tangent.y * (random() - 0.5) * depth * 0.45
        };
        const lastLip = {
            x: last.x + inward.x * depth * (0.3 + random() * 0.25),
            y: last.y + inward.y * depth * (0.3 + random() * 0.25)
        };
        const result = [];
        for (let index = 0; index < polygon.length; index++) {
            result.push(polygon[index]);
            if (index === edgeIndex) {
                result.push(first, firstLip, deepPoint, lastLip, last);
            }
        }
        return result;
    }

    function createPolygonFracturePaths(polygon, hash) {
        if (!polygon || polygon.length < 6) return [];
        const random = createStoneRandom(hash ^ 0x4f1bbcdc);
        const center = polygon.reduce(
            (sum, point) => ({ x: sum.x + point.x / polygon.length, y: sum.y + point.y / polygon.length }),
            { x: 0, y: 0 }
        );
        const angle = random() * Math.PI;
        const direction = { x: Math.cos(angle), y: Math.sin(angle) };
        const intersections = [];

        for (let index = 0; index < polygon.length; index++) {
            const a = polygon[index];
            const b = polygon[(index + 1) % polygon.length];
            const edge = { x: b.x - a.x, y: b.y - a.y };
            const denominator = direction.x * edge.y - direction.y * edge.x;
            if (Math.abs(denominator) < 1e-5) continue;
            const relative = { x: a.x - center.x, y: a.y - center.y };
            const alongLine = (relative.x * edge.y - relative.y * edge.x) / denominator;
            const alongEdge = (relative.x * direction.y - relative.y * direction.x) / denominator;
            if (alongEdge < -1e-5 || alongEdge > 1.00001) continue;
            intersections.push({
                distance: alongLine,
                point: {
                    x: center.x + direction.x * alongLine,
                    y: center.y + direction.y * alongLine
                }
            });
        }

        intersections.sort((first, second) => first.distance - second.distance);
        if (intersections.length < 2) return [];
        const start = intersections[0].point;
        const end = intersections[intersections.length - 1].point;
        const paths = [
            createIrregularStonePath(start, end, random, 1.2 + random() * 2.0)
        ];

        if (random() < 0.34 && paths[0].length > 7) {
            const main = paths[0];
            const origin = main[Math.floor(main.length * (0.25 + random() * 0.5))];
            const branchAngle = angle + (random() < 0.5 ? -1 : 1) *
                (0.58 + random() * 0.85);
            const branchLength = 5 + random() * Math.min(12, Math.max(5, Math.min(
                ...polygon.map(point => Math.hypot(point.x - center.x, point.y - center.y))
            ) * 0.65));
            const branchEnd = {
                x: origin.x + Math.cos(branchAngle) * branchLength,
                y: origin.y + Math.sin(branchAngle) * branchLength
            };
            paths.push(createIrregularStonePath(origin, branchEnd, random, 1.0 + random()));
        }
        return paths;
    }

    function createPolygonShortCrack(polygon, hash) {
        if (!polygon || polygon.length < 6) return null;
        const random = createStoneRandom(hash ^ 0x6d2b79f5);
        const center = polygon.reduce(
            (sum, point) => ({ x: sum.x + point.x / polygon.length, y: sum.y + point.y / polygon.length }),
            { x: 0, y: 0 }
        );
        for (let attempt = 0; attempt < 8; attempt++) {
            const start = {
                x: center.x + (random() - 0.5) * 5,
                y: center.y + (random() - 0.5) * 5
            };
            const angle = random() * Math.PI * 2;
            const length = 4 + random() * 11;
            const end = {
                x: start.x + Math.cos(angle) * length,
                y: start.y + Math.sin(angle) * length
            };
            if (isPointInPolygon(end.x, end.y, polygon)) {
                return createIrregularStonePath(start, end, random, 0.8 + random() * 1.3);
            }
        }
        return null;
    }

    function clipStonePathToPolygon(path, polygon) {
        if (!Array.isArray(path) || path.length < 2) return [];
        const result = [];
        let current = [];
        // Leave enough stone around the stroke for its dark groove and
        // tiny raised lip; cracks stop before the mortar gap between blocks.
        const isInsideWithEdgeClearance = point =>
            isPointInPolygon(point.x, point.y, polygon) &&
            distanceToPolygonEdge(point.x, point.y, polygon).distance >= 2.0;

        for (const point of path) {
            if (isInsideWithEdgeClearance(point)) {
                current.push(point);
            } else {
                if (current.length >= 2) result.push(current);
                current = [];
            }
        }
        if (current.length >= 2) result.push(current);
        return result;
    }

    // Reuse the exact rare-crack decisions and jagged path builders used by
    // the wall texture, but fit the result to an individual polygonal stone.
    // pixelsPerUnit converts the niche's world-space block points into the
    // same local texture-pixel scale used by the wall masonry generator.
    function createStonePolygonDamage(polygon, hash, pixelsPerUnit = 1) {
        if (!Array.isArray(polygon) || polygon.length < 3) {
            return Object.freeze({ type: null, paths: Object.freeze([]) });
        }
        const scale = Number.isFinite(pixelsPerUnit) && pixelsPerUnit > 0
            ? Math.min(128, pixelsPerUnit) : 1;
        const xs = polygon.map(point => Number(point?.x));
        const ys = polygon.map(point => Number(point?.y));
        if (!xs.every(Number.isFinite) || !ys.every(Number.isFinite)) {
            return Object.freeze({ type: null, paths: Object.freeze([]) });
        }
        const minX = Math.min(...xs), minY = Math.min(...ys);
        const maxX = Math.max(...xs), maxY = Math.max(...ys);
        const width = (maxX - minX) * scale;
        const height = (maxY - minY) * scale;
        const pixelWidth = Math.max(1, Math.ceil(width));
        const pixelHeight = Math.max(1, Math.ceil(height));
        if (pixelWidth < 16 || pixelHeight < 14) {
            return Object.freeze({ type: null, paths: Object.freeze([]) });
        }

        let localPolygon = polygon.map(point => ({
            x: (point.x - minX) * scale,
            y: (point.y - minY) * scale
        }));
        // The existing path functions expect a polygon with enough vertices
        // to follow an irregular outline. Add collinear edge samples only;
        // the stone's silhouette itself remains unchanged.
        if (localPolygon.length < 6) {
            localPolygon = localPolygon.flatMap((point, index) => {
                const next = localPolygon[(index + 1) % localPolygon.length];
                return [
                    point,
                    { x: (point.x + next.x) * 0.5, y: (point.y + next.y) * 0.5 }
                ];
            });
        }

        const features = getStoneFeatureLayout(0, 0, pixelWidth, pixelHeight, hash);
        let type = null;
        let generatedPaths = [];
        if (features.fracture) {
            type = 'fracture';
            generatedPaths = createPolygonFracturePaths(localPolygon, hash);
        } else if (features.crack) {
            type = 'crack';
            const path = createPolygonShortCrack(localPolygon, hash);
            if (path) generatedPaths = [path];
        }

        const paths = generatedPaths.flatMap(path =>
            clipStonePathToPolygon(path, localPolygon)
        ).map(path => Object.freeze(path.map(point => Object.freeze({
            x: minX + point.x / scale,
            y: minY + point.y / scale
        }))));
        return Object.freeze({
            type: paths.length ? type : null,
            paths: Object.freeze(paths)
        });
    }

    function isPointInPolygon(x, y, polygon) {
        let inside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const a = polygon[i];
            const b = polygon[j];
            const crosses = (a.y > y) !== (b.y > y) &&
                x < (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1e-9) + a.x;
            if (crosses) inside = !inside;
        }
        return inside;
    }

    function distanceToPolygonEdge(x, y, polygon) {
        let minimumSquared = Infinity;
        let nearestNormal = { x: 0, y: -1 };
        for (let index = 0; index < polygon.length; index++) {
            const a = polygon[index];
            const b = polygon[(index + 1) % polygon.length];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const lengthSquared = dx * dx + dy * dy || 1;
            const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared));
            const nearestX = a.x + dx * t;
            const nearestY = a.y + dy * t;
            const deltaX = x - nearestX;
            const deltaY = y - nearestY;
            const squared = deltaX * deltaX + deltaY * deltaY;
            if (squared < minimumSquared) {
                minimumSquared = squared;
                const length = Math.hypot(dx, dy) || 1;
                nearestNormal = { x: dy / length, y: -dx / length };
            }
        }
        return { distance: Math.sqrt(minimumSquared), normal: nearestNormal };
    }

    function createStoneWeatheringPatches(width, height, hash) {
        const random = createStoneRandom(hash ^ 0x4a71c2d9);
        const roll = random();
        const count = roll < 0.57 ? 0 : roll < 0.95 ? 1 : 2;
        const patches = [];

        for (let index = 0; index < count; index++) {
            patches.push({
                x: width * (0.18 + random() * 0.64),
                y: height * (0.18 + random() * 0.64),
                radiusX: Math.min(width * 0.22, 3.2 + random() * 4.5),
                radiusY: Math.min(height * 0.23, 1.4 + random() * 2.0),
                angle: (random() - 0.5) * 1.45,
                depth: 7 + random() * 13
            });
        }
        return patches;
    }

    function createIrregularCourseLayout(width, height, seed, profile) {
        const random = createStoneRandom(seed ^ profile.salt);
        const rowCount = Math.max(1, Math.round(height / profile.averageCourseHeight));
        const rowWeights = Array.from({ length: rowCount }, () => 0.78 + random() * 0.44);
        const rowWeightSum = rowWeights.reduce((sum, value) => sum + value, 0);
        const stones = [];
        const tileAlignedLayout = Number.isInteger(profile.bricksPerTile) &&
            Number.isInteger(profile.tilesPerTexture) &&
            profile.bricksPerTile > 0 && profile.tilesPerTexture > 0;
        const segmentCount = tileAlignedLayout ? profile.tilesPerTexture : 1;
        const stonesPerSegment = tileAlignedLayout
            ? profile.bricksPerTile
            : Math.max(2, Math.round(width / profile.averageStoneWidth));
        let y = 0;

        for (let row = 0; row < rowCount; row++) {
            const rowHeight = row === rowCount - 1
                ? height - y
                : height * rowWeights[row] / rowWeightSum;

            for (let segment = 0; segment < segmentCount; segment++) {
                const segmentStart = width * segment / segmentCount;
                const segmentWidth = width / segmentCount;
                const weights = Array.from(
                    { length: stonesPerSegment }, () => 0.68 + random() * 0.64
                );
                const weightSum = weights.reduce((sum, value) => sum + value, 0);
                // Contour runs start and end on tile joints; no brick is cut
                // by a dungeon corner or by the end of a straight wall segment.
                const rowOffset = tileAlignedLayout
                    ? 0
                    : random() * profile.averageStoneWidth;
                let x = segmentStart + rowOffset;

                for (let column = 0; column < stonesPerSegment; column++) {
                    const stoneWidth = segmentWidth * weights[column] / weightSum;
                    const stoneColumn = segment * stonesPerSegment + column;
                    const stoneHash = hash32(row + 17, stoneColumn + 29, seed ^ profile.salt);
                    const stoneRandom = createStoneRandom(stoneHash);
                    let polygon = profile.cornerRounding
                        ? createRoundedStonePolygon(
                            x, y, stoneWidth, rowHeight, stoneRandom,
                            profile.cornerRounding,
                            profile.cornerInsets,
                            profile.cornerRotationAmplitude
                        )
                        : createStonePolygon(x, y, stoneWidth, rowHeight, stoneRandom);
                    const featureLayout = getStoneFeatureLayout(0, 0, stoneWidth, rowHeight, stoneHash);
                    if (featureLayout.chips.length) {
                        polygon = applyStoneNotch(polygon, stoneHash);
                    }
                    const fracturePaths = featureLayout.fracture
                        ? createPolygonFracturePaths(polygon, stoneHash)
                        : [];
                    const crackPath = !fracturePaths.length && featureLayout.crack
                        ? createPolygonShortCrack(polygon, stoneHash)
                        : null;
                    stones.push({
                        x, y, width: stoneWidth, height: rowHeight,
                        polygon, hash: stoneHash,
                        shade: stoneShade(stoneHash, profile.palette),
                        pits: featureLayout.pits,
                        fracturePaths,
                        crackPath,
                        reliefStyle: profile.reliefStyle || null,
                        weatheringPatches: profile.reliefStyle === 'weathered'
                            ? createStoneWeatheringPatches(stoneWidth, rowHeight, stoneHash)
                            : []
                    });
                    x += stoneWidth;
                }
            }
            y += rowHeight;
        }
        return { width, height, stones };
    }

    function getWeatheringPatchInfluence(stone, sampleX, sampleY, offsetX) {
        let depression = 0;
        let rim = 0;
        for (const patch of stone.weatheringPatches || []) {
            const dx = sampleX - offsetX - stone.x - patch.x;
            const dy = sampleY - stone.y - patch.y;
            const cosine = Math.cos(patch.angle);
            const sine = Math.sin(patch.angle);
            const rotatedX = dx * cosine + dy * sine;
            const rotatedY = -dx * sine + dy * cosine;
            const distance = Math.hypot(
                rotatedX / patch.radiusX,
                rotatedY / patch.radiusY
            );
            if (distance < 1) {
                const depth = 1 - distance;
                depression += Math.pow(depth, 1.45) * patch.depth;
            }
            const rimDistance = Math.abs(distance - 1.04);
            rim += Math.max(0, 1 - rimDistance / 0.22) * patch.depth * 0.16;
        }
        return { depression, rim };
    }

    function drawCourseStone(data, width, height, stone, offsetX, mode, seed) {
        const polygon = stone.polygon.map(point => ({ x: point.x + offsetX, y: point.y }));
        const minimumX = Math.max(0, Math.floor(Math.min(...polygon.map(point => point.x))));
        const maximumX = Math.min(width - 1, Math.ceil(Math.max(...polygon.map(point => point.x))));
        const minimumY = Math.max(0, Math.floor(Math.min(...polygon.map(point => point.y))));
        const maximumY = Math.min(height - 1, Math.ceil(Math.max(...polygon.map(point => point.y))));
        const tiltX = ((stone.hash >>> 4) % 19) - 9;
        const tiltY = ((stone.hash >>> 10) % 19) - 9;
        const centerX = stone.x + stone.width * 0.5;
        const centerY = stone.y + stone.height * 0.5;
        const weatheredWall = stone.reliefStyle === 'weathered';
        const reliefAngle = ((stone.hash >>> 12) % 6283) / 1000;
        const reliefCosine = Math.cos(reliefAngle);
        const reliefSine = Math.sin(reliefAngle);

        for (let py = minimumY; py <= maximumY; py++) {
            for (let px = minimumX; px <= maximumX; px++) {
                const sampleX = px + 0.5;
                const sampleY = py + 0.5;
                if (!isPointInPolygon(sampleX, sampleY, polygon)) continue;
                const edge = distanceToPolygonEdge(sampleX, sampleY, polygon);
                const localX = (sampleX - (centerX + offsetX)) / Math.max(1, stone.width);
                const localY = (sampleY - centerY) / Math.max(1, stone.height);
                const broadHash = hash32(Math.floor((sampleX - offsetX) / 9),
                    Math.floor(sampleY / 9), stone.hash ^ 0x6d2b79f5);
                const fineHash = hash32(Math.floor(sampleX - offsetX), Math.floor(sampleY), stone.hash ^ 0x1f123bb5);
                const broadNoise = ((broadHash >>> 7) % 13) - 6;
                const fineNoise = ((fineHash >>> 5) % 7) - 3;
                const wearPatch = ((broadHash >>> 17) % 17) === 0 ? -7 : 0;
                const edgeDistance = edge.distance;
                let broadRelief = 0.5;
                let mediumRelief = 0.5;
                let fineRelief = 0.5;
                let weathering = null;

                if (weatheredWall) {
                    const rotatedX = localX * reliefCosine - localY * reliefSine;
                    const rotatedY = localX * reliefSine + localY * reliefCosine;
                    broadRelief = sampleStoneReliefNoise(
                        rotatedX * 2.4 + 8.3, rotatedY * 1.7 - 4.6,
                        stone.hash ^ 0x2e5b9a17
                    );
                    mediumRelief = sampleStoneReliefNoise(
                        rotatedX * 6.2 - 3.1, rotatedY * 4.4 + 9.7,
                        stone.hash ^ 0x6d2b79f5
                    );
                    fineRelief = sampleStoneReliefNoise(
                        rotatedX * 15.0 + 2.7, rotatedY * 10.5 - 7.2,
                        stone.hash ^ 0x1f123bb5
                    );
                    if (stone.weatheringPatches.length) {
                        weathering = getWeatheringPatchInfluence(
                            stone, sampleX, sampleY, offsetX
                        );
                    }
                }

                if (mode === 'height') {
                    let value;
                    const bevelWidth = weatheredWall ? 4.35 : 5.0;
                    const faceFactor = Math.max(0, Math.min(
                        1, (edgeDistance - 1.05) / 4.8
                    ));
                    if (edgeDistance < 0.85) {
                        value = 35 + edgeDistance * 10;
                    } else if (edgeDistance < bevelWidth) {
                        const bevel = (edgeDistance - 0.85) / (bevelWidth - 0.85);
                        value = 46 + bevel * 145 + broadNoise * 0.35;
                    } else {
                        const layeredRelief = weatheredWall
                            ? (broadRelief - 0.5) * 20 +
                                (mediumRelief - 0.5) * 10 +
                                (fineRelief - 0.5) * 3.5
                            : 0;
                        const wornSurface = weathering
                            ? (weathering.rim - weathering.depression)
                            : 0;
                        value = 196 + tiltX * localX + tiltY * localY +
                            broadNoise * 0.55 + fineNoise * 0.65 + wearPatch * 0.2 +
                            (layeredRelief + wornSurface) * faceFactor;
                    }
                    value = Math.max(0, Math.min(255, Math.round(value)));
                    pixel(data, width, height, px, py, [value, value, value]);
                    continue;
                }

                const shade = stone.shade;
                let variation = broadNoise + fineNoise + wearPatch;
                if (weatheredWall) {
                    variation += (broadRelief - 0.5) * 5 +
                        (mediumRelief - 0.5) * 2.5 +
                        (fineRelief - 0.5) * 1.2;
                    if (weathering) {
                        variation += weathering.rim * 0.55 -
                            weathering.depression * 0.15;
                    }
                }
                if (edgeDistance < 1.0) variation -= 18;
                else if (edgeDistance < 4.8) {
                    const bevel = 1 - (edgeDistance - 1.0) / 3.8;
                    const lightFacing = Math.max(0, -edge.normal.x * 0.35 - edge.normal.y * 0.55);
                    variation += (1 - bevel) * 5 - bevel * 9 + lightFacing * 8;
                }
                const pores = (fineHash & 1023) === 0 ? -12 : 0;
                variation += pores;
                const red = Math.max(12, Math.min(255, shade + variation - 1));
                const green = Math.max(12, Math.min(255, shade + variation));
                const blue = Math.max(12, Math.min(255, shade + variation + 4));
                pixel(data, width, height, px, py, [
                    Math.round(red), Math.round(green), Math.round(blue)
                ]);
            }
        }

        const pathShift = path => path?.map(point => ({ x: point.x + offsetX, y: point.y })) || null;
        if (mode === 'color') {
            for (const pit of stone.pits) {
                const pitX = stone.x + pit.x + offsetX;
                const pitY = stone.y + pit.y;
                for (let dy = -pit.radius; dy <= pit.radius; dy++) {
                    for (let dx = -pit.radius; dx <= pit.radius; dx++) {
                        const distance = Math.hypot(dx, dy);
                        if (distance > pit.radius + 0.35) continue;
                        const x = Math.round(pitX) + dx;
                        const y = Math.round(pitY) + dy;
                        if (x < 0 || y < 0 || x >= width || y >= height ||
                            !isPointInPolygon(x + 0.5, y + 0.5, polygon)) continue;
                        const shade = stone.shade;
                        const dark = distance < 0.65 ? 31 : 0;
                        pixel(data, width, height, x, y, [
                            Math.max(12, shade - 20 - dark),
                            Math.max(14, shade - 18 - dark),
                            Math.max(17, shade - 14 - dark)
                        ]);
                    }
                }
            }
            if (stone.crackPath) {
                writeStonePathColor(data, width, height, pathShift(stone.crackPath), stone.shade, 42, stone.hash);
            }
            if (stone.fracturePaths.length) {
                stone.fracturePaths.forEach((path, index) => {
                    writeStonePathColor(data, width, height, pathShift(path), stone.shade, 62, stone.hash + index * 97);
                });
            }
        } else {
            for (const pit of stone.pits) {
                const pitX = stone.x + pit.x + offsetX;
                const pitY = stone.y + pit.y;
                for (let dy = -pit.radius; dy <= pit.radius; dy++) {
                    for (let dx = -pit.radius; dx <= pit.radius; dx++) {
                        const distance = Math.hypot(dx, dy);
                        if (distance > pit.radius + 0.35) continue;
                        const x = Math.round(pitX) + dx;
                        const y = Math.round(pitY) + dy;
                        if (x < 0 || y < 0 || x >= width || y >= height ||
                            !isPointInPolygon(x + 0.5, y + 0.5, polygon)) continue;
                        const depression = Math.round((1 - distance / (pit.radius + 0.35)) * 34);
                        const offset = (y * width + x) * 4;
                        const value = Math.max(18, data[offset] - depression);
                        pixel(data, width, height, x, y, [value, value, value]);
                    }
                }
            }
            const applyPathHeight = (path, depth, pathHash) => {
                if (!path) return;
                const shifted = pathShift(path);
                const preferredSide = (pathHash & 1) === 0 ? 1 : -1;
                for (let index = 0; index < shifted.length; index++) {
                    const pointOnCrack = shifted[index];
                    const previous = shifted[Math.max(0, index - 1)];
                    const next = shifted[Math.min(shifted.length - 1, index + 1)];
                    const tangentX = next.x - previous.x;
                    const tangentY = next.y - previous.y;
                    const length = Math.hypot(tangentX, tangentY) || 1;
                    const sideX = Math.round((-tangentY / length) * preferredSide);
                    const sideY = Math.round((tangentX / length) * preferredSide);
                    adjustStoneHeight(data, width, height,
                        pointOnCrack.x, pointOnCrack.y, -depth);
                    if ((index & 1) === 0) {
                        adjustStoneHeight(data, width, height,
                            pointOnCrack.x + sideX, pointOnCrack.y + sideY,
                            Math.max(7, Math.round(depth * 0.10)));
                    }
                }
            };
            applyPathHeight(stone.crackPath, 48, stone.hash);
            stone.fracturePaths.forEach((path, index) =>
                applyPathHeight(path, 112, stone.hash + index * 97));
        }
    }

    function createCourseSurfacePixels(width, height, seed, profile, mode) {
        const background = mode === 'height' ? [28, 28, 28] : profile.mortar;
        const data = createPixels(width, height, background);
        const layout = createIrregularCourseLayout(width, height, seed, profile);
        for (const stone of layout.stones) {
            for (const offsetX of [-width, 0, width]) {
                drawCourseStone(data, width, height, stone, offsetX, mode, seed);
            }
        }
        return { width, height, data };
    }

    const FLOOR_MASONRY_PROFILE = Object.freeze({
        averageCourseHeight: FLOOR_PATTERN.averageCourseHeight,
        averageStoneWidth: FLOOR_PATTERN.averageStoneWidth,
        salt: 0x3c6ef372,
        palette: STONE_TONE_PALETTES.floor,
        mortar: [31, 33, 37]
    });
    const WALL_MASONRY_PROFILE = Object.freeze({
        averageCourseHeight: 21,
        averageStoneWidth: 54,
        salt: 0x2c9277b5,
        cornerRounding: 0.17,
        cornerInsets: Object.freeze({
            horizontalMin: 0.55,
            horizontalRange: 0.75,
            verticalMin: 0.55,
            verticalRange: 0.75
        }),
        reliefStyle: 'weathered',
        palette: STONE_TONE_PALETTES.wall,
        mortar: [39, 41, 45]
    });
    const WALL_EDGE_MASONRY_PROFILE = Object.freeze({
        averageCourseHeight: WALL_EDGE_PATTERN.textureHeight,
        averageStoneWidth: WALL_EDGE_PATTERN.textureWidth /
            (WALL_EDGE_PATTERN.tilesPerTexture * WALL_EDGE_PATTERN.bricksPerTile),
        bricksPerTile: WALL_EDGE_PATTERN.bricksPerTile,
        tilesPerTexture: WALL_EDGE_PATTERN.tilesPerTexture,
        salt: 0x71a4c82d,
        cornerRounding: 0.19,
        cornerRotationAmplitude: 0.035,
        cornerInsets: Object.freeze({
            horizontalMin: 1.8,
            horizontalRange: 0.5,
            verticalMin: 0.25,
            verticalRange: 0.5
        }),
        palette: STONE_TONE_PALETTES.wall,
        mortar: [35, 37, 41]
    });
    const DIVIDER_MASONRY_PROFILE = Object.freeze({
        averageCourseHeight: DIVIDER_PATTERN.textureHeight / DIVIDER_PATTERN.courses,
        averageStoneWidth: DIVIDER_PATTERN.textureWidth /
            (DIVIDER_PATTERN.tilesPerTexture * DIVIDER_PATTERN.bricksPerTile),
        bricksPerTile: DIVIDER_PATTERN.bricksPerTile,
        tilesPerTexture: DIVIDER_PATTERN.tilesPerTexture,
        salt: 0x3a6d2f19,
        cornerRounding: 0.22,
        palette: STONE_TONE_PALETTES.divider,
        mortar: [38, 40, 44]
    });

    function createFloorPixels(seed = 0) {
        return createCourseSurfacePixels(
            FLOOR_PATTERN.textureWidth, FLOOR_PATTERN.textureHeight,
            seed, FLOOR_MASONRY_PROFILE, 'color'
        );
    }

    function createFloorHeightPixels(seed = 0) {
        return createCourseSurfacePixels(
            FLOOR_PATTERN.textureWidth, FLOOR_PATTERN.textureHeight,
            seed, FLOOR_MASONRY_PROFILE, 'height'
        );
    }

    function createFloorNormalPixels(seed = 0) {
        return createNormalPixels(createFloorHeightPixels(seed), 2.75);
    }

    function createWallEdgePixels(seed = 0) {
        return createCourseSurfacePixels(
            WALL_EDGE_PATTERN.textureWidth, WALL_EDGE_PATTERN.textureHeight,
            seed, WALL_EDGE_MASONRY_PROFILE, 'color'
        );
    }

    function createWallEdgeHeightPixels(seed = 0) {
        return createCourseSurfacePixels(
            WALL_EDGE_PATTERN.textureWidth, WALL_EDGE_PATTERN.textureHeight,
            seed, WALL_EDGE_MASONRY_PROFILE, 'height'
        );
    }

    function createWallDividerPixels(seed = 0) {
        return createCourseSurfacePixels(
            DIVIDER_PATTERN.textureWidth, DIVIDER_PATTERN.textureHeight,
            seed, DIVIDER_MASONRY_PROFILE, 'color'
        );
    }

    function createWallCornerPixels(seed = 0) {
        const width = CORNER_PATTERN.textureWidth;
        const height = CORNER_PATTERN.textureHeight;
        const mortar = [43, 45, 48];
        const data = createPixels(width, height, mortar);
        const hash = hash32(3, 5, seed);
        const shade = stoneShade(hash, STONE_TONE_PALETTES.corner);
        const inset = 2;
        const size = width - inset * 2;
        rect(data, width, height, inset, inset, size, size,
            [shade, shade + 1, shade + 3]);
        rect(data, width, height, inset, inset, size, 2,
            [shade + 14, shade + 15, shade + 17]);
        rect(data, width, height, inset, inset, 2, size,
            [shade + 8, shade + 9, shade + 11]);
        rect(data, width, height, inset, height - inset - 2, size, 2,
            [shade - 20, shade - 19, shade - 17]);
        rect(data, width, height, width - inset - 2, inset, 2, size,
            [shade - 12, shade - 11, shade - 9]);
        pixel(data, width, height, Math.floor(width / 2), Math.floor(height / 2),
            [shade + 5, shade + 6, shade + 8]);
        writeStoneColorDetails(data, width, height, inset, inset, size, size, hash, shade);
        return { width, height, data };
    }

    function createWallPixels(seed = 0) {
        return createCourseSurfacePixels(
            WALL_PATTERN.textureWidth, WALL_PATTERN.textureHeight,
            seed, WALL_MASONRY_PROFILE, 'color'
        );
    }

    function createWallHeightPixels(seed = 0) {
        return createCourseSurfacePixels(
            WALL_PATTERN.textureWidth, WALL_PATTERN.textureHeight,
            seed, WALL_MASONRY_PROFILE, 'height'
        );
    }

    function createDividerHeightPixels(seed = 0) {
        return createCourseSurfacePixels(
            DIVIDER_PATTERN.textureWidth, DIVIDER_PATTERN.textureHeight,
            seed, DIVIDER_MASONRY_PROFILE, 'height'
        );
    }

    function createCornerHeightPixels(seed = 0) {
        const width = CORNER_PATTERN.textureWidth;
        const height = CORNER_PATTERN.textureHeight;
        const data = createPixels(width, height, [20, 20, 20]);
        const hash = hash32(3, 5, seed);
        const shade = 148 + hash % 9;
        const inset = 2;
        const size = width - inset * 2;
        rect(data, width, height, inset, inset, size, size, [shade, shade, shade]);
        rect(data, width, height, inset, inset, size, 2, [220, 220, 220]);
        rect(data, width, height, inset, inset, 2, size, [184, 184, 184]);
        rect(data, width, height, inset, height - inset - 2, size, 2, [84, 84, 84]);
        rect(data, width, height, width - inset - 2, inset, 2, size, [110, 110, 110]);
        writeStoneFaceHeight(data, width, height, inset, inset, size, size, hash, 159 + (hash % 11));
        return { width, height, data };
    }

    function samplePeriodicStoneGrain(x, y, width, height, seed, cellSize = 6) {
        const cellsX = Math.max(2, Math.round(width / cellSize));
        const cellsY = Math.max(2, Math.round(height / cellSize));
        const gridX = (x / width) * cellsX;
        const gridY = (y / height) * cellsY;
        const baseX = Math.floor(gridX);
        const baseY = Math.floor(gridY);
        const fractionX = gridX - baseX;
        const fractionY = gridY - baseY;
        const smoothX = fractionX * fractionX * (3 - 2 * fractionX);
        const smoothY = fractionY * fractionY * (3 - 2 * fractionY);
        const hashValue = (cellX, cellY) =>
            hash32((cellX + cellsX) % cellsX, (cellY + cellsY) % cellsY, seed) / 4294967295;
        const top = hashValue(baseX, baseY) * (1 - smoothX) +
            hashValue(baseX + 1, baseY) * smoothX;
        const bottom = hashValue(baseX, baseY + 1) * (1 - smoothX) +
            hashValue(baseX + 1, baseY + 1) * smoothX;
        return top * (1 - smoothY) + bottom * smoothY;
    }

    // Roughness follows the stone height layout. Moisture itself is sampled
    // in world space by the surface shader so it cannot repeat with each tile.
    function createSurfaceMaterialMaps(heightMap, seed, layout) {
        const { width, height, data: heightData } = heightMap;
        const roughnessData = createPixels(width, height, [246, 246, 246]);
        const salt = layout.salt >>> 0;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const offset = (y * width + x) * 4;
                const surfaceHeight = heightData[offset];
                const broadGrain = samplePeriodicStoneGrain(
                    x, y, width, height, seed ^ salt ^ 0x6d2b79f5, 11
                );
                const fineGrain = samplePeriodicStoneGrain(
                    x, y, width, height, seed ^ salt ^ 0x1f123bb5, 3
                );
                const grain = Math.floor(
                    (broadGrain * 0.42 + fineGrain * 0.58) * 4294967295
                ) >>> 0;
                let roughness = surfaceHeight < 80
                    ? 246
                    : surfaceHeight < 145
                        ? 218 + (grain % 15)
                        : 190 + (grain % 35);

                // Worn, dry stone is still slightly smoother than fresh rock.
                if (surfaceHeight >= 170 && ((grain >>> 7) & 31) === 0) {
                    roughness = 142 + (grain % 24);
                }
                roughnessData[offset] = roughness;
                roughnessData[offset + 1] = roughness;
                roughnessData[offset + 2] = roughness;
            }
        }

        return { roughness: { width, height, data: roughnessData } };
    }

    function createFloorMaterialMaps(seed = 0) {
        return createSurfaceMaterialMaps(createFloorHeightPixels(seed), seed, {
            salt: 0x1f123bb5
        });
    }

    function createWallMaterialMaps(seed = 0) {
        return createSurfaceMaterialMaps(createWallHeightPixels(seed), seed, {
            salt: 0x2c9277b5
        });
    }

    function createWallEdgeMaterialMaps(seed = 0) {
        return createSurfaceMaterialMaps(createWallEdgeHeightPixels(seed), seed, {
            salt: 0x71a4c82d
        });
    }

    function createDividerMaterialMaps(seed = 0) {
        return createSurfaceMaterialMaps(createDividerHeightPixels(seed), seed, {
            salt: 0x3a6d2f19
        });
    }

    function createCornerMaterialMaps(seed = 0) {
        return createSurfaceMaterialMaps(createCornerHeightPixels(seed), seed, {
            salt: 0x4d71a3c7
        });
    }

    // CPU reference for the shader's non-repeating world-space moisture field.
    // Rotated, warped noise layers reduce grid alignment and keep moisture
    // distributed across both axes instead of repeating with each stone tile.
    function sampleWorldWetness(worldX, worldZ, seed = 0) {
        const safeSeed = ((Number(seed) || 0) >>> 0) % 100000;
        const noiseHash = (x, y) => {
            const value = Math.sin(x * 127.1 + y * 311.7 + safeSeed * 0.017) * 43758.5453;
            return value - Math.floor(value);
        };
        const noise = (x, y) => {
            const cellX = Math.floor(x);
            const cellY = Math.floor(y);
            const fractionX = x - cellX;
            const fractionY = y - cellY;
            const blendX = fractionX * fractionX * (3 - 2 * fractionX);
            const blendY = fractionY * fractionY * (3 - 2 * fractionY);
            const top = noiseHash(cellX, cellY) * (1 - blendX) +
                noiseHash(cellX + 1, cellY) * blendX;
            const bottom = noiseHash(cellX, cellY + 1) * (1 - blendX) +
                noiseHash(cellX + 1, cellY + 1) * blendX;
            return top * (1 - blendY) + bottom * blendY;
        };
        const rotate = (x, y, angle) => ({
            x: x * Math.cos(angle) - y * Math.sin(angle),
            y: x * Math.sin(angle) + y * Math.cos(angle)
        });
        const smoothRange = (minimum, maximum, value) => {
            const t = Math.max(0, Math.min(1, (value - minimum) / (maximum - minimum)));
            return t * t * (3 - 2 * t);
        };

        const point = {
            x: worldX * 0.009 + worldZ * 0.0021,
            y: -worldX * 0.0048 + worldZ * 0.0085
        };
        const warpA = rotate(point.x, point.y, 0.47);
        const warpB = rotate(point.x, point.y, -0.71);
        const warpX = noise(warpA.x * 0.43 + 11.7, warpA.y * 0.43 + 4.1);
        const warpY = noise(warpB.x * 0.49 - 7.3, warpB.y * 0.49 + 19.2);
        const warped = {
            x: point.x + (warpX - 0.5) * 1.45,
            y: point.y + (warpY - 0.5) * 1.45
        };

        const broadPoint = rotate(warped.x, warped.y, -0.31);
        const mediumPoint = rotate(warped.x, warped.y, 0.83);
        const finePoint = rotate(warped.x, warped.y, -1.13);
        const detailPoint = rotate(warped.x, warped.y, 1.37);
        const broad = noise(
            broadPoint.x * 0.62 + safeSeed * 0.0007,
            broadPoint.y * 0.62 - safeSeed * 0.0003
        );
        const medium = noise(
            mediumPoint.x * 1.47 + 17.1,
            mediumPoint.y * 1.47 - 6.3
        );
        const fine = noise(
            finePoint.x * 3.35 - 3.7,
            finePoint.y * 3.35 + 22.4
        );
        const detail = noise(
            detailPoint.x * 6.1 + 3.2,
            detailPoint.y * 6.1 - 13.8
        );
        const field = broad * 0.32 + medium * 0.38 + fine * 0.23 +
            (detail - 0.5) * 0.07;
        return smoothRange(0.52, 0.65, field);
    }

    function createNormalPixels(heightMap, heightScale = 1.65) {
        const { width, height, data: source } = heightMap;
        const output = createPixels(width, height, [128, 128, 255]);
        const sample = (x, y) => {
            const wrappedX = (x + width) % width;
            const wrappedY = (y + height) % height;
            return source[(wrappedY * width + wrappedX) * 4] / 255;
        };
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const slopeX = (sample(x + 1, y) - sample(x - 1, y)) * heightScale;
                const slopeY = (sample(x, y + 1) - sample(x, y - 1)) * heightScale;
                let nx = -slopeX;
                let ny = -slopeY;
                let nz = 1;
                const length = Math.hypot(nx, ny, nz) || 1;
                nx /= length;
                ny /= length;
                nz /= length;
                pixel(output, width, height, x, y, [
                    Math.round((nx * 0.5 + 0.5) * 255),
                    Math.round((ny * 0.5 + 0.5) * 255),
                    Math.round((nz * 0.5 + 0.5) * 255)
                ]);
            }
        }
        return { width, height, data: output };
    }

    function createWallNormalPixels(seed = 0) {
        return createNormalPixels(createWallHeightPixels(seed), 2.65);
    }

    function createWallEdgeNormalPixels(seed = 0) {
        return createNormalPixels(createWallEdgeHeightPixels(seed), 2.75);
    }

    function createDividerNormalPixels(seed = 0) {
        return createNormalPixels(createDividerHeightPixels(seed), 2.4);
    }

    function createCornerNormalPixels(seed = 0) {
        return createNormalPixels(createCornerHeightPixels(seed), 2.4);
    }

    function toTexture(THREE, pixels, colorSpace = THREE.SRGBColorSpace) {
        const texture = new THREE.DataTexture(
            pixels.data, pixels.width, pixels.height, THREE.RGBAFormat
        );
        texture.colorSpace = colorSpace;
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        return texture;
    }

    function createDungeonTexturePixels(seed = 0, onProgress = null) {
        const report = (progress, label) => {
            if (typeof onProgress === 'function') onProgress(progress, label);
        };

        // Generate each costly height map once. Normal and roughness maps are
        // derived from these same buffers rather than rebuilding the masonry.
        report(2, 'Генерируем высотные карты камня');
        const floorHeightPixels = createFloorHeightPixels(seed);
        report(12, 'Подготовлена высотная карта пола');
        const wallHeightPixels = createWallHeightPixels(seed);
        report(22, 'Подготовлена карта стен');
        const wallEdgeHeightPixels = createWallEdgeHeightPixels(seed);
        report(30, 'Подготовлена карта контуров');
        const dividerHeightPixels = createDividerHeightPixels(seed);
        report(38, 'Подготовлена карта разделителей');
        const cornerHeightPixels = createCornerHeightPixels(seed);
        report(45, 'Высотные карты готовы');

        const floorMaterialMaps = createSurfaceMaterialMaps(floorHeightPixels, seed, {
            salt: 0x1f123bb5
        });
        report(52, 'Обрабатываем свойства пола');
        const wallMaterialMaps = createSurfaceMaterialMaps(wallHeightPixels, seed, {
            salt: 0x2c9277b5
        });
        report(59, 'Обрабатываем свойства стен');
        const wallEdgeMaterialMaps = createSurfaceMaterialMaps(wallEdgeHeightPixels, seed, {
            salt: 0x71a4c82d
        });
        report(66, 'Обрабатываем свойства контуров');
        const dividerMaterialMaps = createSurfaceMaterialMaps(dividerHeightPixels, seed, {
            salt: 0x3a6d2f19
        });
        report(72, 'Обрабатываем свойства разделителей');
        const cornerMaterialMaps = createSurfaceMaterialMaps(cornerHeightPixels, seed, {
            salt: 0x4d71a3c7
        });

        const floorNormalPixels = createNormalPixels(floorHeightPixels, 2.75);
        const wallNormalPixels = createNormalPixels(wallHeightPixels, 2.65);
        const wallEdgeNormalPixels = createNormalPixels(wallEdgeHeightPixels, 2.75);
        const dividerNormalPixels = createNormalPixels(dividerHeightPixels, 2.4);
        const cornerNormalPixels = createNormalPixels(cornerHeightPixels, 2.4);
        report(88, 'Рассчитаны карты нормалей');

        const colorPixels = {
            floor: createFloorPixels(seed),
            wall: createWallPixels(seed),
            wallEdge: createWallEdgePixels(seed),
            divider: createWallDividerPixels(seed),
            corner: createWallCornerPixels(seed)
        };
        report(100, 'Материалы уровня готовы');

        return {
            ...colorPixels,
            floorHeight: floorHeightPixels,
            floorNormal: floorNormalPixels,
            floorRoughness: floorMaterialMaps.roughness,
            wallHeight: wallHeightPixels,
            wallNormal: wallNormalPixels,
            wallRoughness: wallMaterialMaps.roughness,
            wallEdgeHeight: wallEdgeHeightPixels,
            wallEdgeNormal: wallEdgeNormalPixels,
            wallEdgeRoughness: wallEdgeMaterialMaps.roughness,
            dividerHeight: dividerHeightPixels,
            dividerNormal: dividerNormalPixels,
            dividerRoughness: dividerMaterialMaps.roughness,
            cornerHeight: cornerHeightPixels,
            cornerNormal: cornerNormalPixels,
            cornerRoughness: cornerMaterialMaps.roughness
        };
    }

    function createDungeonTexturesFromPixels(THREE, pixels) {
        if (!THREE || typeof THREE.DataTexture !== 'function') {
            throw new TypeError('A compatible Three.js instance is required.');
        }
        if (!pixels || !pixels.floor || !pixels.floorHeight || !pixels.floorNormal ||
            !pixels.floorRoughness || !pixels.wall || !pixels.wallHeight ||
            !pixels.wallNormal || !pixels.wallRoughness || !pixels.wallEdge ||
            !pixels.wallEdgeHeight || !pixels.wallEdgeNormal || !pixels.wallEdgeRoughness ||
            !pixels.divider || !pixels.dividerHeight || !pixels.dividerNormal ||
            !pixels.dividerRoughness || !pixels.corner || !pixels.cornerHeight ||
            !pixels.cornerNormal || !pixels.cornerRoughness) {
            throw new TypeError('Dungeon texture pixel data is incomplete.');
        }

        const wallNormal = toTexture(THREE, pixels.wallNormal, THREE.NoColorSpace);
        const wallRoughness = toTexture(THREE, pixels.wallRoughness, THREE.NoColorSpace);
        const wallEdgeHeight = toTexture(THREE, pixels.wallEdgeHeight, THREE.NoColorSpace);
        const wallEdgeNormal = toTexture(THREE, pixels.wallEdgeNormal, THREE.NoColorSpace);
        const wallEdgeRoughness = toTexture(THREE, pixels.wallEdgeRoughness, THREE.NoColorSpace);
        const dividerNormal = toTexture(THREE, pixels.dividerNormal, THREE.NoColorSpace);
        const dividerRoughness = toTexture(THREE, pixels.dividerRoughness, THREE.NoColorSpace);

        // Upper wall faces repeat horizontally and vertically. Divider maps
        // repeat only along the masonry run, preserving a single course.
        for (const texture of [wallNormal, wallRoughness]) {
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.needsUpdate = true;
        }
        const wallEdge = toTexture(THREE, pixels.wallEdge);
        // The joint course is a single row; clamp its vertical map edges so
        // relief never wraps into a phantom second course.
        for (const texture of [
            wallEdge, wallEdgeHeight, wallEdgeNormal, wallEdgeRoughness
        ]) {
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.ClampToEdgeWrapping;
            texture.needsUpdate = true;
        }
        for (const texture of [dividerNormal, dividerRoughness]) {
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.ClampToEdgeWrapping;
            texture.needsUpdate = true;
        }
        return {
            floor: toTexture(THREE, pixels.floor),
            floorHeight: toTexture(THREE, pixels.floorHeight, THREE.NoColorSpace),
            floorNormal: toTexture(THREE, pixels.floorNormal, THREE.NoColorSpace),
            floorRoughness: toTexture(THREE, pixels.floorRoughness, THREE.NoColorSpace),
            wall: toTexture(THREE, pixels.wall),
            wallHeight: toTexture(THREE, pixels.wallHeight, THREE.NoColorSpace),
            wallNormal,
            wallRoughness,
            wallEdge,
            wallEdgeHeight,
            wallEdgeNormal,
            wallEdgeRoughness,
            divider: toTexture(THREE, pixels.divider),
            dividerHeight: toTexture(THREE, pixels.dividerHeight, THREE.NoColorSpace),
            dividerNormal,
            dividerRoughness,
            corner: toTexture(THREE, pixels.corner),
            cornerHeight: toTexture(THREE, pixels.cornerHeight, THREE.NoColorSpace),
            cornerNormal: toTexture(THREE, pixels.cornerNormal, THREE.NoColorSpace),
            cornerRoughness: toTexture(THREE, pixels.cornerRoughness, THREE.NoColorSpace)
        };
    }

    function createDungeonTextures(THREE, seed = 0, onProgress = null) {
        return createDungeonTexturesFromPixels(
            THREE,
            createDungeonTexturePixels(seed, onProgress)
        );
    }

    const api = {
        createFloorPixels,
        createFloorHeightPixels,
        createFloorNormalPixels,
        createWallPixels,
        createWallHeightPixels,
        createWallNormalPixels,
        createWallEdgePixels,
        createWallEdgeHeightPixels,
        createWallEdgeNormalPixels,
        createWallDividerPixels,
        createDividerHeightPixels,
        createDividerNormalPixels,
        createWallCornerPixels,
        createCornerHeightPixels,
        createCornerNormalPixels,
        createFloorMaterialMaps,
        createWallMaterialMaps,
        createWallEdgeMaterialMaps,
        createDividerMaterialMaps,
        createCornerMaterialMaps,
        createDungeonTexturePixels,
        createDungeonTexturesFromPixels,
        sampleWorldWetness,
        getStoneFeatureLayout,
        createStonePolygonDamage,
        stoneTonePalettes: STONE_TONE_PALETTES,
        createDungeonTextures,
        floorPattern: FLOOR_PATTERN,
        wallPattern: WALL_PATTERN,
        wallEdgePattern: WALL_EDGE_PATTERN,
        dividerPattern: DIVIDER_PATTERN,
        cornerPattern: CORNER_PATTERN
    };
    root.DungeonTextures = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
