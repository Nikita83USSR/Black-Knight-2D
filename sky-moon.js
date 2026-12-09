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
        radius: 151.2,
        widthSegments: 72,
        heightSegments: 48,
        // Keep the enlarged sphere fully beneath the floor plane.
        depthBelowFloor: -173.2,
        reliefStrength: 5.2,
        // The luminous band extends only 25% beyond the lunar limb (half the old relative reach).
        haloScale: 2.5,
        haloOpacity: 0.14,
        // Full axial texture rotation and phase cycle are intentionally independent.
        spinCycleMs: Math.round((6 * 60 * 1000) / 0.7),
        // Full Moon -> new Moon -> full Moon, accelerated for the game backdrop.
        phaseCycleMs: 5 * 60 * 1000,
        // Lunar spin axis inclination relative to the orbital plane.
        axisTiltRadians: 6.68 * Math.PI / 180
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

                // Keep the Moon on the starting room's screen-height first.
                // The nearest side window then gives the large disk horizontal headroom.
                const verticalDistance = Math.abs(y - roomCenterY);
                const horizontalDistance = Math.abs(x - roomCenterX);
                const score = verticalDistance * 1000 + horizontalDistance;
                if (!best || score < best.score) best = { cellX: x, cellY: y, score };
            }
        }

        return best ? { cellX: best.cellX, cellY: best.cellY } : null;
    }

    function getMotionState(elapsedMs, target = {}) {
        const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
        const phaseAngle = (elapsed % CONFIG.phaseCycleMs) /
            CONFIG.phaseCycleMs * Math.PI * 2;
        const spinAngle = (elapsed % CONFIG.spinCycleMs) /
            CONFIG.spinCycleMs * Math.PI * 2;

        // In view space +Z points toward the observer. Starting at +Z gives a full Moon.
        // The negative X direction makes the phase wane first, then wax after new Moon.
        target.phaseAngle = phaseAngle;
        target.spinAngle = spinAngle;
        target.lightX = -Math.sin(phaseAngle);
        target.lightY = 0;
        target.lightZ = Math.cos(phaseAngle);
        return target;
    }

    function smoothstep(edge0, edge1, value) {
        const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
        return t * t * (3 - 2 * t);
    }

    function getHaloAlpha(radius) {
        if (!Number.isFinite(radius) || radius < 0 || radius > 1) return 0;

        // The sprite reaches 1.25 lunar radii; this peak therefore sits on the limb.
        const edgeGlow = Math.exp(-Math.pow((radius - 0.80) / 0.11, 2)) * 0.52;
        const broadGlow = Math.exp(-Math.pow(radius / 0.92, 2)) * 0.10;
        // Fade the whole profile smoothly to transparent instead of cutting off its Gaussian tail.
        const edgeFade = 1 - smoothstep(0.86, 1.0, radius);
        return Math.min(0.62, (edgeGlow + broadGlow) * edgeFade);
    }

    function getViewportFitScale(camera) {
        const left = Number(camera?.left);
        const right = Number(camera?.right);
        const top = Number(camera?.top);
        const bottom = Number(camera?.bottom);
        if (![left, right, top, bottom].every(Number.isFinite)) return 1;

        const halfWidth = Math.abs(right - left) * 0.5;
        const halfHeight = Math.abs(top - bottom) * 0.5;
        // Preserve the same 20% size reduction after viewport fitting on every screen.
        const safeRadius = Math.min(halfWidth, halfHeight) * 0.5376;
        return Math.max(0.1, Math.min(1, safeRadius / CONFIG.radius));
    }

    function calculateMapParallaxPosition(options = {}) {
        const {
            targetX, targetZ,
            startTargetX, startTargetZ,
            endTargetX, endTargetZ,
            startScreenX, startScreenY,
            halfViewWidth, halfViewHeight,
            moonRadiusWorld, moonY,
            cameraHeight, cameraDepth
        } = options;
        const values = [
            targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
            startScreenX, startScreenY, halfViewWidth, halfViewHeight,
            moonRadiusWorld, moonY, cameraHeight, cameraDepth
        ];
        if (!values.every(Number.isFinite) || cameraHeight <= 0) return null;

        const mapProgress = (value, start, end) => {
            const range = end - start;
            if (range <= 1e-6) return 0;
            return Math.max(0, Math.min(1, (value - start) / range));
        };
        const progressX = mapProgress(targetX, startTargetX, endTargetX);
        const progressY = mapProgress(targetZ, startTargetZ, endTargetZ);

        // Keep the entire lunar disk inside the viewport at the far map edges.
        const edgePadding = 8;
        const endScreenX = Math.max(0, halfViewWidth - moonRadiusWorld - edgePadding);
        const endScreenY = Math.max(0, halfViewHeight - moonRadiusWorld - edgePadding);
        const screenX = startScreenX + (endScreenX - startScreenX) * progressX;
        const screenY = startScreenY + (endScreenY - startScreenY) * progressY;

        // Convert the desired screen-down offset back into world Z for the fixed camera pitch.
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        return {
            x: targetX + screenX,
            z: targetZ + (
                screenY * cameraDistance + moonY * cameraDepth
            ) / cameraHeight,
            progressX,
            progressY,
            screenX,
            screenY
        };
    }

    function createHaloTexture(THREE) {
        const size = 64;
        const pixels = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = (x + 0.5 - size / 2) / (size / 2);
                const dy = (y + 0.5 - size / 2) / (size / 2);
                const radius = Math.sqrt(dx * dx + dy * dy);
                const alpha = getHaloAlpha(radius) * 255;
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

    function createMaterial(THREE) {
        return new THREE.ShaderMaterial({
            defines: { USE_TANGENT: '' },
            uniforms: {
                uColorMap: { value: null },
                uHeightMap: { value: null },
                uHasHeightMap: { value: 0 },
                uHeightTexel: { value: new THREE.Vector2(1 / 1024, 1 / 512) },
                uReliefStrength: { value: CONFIG.reliefStrength },
                uLightDirectionView: { value: new THREE.Vector3(-0.82, 0.38, 0.42).normalize() }
            },
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vNormalView;
                varying vec3 vTangentView;
                varying vec3 vBitangentView;
                varying vec3 vViewDirection;

                void main() {
                    vUv = uv;
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    vec3 normalView = normalize(normalMatrix * normal);
                    vec3 tangentView = normalize(mat3(modelViewMatrix) * tangent.xyz);
                    tangentView = normalize(tangentView - normalView * dot(tangentView, normalView));

                    vNormalView = normalView;
                    vTangentView = tangentView;
                    vBitangentView = normalize(cross(normalView, tangentView)) * tangent.w;
                    vViewDirection = normalize(-mvPosition.xyz);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                uniform sampler2D uColorMap;
                uniform sampler2D uHeightMap;
                uniform float uHasHeightMap;
                uniform vec2 uHeightTexel;
                uniform float uReliefStrength;
                uniform vec3 uLightDirectionView;

                varying vec2 vUv;
                varying vec3 vNormalView;
                varying vec3 vTangentView;
                varying vec3 vBitangentView;
                varying vec3 vViewDirection;

                void main() {
                    vec3 normal = normalize(vNormalView);

                    if (uHasHeightMap > 0.5) {
                        float leftHeight = texture2D(
                            uHeightMap, vUv - vec2(uHeightTexel.x, 0.0)
                        ).r;
                        float rightHeight = texture2D(
                            uHeightMap, vUv + vec2(uHeightTexel.x, 0.0)
                        ).r;
                        float downHeight = texture2D(
                            uHeightMap, vUv - vec2(0.0, uHeightTexel.y)
                        ).r;
                        float upHeight = texture2D(
                            uHeightMap, vUv + vec2(0.0, uHeightTexel.y)
                        ).r;

                        vec2 gradient = vec2(
                            rightHeight - leftHeight,
                            upHeight - downHeight
                        );
                        normal = normalize(
                            normal - (vTangentView * gradient.x +
                                      vBitangentView * gradient.y) * uReliefStrength
                        );
                    }

                    vec3 lightDirection = normalize(uLightDirectionView);
                    float nDotL = dot(normal, lightDirection);
                    float terminator = smoothstep(-0.06, 0.08, nDotL);
                    float daylight = pow(max(nDotL, 0.0), 0.85);
                    float illumination = 0.035 +
                        terminator * (0.96 * daylight + 0.018);
                    float viewFacing = max(
                        dot(normal, normalize(vViewDirection)), 0.0
                    );
                    float limbShading = mix(
                        0.58, 1.0, smoothstep(0.02, 0.88, viewFacing)
                    );

                    vec3 albedo = texture2D(uColorMap, vUv).rgb;
                    float luminance = dot(albedo, vec3(0.299, 0.587, 0.114));
                    albedo = mix(vec3(luminance), albedo, 0.28);
                    vec3 lunarColor = albedo * vec3(0.91, 0.94, 1.0);

                    float rim = pow(
                        1.0 - max(dot(normal, normalize(vViewDirection)), 0.0),
                        3.0
                    );
                    vec3 color = lunarColor * illumination * limbShading +
                        vec3(0.10, 0.14, 0.22) * rim * 0.12;

                    gl_FragColor = vec4(color, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `,
            depthTest: true,
            depthWrite: true,
            transparent: false,
            toneMapped: true
        });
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
                setVisible() { return false; },
                dispose() {},
                getStatus: () => ({ available: false, colorLoaded: false, heightLoaded: false, visible: false })
            });
        }

        const moonY = CONFIG.depthBelowFloor;
        const cameraHeight = Math.max(1, Number(options.cameraHeight) || 900);
        const cameraDepth = Math.max(1, Number(options.cameraDepth) || 520);
        const gridHeight = options.grid.length;
        const gridWidth = Math.max(
            0,
            ...options.grid.map(row => Array.isArray(row) ? row.length : 0)
        );
        const worldWidth = gridWidth * tileSize;
        const worldDepth = gridHeight * tileSize;
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        const cameraCosPitch = cameraHeight / cameraDistance;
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
        group.scale.setScalar(getViewportFitScale(camera));
        group.visible = false;
        scene.add(group);

        const lunarAxis = new THREE.Group();
        lunarAxis.name = 'Lunar axis — Earth-facing orientation';
        // The camera is positioned by updateCamera() later in startup, so derive its
        // initial view line from the same target/height/depth values instead of
        // reading the camera's still-uninitialized transform here.
        const observerPosition = new THREE.Vector3(
            initialTargetX,
            cameraHeight,
            initialTargetZ + cameraDepth
        );
        const observerDirection = observerPosition.sub(group.position).normalize();
        const lunarNorth = new THREE.Vector3(0, 1, 0);
        lunarNorth.addScaledVector(
            observerDirection,
            -lunarNorth.dot(observerDirection)
        ).normalize();
        lunarNorth.applyAxisAngle(observerDirection, CONFIG.axisTiltRadians).normalize();
        const lunarEast = new THREE.Vector3()
            .crossVectors(lunarNorth, observerDirection)
            .normalize();
        lunarNorth.crossVectors(observerDirection, lunarEast).normalize();
        const lunarOrientation = new THREE.Matrix4().makeBasis(
            lunarEast, lunarNorth, observerDirection
        );
        lunarAxis.quaternion.setFromRotationMatrix(lunarOrientation);
        group.add(lunarAxis);

        const geometry = new THREE.SphereGeometry(
            CONFIG.radius, CONFIG.widthSegments, CONFIG.heightSegments
        );
        geometry.computeTangents();
        const material = createMaterial(THREE);
        const moon = new THREE.Mesh(geometry, material);
        moon.name = 'NASA LROC lunar surface';
        moon.rotation.y = -Math.PI / 2; // Near-side longitude faces the observer; seam stays at the far edge.
        moon.renderOrder = -1000; // Draw the opaque Moon behind dungeon geometry.
        moon.frustumCulled = false;
        lunarAxis.add(moon);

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
        halo.scale.set(
            CONFIG.radius * CONFIG.haloScale,
            CONFIG.radius * CONFIG.haloScale,
            1
        );
        halo.renderOrder = -999;
        halo.frustumCulled = false;
        group.add(halo);

        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        let disposed = false;
        let layerVisible = true;
        let colorLoaded = false;
        let heightLoaded = false;
        let colorTexture = null;
        let heightTexture = null;
        let lunarElapsedMs = 0;
        const motionState = {};

        loader.load(
            COLOR_MAP_URL,
            texture => {
                if (disposed) {
                    texture.dispose();
                    return;
                }
                colorTexture = configureTexture(texture, THREE, true);
                material.uniforms.uColorMap.value = colorTexture;
                material.uniforms.uHeightMap.value = colorTexture;
                colorLoaded = true;
                group.visible = layerVisible;
                console.info('[BlackKnightMoon] NASA color map loaded.');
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
                material.uniforms.uHeightMap.value = heightTexture;
                material.uniforms.uHasHeightMap.value = 1;
                heightLoaded = true;
                console.info('[BlackKnightMoon] NASA height map loaded; surface relief enabled.');
            },
            undefined,
            error => console.warn(
                '[BlackKnightMoon] NASA LOLA height map failed to load; using the color surface without bump relief.',
                error
            )
        );

        function update(cameraTargetX, cameraTargetZ, deltaMs = 0, centerOnCamera = false) {
            if (disposed) return;
            const targetX = Number(cameraTargetX);
            const targetZ = Number(cameraTargetZ);
            if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return;

            const fittedScale = getViewportFitScale(camera);
            if (Math.abs(group.scale.x - fittedScale) > 0.0001) {
                group.scale.setScalar(fittedScale);
            }

            if (centerOnCamera === true) {
                // F3 sky-only preview has no dungeon geometry, so frame the full disk at screen center.
                group.position.x = targetX;
                group.position.z = targetZ + moonY * cameraDepth / cameraHeight;
            } else {
                const halfViewWidth = Math.abs(camera.right - camera.left) * 0.5;
                const halfViewHeight = Math.abs(camera.top - camera.bottom) * 0.5;
                const halfViewDepth = halfViewHeight / cameraCosPitch;
                const minTargetX = halfViewWidth;
                const maxTargetX = Math.max(minTargetX, worldWidth - halfViewWidth);
                const minTargetZ = halfViewDepth;
                const maxTargetZ = Math.max(minTargetZ, worldDepth - halfViewDepth);
                const startTargetX = Math.max(
                    minTargetX,
                    Math.min(maxTargetX, initialTargetX)
                );
                const startTargetZ = Math.max(
                    minTargetZ,
                    Math.min(maxTargetZ, initialTargetZ)
                );
                const startScreenX = cellX - startTargetX;
                const startScreenY = (
                    (projectedCellZ - startTargetZ) * cameraHeight -
                    moonY * cameraDepth
                ) / cameraDistance;
                const parallaxPosition = calculateMapParallaxPosition({
                    targetX,
                    targetZ,
                    startTargetX,
                    startTargetZ,
                    endTargetX: maxTargetX,
                    endTargetZ: maxTargetZ,
                    startScreenX,
                    startScreenY,
                    halfViewWidth,
                    halfViewHeight,
                    moonRadiusWorld: CONFIG.radius * fittedScale,
                    moonY,
                    cameraHeight,
                    cameraDepth
                });

                if (parallaxPosition) {
                    group.position.x = parallaxPosition.x;
                    group.position.z = parallaxPosition.z;
                }
            }

            // Advance only with active game time, so pausing freezes the lunar cycle.
            const frameDelta = Number(deltaMs);
            if (Number.isFinite(frameDelta) && frameDelta > 0) {
                lunarElapsedMs += Math.min(frameDelta, 100);
            }
            getMotionState(lunarElapsedMs, motionState);
            moon.rotation.y = -Math.PI / 2 + motionState.spinAngle;
            material.uniforms.uLightDirectionView.value
                .set(motionState.lightX, motionState.lightY, motionState.lightZ)
                .normalize();
        }

        function setVisible(enabled) {
            if (disposed) return false;
            layerVisible = Boolean(enabled);
            group.visible = layerVisible && colorLoaded;
            return layerVisible;
        }

        function getWorldPosition(target = new THREE.Vector3()) {
            if (disposed || !layerVisible || !colorLoaded) return null;
            group.updateMatrixWorld(true);
            return group.getWorldPosition(target);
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
            setVisible,
            getWorldPosition,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                visible: layerVisible,
                colorLoaded,
                heightLoaded
            })
        });
    }

    const api = Object.freeze({
        CONFIG,
        findMoonWindow,
        getMotionState,
        getHaloAlpha,
        getViewportFitScale,
        calculateMapParallaxPosition,
        create
    });
    root.BlackKnightMoon = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
