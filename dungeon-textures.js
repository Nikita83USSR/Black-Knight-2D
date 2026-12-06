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

    // Roughness and wetness remain independent data maps. Wetness is a
    // warped, seamless noise field rather than repeated oval decals, so damp
    // areas form irregular connected stains across the masonry.
    function createSurfaceMaterialMaps(heightMap, seed, layout) {
        const { width, height, data: heightData } = heightMap;
        const roughnessData = createPixels(width, height, [246, 246, 246]);
        const wetnessData = createPixels(width, height, [0, 0, 0]);
        const wetnessField = new Float32Array(width * height);
        const wetnessSamples = [];
        const salt = layout.salt >>> 0;
        const gridX = Math.max(2, Math.round(width / 32));
        const gridY = Math.max(2, Math.round(height / 32));

        const smoothNoise = (x, y, cellsX, cellsY, noiseSeed) => {
            const sampleX = (x / width) * cellsX;
            const sampleY = (y / height) * cellsY;
            const cellX = Math.floor(sampleX);
            const cellY = Math.floor(sampleY);
            const fractionX = sampleX - cellX;
            const fractionY = sampleY - cellY;
            const blendX = fractionX * fractionX * (3 - 2 * fractionX);
            const blendY = fractionY * fractionY * (3 - 2 * fractionY);
            const valueAt = (xIndex, yIndex) =>
                hash32(
                    (xIndex % cellsX + cellsX) % cellsX,
                    (yIndex % cellsY + cellsY) % cellsY,
                    noiseSeed
                ) / 0xffffffff;
            const top = valueAt(cellX, cellY) * (1 - blendX) +
                valueAt(cellX + 1, cellY) * blendX;
            const bottom = valueAt(cellX, cellY + 1) * (1 - blendX) +
                valueAt(cellX + 1, cellY + 1) * blendX;
            return top * (1 - blendY) + bottom * blendY;
        };
        const smoothRange = (minimum, maximum, value) => {
            const t = Math.max(0, Math.min(1, (value - minimum) / (maximum - minimum)));
            return t * t * (3 - 2 * t);
        };

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const pixelIndex = y * width + x;
                const offset = pixelIndex * 4;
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

                // Low-frequency fields establish broad damp areas. Medium and
                // fine noise break their edges up; domain warping avoids
                // rounded blobs and gives stains a natural flowing shape.
                const warpX = (smoothNoise(
                    x, y, gridX, gridY, seed ^ salt ^ 0x197a4d31
                ) - 0.5) * 17;
                const warpY = (smoothNoise(
                    x, y, gridX, gridY, seed ^ salt ^ 0x6c8e9cf5
                ) - 0.5) * 13;
                const warpedX = (x + warpX + width) % width;
                const warpedY = (y + warpY + height) % height;
                const broad = smoothNoise(
                    warpedX, warpedY,
                    Math.max(2, Math.round(gridX * 0.8)),
                    Math.max(2, Math.round(gridY * 0.8)),
                    seed ^ salt ^ 0x2c1b3c6d
                );
                const medium = smoothNoise(
                    warpedX, warpedY, gridX * 2, gridY * 2,
                    seed ^ salt ^ 0x5bd1e995
                );
                const detail = smoothNoise(
                    warpedX, warpedY, gridX * 5, gridY * 5,
                    seed ^ salt ^ 0x27d4eb2f
                );
                const moistureField = broad * 0.56 + medium * 0.30 + detail * 0.14;
                wetnessField[pixelIndex] = moistureField;
                if (surfaceHeight >= 82) wetnessSamples.push(moistureField);
            }
        }

        // Calibrate each texture to its own seed and resolution. The same
        // fixed threshold can leave an entire floor tile bone-dry for some seeds.
        wetnessSamples.sort((a, b) => a - b);
        const wetnessThreshold = wetnessSamples.length
            ? wetnessSamples[Math.floor((wetnessSamples.length - 1) * 0.78)]
            : 1;

        for (let pixelIndex = 0; pixelIndex < wetnessField.length; pixelIndex++) {
            const offset = pixelIndex * 4;
            const surfaceHeight = heightData[offset];
            let wetness = smoothRange(
                wetnessThreshold - 0.075,
                wetnessThreshold + 0.14,
                wetnessField[pixelIndex]
            );

            // Keep dampness on the stone and its bevel, not in deep mortar.
            // A softer edge lets the moisture meet neighbouring stones without
            // tracing a clean outline around each brick.
            if (surfaceHeight < 82) wetness = 0;
            else if (surfaceHeight < 125) wetness *= 0.72;

            const wetValue = Math.round(wetness * 232);
            wetnessData[offset] = wetValue;
            wetnessData[offset + 1] = wetValue;
            wetnessData[offset + 2] = wetValue;

            const blend = wetness * 0.88;
            const roughness = Math.round(
                roughnessData[offset] * (1 - blend) + 34 * blend
            );
            roughnessData[offset] = roughness;
            roughnessData[offset + 1] = roughness;
            roughnessData[offset + 2] = roughness;
        }

        return {
            roughness: { width, height, data: roughnessData },
            wetness: { width, height, data: wetnessData }
        };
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
        const wallWetness = toTexture(
            THREE, wallMaterialMaps.wetness, THREE.NoColorSpace
        );
        // Upper wall faces clamp vertically; every data map must use the same
        // edge rule as the albedo texture to avoid sampling the opposite course.
        for (const texture of [wallNormal, wallRoughness, wallWetness]) {
            texture.wrapT = THREE.ClampToEdgeWrapping;
            texture.needsUpdate = true;
        }
        return {
            floor: toTexture(THREE, createFloorPixels(seed)),
            floorHeight: toTexture(THREE, createFloorHeightPixels(seed), THREE.NoColorSpace),
            floorNormal: toTexture(THREE, createFloorNormalPixels(seed), THREE.NoColorSpace),
            floorRoughness: toTexture(THREE, floorMaterialMaps.roughness, THREE.NoColorSpace),
            floorWetness: toTexture(THREE, floorMaterialMaps.wetness, THREE.NoColorSpace),
            wall: toTexture(THREE, createWallPixels(seed)),
            wallHeight: toTexture(THREE, createWallHeightPixels(seed), THREE.NoColorSpace),
            wallNormal,
            wallRoughness,
            wallWetness,
            divider: toTexture(THREE, createWallDividerPixels(seed)),
            dividerHeight: toTexture(THREE, createDividerHeightPixels(seed), THREE.NoColorSpace),
            dividerNormal: toTexture(THREE, createDividerNormalPixels(seed), THREE.NoColorSpace),
            dividerRoughness: toTexture(
                THREE, dividerMaterialMaps.roughness, THREE.NoColorSpace
            ),
            dividerWetness: toTexture(
                THREE, dividerMaterialMaps.wetness, THREE.NoColorSpace
            ),
            corner: toTexture(THREE, createWallCornerPixels(seed)),
            cornerHeight: toTexture(THREE, createCornerHeightPixels(seed), THREE.NoColorSpace),
            cornerNormal: toTexture(THREE, createCornerNormalPixels(seed), THREE.NoColorSpace),
            cornerRoughness: toTexture(
                THREE, cornerMaterialMaps.roughness, THREE.NoColorSpace
            ),
            cornerWetness: toTexture(
                THREE, cornerMaterialMaps.wetness, THREE.NoColorSpace
            )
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
        createDungeonTextures,
        wallPattern: WALL_PATTERN,
        dividerPattern: DIVIDER_PATTERN,
        cornerPattern: CORNER_PATTERN
    };
    root.DungeonTextures = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
