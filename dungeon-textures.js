(function attachDungeonTextures(root) {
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

    function createFloorPixels(seed = 0) {
        const width = 128;
        const height = 128;
        const data = createPixels(width, height, [34, 36, 39]);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const noise = hash32(x, y, seed) % 7;
                const base = 31 + noise;
                pixel(data, width, height, x, y, [base, base - 1, base + 1]);
            }
        }

        rect(data, width, height, 7, 7, 114, 2, [43, 45, 48]);
        rect(data, width, height, 7, 119, 114, 2, [22, 24, 27]);
        rect(data, width, height, 7, 9, 1, 108, [39, 41, 44]);
        rect(data, width, height, 118, 9, 1, 108, [25, 27, 30]);

        const scratchSeed = hash32(13, 29, seed);
        const sx = 18 + scratchSeed % 72;
        const sy = 25 + (scratchSeed >>> 7) % 62;
        rect(data, width, height, sx, sy, 9, 1, [39, 41, 44]);
        rect(data, width, height, sx + 8, sy + 1, 1, 5, [26, 28, 31]);
        if (scratchSeed % 3 === 0) {
            rect(data, width, height, sx + 37, sy + 23, 5, 1, [39, 41, 44]);
            pixel(data, width, height, sx + 41, sy + 24, [25, 27, 30]);
        }
        return { width, height, data };
    }

    function createBrickPixels(seed = 0, baseShade = 56, width = 120, height = 180, rows = 5, columns = 2) {
        const data = createPixels(width, height, [19, 22, 26]);
        const courseHeight = height / rows;
        const brickWidth = width / columns;
        for (let row = 0; row < rows; row++) {
            const rowOffset = row % 2 ? brickWidth / 2 : 0;
            for (let col = -columns - 1; col <= columns + 1; col++) {
                const brickSeed = hash32((col % columns + columns) % columns, row, seed);
                const shade = baseShade + brickSeed % 15;
                const x = col * brickWidth + rowOffset + 2;
                const y = row * courseHeight + 2;
                const brickColor = [shade, Math.max(0, shade - 2), Math.max(0, shade - 5)];
                rect(data, width, height, x, y, brickWidth - 4, courseHeight - 4, brickColor);
                rect(data, width, height, x, y, brickWidth - 4, 2,
                    [Math.min(255, shade + 10), Math.min(255, shade + 8), Math.min(255, shade + 5)]);
                rect(data, width, height, x, y + courseHeight - 6, brickWidth - 4, 2,
                    [Math.max(0, shade - 18), Math.max(0, shade - 19), Math.max(0, shade - 21)]);
                rect(data, width, height, x, y + 2, 1, courseHeight - 8,
                    [Math.max(0, shade - 7), Math.max(0, shade - 9), Math.max(0, shade - 11)]);

                const grainX = x + 7 + brickSeed % Math.max(1, brickWidth - 15);
                const grainY = y + 7 + (brickSeed >>> 6) % Math.max(1, courseHeight - 14);
                pixel(data, width, height, grainX, grainY, [Math.min(255, shade + 5), shade + 3, shade]);
                if ((brickSeed & 3) === 0) {
                    pixel(data, width, height, grainX + 5, grainY + 3,
                        [Math.max(0, shade - 10), Math.max(0, shade - 12), Math.max(0, shade - 14)]);
                }
            }
        }
        return { width, height, data };
    }

    function createSidePixels(seed = 0, baseShade = 62) {
        return createBrickPixels(seed ^ 0x13579bdf, baseShade, 30, 168, 5, 1);
    }

    function createCapPixels(seed = 0) {
        const width = 120;
        const height = 30;
        const data = createPixels(width, height, [22, 25, 28]);
        for (let col = 0; col < 2; col++) {
            const brickSeed = hash32(col, 0, seed);
            const shade = 72 + brickSeed % 13;
            const x = col * 60 + 2;
            rect(data, width, height, x, 2, 56, 26, [shade, shade - 2, shade - 5]);
            rect(data, width, height, x, 2, 56, 2, [shade + 10, shade + 8, shade + 5]);
            rect(data, width, height, x, 24, 56, 2, [shade - 19, shade - 20, shade - 22]);
            rect(data, width, height, x, 3, 1, 20, [shade - 7, shade - 9, shade - 11]);
        }
        return { width, height, data };
    }

    function toTexture(THREE, pixels) {
        const texture = new THREE.DataTexture(
            pixels.data, pixels.width, pixels.height, THREE.RGBAFormat
        );
        texture.colorSpace = THREE.SRGBColorSpace;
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
        return {
            floor: toTexture(THREE, createFloorPixels(seed)),
            upperFace: toTexture(THREE, createBrickPixels(seed ^ 0x2468ace, 50)),
            lowerFace: toTexture(THREE, createBrickPixels(seed ^ 0x1020304, 69)),
            side: toTexture(THREE, createSidePixels(seed, 61)),
            cap: toTexture(THREE, createCapPixels(seed ^ 0x55aa55aa))
        };
    }

    const api = {
        createFloorPixels,
        createBrickPixels,
        createSidePixels,
        createCapPixels,
        createDungeonTextures
    };
    root.DungeonTextures = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
