(function attachDungeonTextures(root) {
    const WORLD_SCALE = root.BlackKnightWorldScale;
    if (!WORLD_SCALE) throw new Error('Character-based world scale must load before dungeon textures.');
    const WALL_PATTERN = (() => {
        const bricksPerTile = 3;
        const targetScreenRatio = 2;
        const brickWorldWidth = WORLD_SCALE.CHARACTER_WORLD_SIZE / bricksPerTile;
        const brickWorldHeight = brickWorldWidth / targetScreenRatio;
        // Visible artwork is 64 source pixels at 2x = 128 screen pixels.
        // Atlas padding is transparent and must not inflate world dimensions.
        const minimumWallScreenHeight =
            WORLD_SCALE.CHARACTER_ARTWORK_SIZE *
            WORLD_SCALE.PIXEL_ART_SCALE *
            WORLD_SCALE.UPPER_WALL_DEPTH_OVER_CHARACTER;
        const brickScreenHeight = brickWorldHeight * WORLD_SCALE.CAMERA_ZOOM;
        const courses = Math.ceil(minimumWallScreenHeight / brickScreenHeight - 1e-9);
        const textureWidth = Math.round(
            WORLD_SCALE.CHARACTER_WORLD_SIZE * WORLD_SCALE.CAMERA_ZOOM
        );
        const textureHeight = Math.round(
            textureWidth / bricksPerTile / targetScreenRatio * courses
        );
        return Object.freeze({
            bricksPerTile,
            courses,
            textureWidth,
            textureHeight,
            targetScreenRatio,
            depthOverCharacter: WORLD_SCALE.UPPER_WALL_DEPTH_OVER_CHARACTER
        });
    })();

    const DIVIDER_PATTERN = (() => {
        const bricksPerTile = 3;
        const targetScreenRatio = 2;
        const textureWidth = Math.round(
            WORLD_SCALE.CHARACTER_WORLD_SIZE * WORLD_SCALE.CAMERA_ZOOM
        );
        const textureHeight = Math.round(textureWidth / bricksPerTile / targetScreenRatio);
        return Object.freeze({
            bricksPerTile,
            textureWidth,
            textureHeight,
            targetScreenRatio
        });
    })();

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

    // Visible flagstone floor: staggered stone slabs, dark joints and
    // restrained edge highlights. The pattern tiles seamlessly at 128x128.
    function createFloorPixels(seed = 0) {
        const width = 128;
        const height = 128;
        const columns = 3;
        const rows = 3;
        const brickWidth = width / columns;
        const courseHeight = height / rows;
        const mortar = [34, 36, 40];
        const data = createPixels(width, height, mortar);

        for (let row = 0; row < rows; row++) {
            const stagger = row % 2 ? brickWidth / 2 : 0;
            for (let col = -2; col < columns + 2; col++) {
                const wrappedColumn = (col % columns + columns) % columns;
                const hash = hash32(wrappedColumn, row, seed);
                const shade = 59 + hash % 15;
                const x = col * brickWidth + stagger + 2;
                const y = row * courseHeight + 2;
                const stoneWidth = brickWidth - 4;
                const stoneHeight = courseHeight - 4;

                rect(data, width, height, x, y, stoneWidth, stoneHeight,
                    [shade, shade + 1, shade + 4]);
                rect(data, width, height, x, y, stoneWidth, 2,
                    [shade + 12, shade + 13, shade + 16]);
                rect(data, width, height, x, y, 2, stoneHeight,
                    [shade + 7, shade + 8, shade + 11]);
                rect(data, width, height, x, y + stoneHeight - 2, stoneWidth, 2,
                    [shade - 15, shade - 14, shade - 11]);
                rect(data, width, height, x + stoneWidth - 2, y, 2, stoneHeight,
                    [shade - 9, shade - 8, shade - 5]);

                const markCount = 2 + (hash % 3);
                for (let mark = 0; mark < markCount; mark++) {
                    const markX = Math.floor(x + 7 +
                        ((hash >>> (mark * 5)) % Math.max(1, Math.floor(stoneWidth - 14))));
                    const markY = Math.floor(y + 7 +
                        ((hash >>> (mark * 7 + 3)) % Math.max(1, Math.floor(stoneHeight - 14))));
                    pixel(data, width, height, markX, markY,
                        [shade + 4, shade + 5, shade + 8]);
                }
            }
        }
        return { width, height, data };
    }


    // Height follows the actual flagstone layout instead of sampling albedo brightness.
    // Mortar is recessed, a narrow bevel leads into each stone, and the inner face is raised.
    function createFloorHeightPixels(seed = 0) {
        const width = 128;
        const height = 128;
        const columns = 3;
        const rows = 3;
        const brickWidth = width / columns;
        const courseHeight = height / rows;
        const data = createPixels(width, height, [30, 30, 30]);

        for (let row = 0; row < rows; row++) {
            const stagger = row % 2 ? brickWidth / 2 : 0;
            for (let col = -2; col < columns + 2; col++) {
                const wrappedColumn = (col % columns + columns) % columns;
                const hash = hash32(wrappedColumn, row, seed);
                const x = col * brickWidth + stagger + 2;
                const y = row * courseHeight + 2;
                const stoneWidth = brickWidth - 4;
                const stoneHeight = courseHeight - 4;

                rect(data, width, height, x, y, stoneWidth, stoneHeight,
                    [92, 92, 92]);
                rect(data, width, height, x + 1, y + 1,
                    stoneWidth - 2, stoneHeight - 2, [150, 150, 150]);
                rect(data, width, height, x + 3, y + 3,
                    stoneWidth - 6, stoneHeight - 6, [208, 208, 208]);

                // Tiny shallow pits line up with the existing seeded surface marks.
                const markCount = 1 + (hash % 2);
                for (let mark = 0; mark < markCount; mark++) {
                    const markX = Math.floor(x + 7 +
                        ((hash >>> (mark * 5)) % Math.max(1, Math.floor(stoneWidth - 14))));
                    const markY = Math.floor(y + 7 +
                        ((hash >>> (mark * 7 + 3)) % Math.max(1, Math.floor(stoneHeight - 14))));
                    pixel(data, width, height, markX, markY, [166, 166, 166]);
                }
            }
        }
        return { width, height, data };
    }

    // Tangent-space normals are derived from the height field with wrapped
    // neighbours so the repeating 128x128 tile has no artificial seam.
    function createFloorNormalPixels(seed = 0) {
        const heightMap = createFloorHeightPixels(seed);
        const { width, height, data: source } = heightMap;
        const output = createPixels(width, height, [128, 128, 255]);
        const heightScale = 1.65;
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

    // A single, even course of bricks for the temporary flat floor divider.
    // Its aspect ratio matches the projected strip; no vertical wall is built.
    function createWallDividerPixels(seed = 0) {
        const width = DIVIDER_PATTERN.textureWidth;
        const height = DIVIDER_PATTERN.textureHeight;
        const columns = DIVIDER_PATTERN.bricksPerTile;
        const brickWidth = width / columns;
        const mortar = [43, 45, 48];
        const data = createPixels(width, height, mortar);

        for (let col = 0; col < columns; col++) {
            const hash = hash32(col, 0, seed);
            const shade = 108 + hash % 15;
            const x = Math.round(col * brickWidth) + 2;
            const right = Math.round((col + 1) * brickWidth) - 2;
            const brickTop = 2;
            const brickHeight = height - 4;
            const base = [shade, shade + 1, shade + 3];
            rect(data, width, height, x, brickTop, right - x, brickHeight, base);
            rect(data, width, height, x, brickTop, right - x, 2,
                [shade + 14, shade + 15, shade + 17]);
            rect(data, width, height, x, height - 4, right - x, 2,
                [shade - 20, shade - 19, shade - 17]);
        }
        return { width, height, data };
    }

    // Square stone caps close divider endpoints and make all corner joins clean.
    function createWallCornerPixels(seed = 0) {
        const width = CORNER_PATTERN.textureWidth;
        const height = CORNER_PATTERN.textureHeight;
        const mortar = [43, 45, 48];
        const data = createPixels(width, height, mortar);
        const hash = hash32(3, 5, seed);
        const shade = 108 + hash % 15;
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
        return { width, height, data };
    }

    // One obvious, repeating grey-brick pattern: dark joints, regular courses,
    // staggered blocks. No directional shading, gradients, fades or overlays.
    function createWallPixels(seed = 0) {
        const width = WALL_PATTERN.textureWidth;
        const height = WALL_PATTERN.textureHeight;
        const columns = WALL_PATTERN.bricksPerTile;
        const rows = WALL_PATTERN.courses;
        const brickWidth = width / columns;
        const courseHeight = height / rows;
        const mortar = [43, 45, 48];
        const data = createPixels(width, height, mortar);

        for (let row = 0; row < rows; row++) {
            const stagger = row % 2 ? brickWidth / 2 : 0;
            for (let col = -2; col < columns + 2; col++) {
                const hash = hash32((col % columns + columns) % columns, row, seed);
                const shade = 112 + hash % 19;
                const x = col * brickWidth + stagger + 2;
                const y = row * courseHeight + 2;
                const base = [shade, shade + 1, shade + 3];
                rect(data, width, height, x, y, brickWidth - 4, courseHeight - 4, base);
                rect(data, width, height, x, y, brickWidth - 4, 2,
                    [shade + 15, shade + 16, shade + 18]);
                rect(data, width, height, x, y + courseHeight - 4, brickWidth - 4, 2,
                    [shade - 22, shade - 21, shade - 19]);
                if ((hash & 3) === 0) {
                    pixel(data, width, height, x + 8 + (hash % 24),
                        y + 7 + ((hash >>> 5) % 5), [shade + 7, shade + 8, shade + 10]);
                }
            }
        }
        return { width, height, data };
    }

    // Height fields mirror the actual wall/divider/corner brick layouts.
    // Mortar is recessed; brick faces and their bevels occupy distinct levels.
    function createWallHeightPixels(seed = 0) {
        const width = WALL_PATTERN.textureWidth;
        const height = WALL_PATTERN.textureHeight;
        const columns = WALL_PATTERN.bricksPerTile;
        const rows = WALL_PATTERN.courses;
        const brickWidth = width / columns;
        const courseHeight = height / rows;
        const data = createPixels(width, height, [22, 22, 22]);

        for (let row = 0; row < rows; row++) {
            const stagger = row % 2 ? brickWidth / 2 : 0;
            for (let col = -2; col < columns + 2; col++) {
                const hash = hash32((col % columns + columns) % columns, row, seed);
                const shade = 148 + hash % 9;
                const x = col * brickWidth + stagger + 2;
                const y = row * courseHeight + 2;
                const stoneWidth = brickWidth - 4;
                const stoneHeight = courseHeight - 4;
                rect(data, width, height, x, y, stoneWidth, stoneHeight, [shade, shade, shade]);
                rect(data, width, height, x, y, stoneWidth, 2, [218, 218, 218]);
                rect(data, width, height, x, y, 2, stoneHeight, [190, 190, 190]);
                rect(data, width, height, x, y + stoneHeight - 2, stoneWidth, 2, [86, 86, 86]);
                rect(data, width, height, x + stoneWidth - 2, y, 2, stoneHeight, [112, 112, 112]);
            }
        }
        return { width, height, data };
    }

    function createDividerHeightPixels(seed = 0) {
        const width = DIVIDER_PATTERN.textureWidth;
        const height = DIVIDER_PATTERN.textureHeight;
        const columns = DIVIDER_PATTERN.bricksPerTile;
        const brickWidth = width / columns;
        const data = createPixels(width, height, [20, 20, 20]);
        for (let col = 0; col < columns; col++) {
            const hash = hash32(col, 0, seed);
            const shade = 148 + hash % 9;
            const x = Math.round(col * brickWidth) + 2;
            const right = Math.round((col + 1) * brickWidth) - 2;
            const brickTop = 2;
            const brickHeight = height - 4;
            rect(data, width, height, x, brickTop, right - x, brickHeight, [shade, shade, shade]);
            rect(data, width, height, x, brickTop, right - x, 2, [220, 220, 220]);
            rect(data, width, height, x, brickTop, 2, brickHeight, [184, 184, 184]);
            rect(data, width, height, x, height - 4, right - x, 2, [84, 84, 84]);
            rect(data, width, height, right - 2, brickTop, 2, brickHeight, [110, 110, 110]);
        }
        return { width, height, data };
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
        return { width, height, data };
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
                const grain = hash32(x >> 2, y >> 2, seed ^ salt);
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
        return createNormalPixels(createWallHeightPixels(seed), 1.5);
    }

    function createDividerNormalPixels(seed = 0) {
        return createNormalPixels(createDividerHeightPixels(seed), 1.35);
    }

    function createCornerNormalPixels(seed = 0) {
        return createNormalPixels(createCornerHeightPixels(seed), 1.35);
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

    function createDungeonTextures(THREE, seed = 0) {
        if (!THREE || typeof THREE.DataTexture !== 'function') {
            throw new TypeError('A compatible Three.js instance is required.');
        }
        const floorMaterialMaps = createFloorMaterialMaps(seed);
        const wallMaterialMaps = createWallMaterialMaps(seed);
        const dividerMaterialMaps = createDividerMaterialMaps(seed);
        const cornerMaterialMaps = createCornerMaterialMaps(seed);
        const wallNormal = toTexture(
            THREE, createWallNormalPixels(seed), THREE.NoColorSpace
        );
        const wallRoughness = toTexture(
            THREE, wallMaterialMaps.roughness, THREE.NoColorSpace
        );
        // Upper wall faces clamp vertically; their normal and roughness data
        // use the same edge rule as the albedo texture.
        for (const texture of [wallNormal, wallRoughness]) {
            texture.wrapT = THREE.ClampToEdgeWrapping;
            texture.needsUpdate = true;
        }
        return {
            floor: toTexture(THREE, createFloorPixels(seed)),
            floorHeight: toTexture(THREE, createFloorHeightPixels(seed), THREE.NoColorSpace),
            floorNormal: toTexture(THREE, createFloorNormalPixels(seed), THREE.NoColorSpace),
            floorRoughness: toTexture(THREE, floorMaterialMaps.roughness, THREE.NoColorSpace),
            wall: toTexture(THREE, createWallPixels(seed)),
            wallHeight: toTexture(THREE, createWallHeightPixels(seed), THREE.NoColorSpace),
            wallNormal,
            wallRoughness,
            divider: toTexture(THREE, createWallDividerPixels(seed)),
            dividerHeight: toTexture(THREE, createDividerHeightPixels(seed), THREE.NoColorSpace),
            dividerNormal: toTexture(THREE, createDividerNormalPixels(seed), THREE.NoColorSpace),
            dividerRoughness: toTexture(
                THREE, dividerMaterialMaps.roughness, THREE.NoColorSpace
            ),
            corner: toTexture(THREE, createWallCornerPixels(seed)),
            cornerHeight: toTexture(THREE, createCornerHeightPixels(seed), THREE.NoColorSpace),
            cornerNormal: toTexture(THREE, createCornerNormalPixels(seed), THREE.NoColorSpace),
            cornerRoughness: toTexture(
                THREE, cornerMaterialMaps.roughness, THREE.NoColorSpace
            ),
        };
    }

    const api = {
        createFloorPixels,
        createFloorHeightPixels,
        createFloorNormalPixels,
        createWallPixels,
        createWallHeightPixels,
        createWallNormalPixels,
        createWallDividerPixels,
        createDividerHeightPixels,
        createDividerNormalPixels,
        createWallCornerPixels,
        createCornerHeightPixels,
        createCornerNormalPixels,
        createFloorMaterialMaps,
        createWallMaterialMaps,
        createDividerMaterialMaps,
        createCornerMaterialMaps,
        sampleWorldWetness,
        createDungeonTextures,
        wallPattern: WALL_PATTERN,
        dividerPattern: DIVIDER_PATTERN,
        cornerPattern: CORNER_PATTERN
    };
    root.DungeonTextures = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
