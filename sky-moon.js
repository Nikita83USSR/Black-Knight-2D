/* Black Knight — lightweight NASA-based 3D Moon backdrop.
 * NASA CGI Moon Kit: LROC global color mosaic + LOLA global elevation map.
 * The object lives behind the dungeon floor; floor and wall geometry naturally occlude it.
 */
(function attachBlackKnightMoon(root) {
    const COLOR_MAP_URL =
        'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/lroc_color_2k.jpg';
    const HEIGHT_MAP_URL =
        'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/ldem_3_8bit.jpg';

    const CONFIG = Object.freeze({
        radius: 30,
        widthSegments: 48,
        heightSegments: 32,
        depthBelowFloor: -44,
        bumpScale: 0.24,
        cameraParallaxFollow: 0.985,
        ambientLightIntensity: 0.20,
        directionalLightIntensity: 1.65,
        haloScale: 3.0,
        haloOpacity: 0.16
    });

    function findMoonWindow(grid, room) {
        if (!Array.isArray(grid) || grid.length < 3) return null;
        const height = grid.length;
        const width = Math.max(0, ...grid.map(row => Array.isArray(row) ? row.length : 0));
        if (width < 3) return null;

        const left = Number.isFinite(room?.x) ? room.x : Math.floor(width / 2);
        const top = Number.isFinite(room?.y) ? room.y : Math.floor(height / 2);
        const roomWidth = Math.max(1, Math.floor(Number(room?.w) || 1));
        const roomHeight = Math.max(1, Math.floor(Number(room?.h) || 1));
        const right = left + roomWidth - 1;
        const bottom = top + roomHeight - 1;
        const roomCenterX = Number.isFinite(room?.cx) ? room.cx : (left + right) / 2;
        const roomCenterY = Number.isFinite(room?.cy) ? room.cy : (top + bottom) / 2;

        let best = null;
        for (let y = 1; y < height - 1; y++) {
            const row = grid[y];
            if (!Array.isArray(row)) continue;
            for (let x = 1; x < Math.min(width - 1, row.length - 1); x++) {
                if (row[x] !== 0) continue;

                const dx = x < left ? left - x : (x > right ? x - right : 0);
                const dy = y < top ? top - y : (y > bottom ? y - bottom : 0);
                const distance = dx * dx + dy * dy;
                // Prefer a window beyond the starting room, away from the camera-facing edge.
                const nearSidePenalty = y > roomCenterY ? 0.35 : 0;
                const score = distance + nearSidePenalty;
                if (!best || score < best.score) best = { cellX: x, cellY: y, score };
            }
        }

        return best ? { cellX: best.cellX, cellY: best.cellY } : null;
    }

    function createHaloTexture(THREE) {
        const size = 48;
        const pixels = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = (x + 0.5 - size / 2) / (size / 2);
                const dy = (y + 0.5 - size / 2) / (size / 2);
                const radius = Math.sqrt(dx * dx + dy * dy);
                const alpha = Math.pow(Math.max(0, 1 - radius), 3.2) * 255;
                const offset = (y * size + x) * 4;
                pixels[offset] = 255;
                pixels[offset + 1] = 255;
                pixels[offset + 2] = 255;
                pixels[offset + 3] = Math.round(alpha);
            }
        }

        const texture = new THREE.DataTexture(
            pixels, size, size, THREE.RGBAFormat, THREE.UnsignedByteType
        );
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        return texture;
    }

    function configureTexture(texture, THREE, colorMap) {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = 2;
        texture.colorSpace = colorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.needsUpdate = true;
        return texture;
    }

    function create(THREE, scene, camera, options = {}) {
        if (!THREE || !scene || !camera) {
            throw new TypeError('BlackKnightMoon.create requires THREE, scene and camera.');
        }

        const tileSize = Math.max(1, Number(options.tileSize) || 64);
        const selectedWindow = findMoonWindow(options.grid, options.startRoom);
        if (!selectedWindow) {
            console.warn('[BlackKnightMoon] No empty dungeon cell is available for the Moon.');
            return Object.freeze({
                available: false,
                update() {},
                dispose() {},
                getStatus: () => ({ available: false, colorLoaded: false, heightLoaded: false })
            });
        }

        const radius = CONFIG.radius;
        const moonY = CONFIG.depthBelowFloor;
        const cameraHeight = Math.max(1, Number(options.cameraHeight) || 900);
        const cameraDepth = Math.max(1, Number(options.cameraDepth) || 520);
        const cellX = (selectedWindow.cellX + 0.5) * tileSize;
        const cellZ = (selectedWindow.cellY + 0.5) * tileSize;
        // Compensate for the fixed camera pitch so the sphere appears centered in its empty grid window.
        const projectedCellZ = cellZ + moonY * cameraDepth / cameraHeight;
        const initialTarget = options.initialTarget || {};
        const initialTargetX = Number.isFinite(initialTarget.x)
            ? initialTarget.x
            : (Number(options.startRoom?.cx) + 0.5 || selectedWindow.cellX + 0.5) * tileSize;
        const initialTargetZ = Number.isFinite(initialTarget.z)
            ? initialTarget.z
            : (Number(options.startRoom?.cy) + 0.5 || selectedWindow.cellY + 0.5) * tileSize;

        const group = new THREE.Group();
        group.name = 'Black Knight — NASA Moon backdrop';
        group.position.set(cellX, moonY, projectedCellZ);
        group.visible = false;
        scene.add(group);

        // A separate camera layer confines the Moon's dedicated lights to the Moon only.
        camera.layers.enable(1);

        const material = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.98,
            metalness: 0,
            bumpScale: CONFIG.bumpScale
        });
        const geometry = new THREE.SphereGeometry(
            radius, CONFIG.widthSegments, CONFIG.heightSegments
        );
        const moon = new THREE.Mesh(geometry, material);
        moon.name = 'NASA LROC lunar surface';
        moon.rotation.y = -Math.PI / 2; // Move the equirectangular texture seam to the far side.
        moon.renderOrder = -1000;
        moon.frustumCulled = false;
        moon.layers.set(1);
        group.add(moon);

        const haloTexture = createHaloTexture(THREE);
        const haloMaterial = new THREE.SpriteMaterial({
            map: haloTexture,
            color: 0xa9bbd7,
            transparent: true,
            opacity: CONFIG.haloOpacity,
            blending: THREE.AdditiveBlending,
            depthTest: true,
            depthWrite: false,
            toneMapped: false
        });
        const halo = new THREE.Sprite(haloMaterial);
        halo.name = 'Moon soft atmospheric halo';
        halo.scale.set(radius * CONFIG.haloScale, radius * CONFIG.haloScale, 1);
        halo.renderOrder = -999;
        halo.frustumCulled = false;
        halo.layers.set(1);
        group.add(halo);

        const ambient = new THREE.AmbientLight(0x8290aa, CONFIG.ambientLightIntensity);
        ambient.layers.set(1);
        group.add(ambient);

        const keyLight = new THREE.DirectionalLight(
            0xfff0dc, CONFIG.directionalLightIntensity
        );
        keyLight.position.set(-120, 50, 45);
        keyLight.target.position.set(0, 0, 0);
        keyLight.layers.set(1);
        keyLight.target.layers.set(1);
        group.add(keyLight, keyLight.target);

        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        let disposed = false;
        let colorLoaded = false;
        let heightLoaded = false;
        let colorTexture = null;
        let heightTexture = null;

        loader.load(
            COLOR_MAP_URL,
            texture => {
                if (disposed) {
                    texture.dispose();
                    return;
                }
                colorTexture = configureTexture(texture, THREE, true);
                material.map = colorTexture;
                material.needsUpdate = true;
                colorLoaded = true;
                group.visible = true;
            },
            undefined,
            error => console.warn(
                '[BlackKnightMoon] NASA LROC color map failed to load; Moon remains hidden.',
                error
            )
        );

        loader.load(
            HEIGHT_MAP_URL,
            texture => {
                if (disposed) {
                    texture.dispose();
                    return;
                }
                heightTexture = configureTexture(texture, THREE, false);
                material.bumpMap = heightTexture;
                material.bumpScale = CONFIG.bumpScale;
                material.needsUpdate = true;
                heightLoaded = true;
            },
            undefined,
            error => console.warn(
                '[BlackKnightMoon] NASA LOLA height map failed to load; using the color surface without bump relief.',
                error
            )
        );

        function update(cameraTargetX, cameraTargetZ) {
            if (disposed) return;
            const targetX = Number(cameraTargetX);
            const targetZ = Number(cameraTargetZ);
            if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return;

            const parallax = CONFIG.cameraParallaxFollow;
            group.position.x = cellX + (targetX - initialTargetX) * parallax;
            group.position.z = projectedCellZ + (targetZ - initialTargetZ) * parallax;
        }

        function dispose() {
            if (disposed) return;
            disposed = true;
            scene.remove(group);
            geometry.dispose();
            material.dispose();
            colorTexture?.dispose();
            heightTexture?.dispose();
            haloTexture.dispose();
            haloMaterial.dispose();
        }

        return Object.freeze({
            available: true,
            anchor: Object.freeze({ ...selectedWindow }),
            update,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                colorLoaded,
                heightLoaded
            })
        });
    }

    const api = Object.freeze({ CONFIG, findMoonWindow, create });
    root.BlackKnightMoon = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
