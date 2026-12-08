import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const menuScreen = document.getElementById('menu-screen');
const menuCanvas = document.getElementById('menu-canvas');

if (menuScreen && menuCanvas) {
    try {
        const initialBounds = menuScreen.getBoundingClientRect();
        let width = Math.max(1, initialBounds.width || window.visualViewport?.width || window.innerWidth || 1);
        let height = Math.max(1, initialBounds.height || window.visualViewport?.height || window.innerHeight || 1);
        let activePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        let rendererSizeInitialized = false;

        const renderer = new THREE.WebGLRenderer({
            canvas: menuCanvas,
            alpha: true,
            antialias: true,
            powerPreference: 'low-power'
        });
        renderer.setPixelRatio(activePixelRatio);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 100);
        camera.position.set(0, 0, 20);
        camera.lookAt(0, 0, 0);

        const menuArtworkTexture = new THREE.TextureLoader().load(
            'assets/main.jpg',
            texture => {
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.needsUpdate = true;
                fitMenuArtwork();
            },
            undefined,
            error => console.error('Could not load menu artwork.', error)
        );
        const menuArtwork = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshBasicMaterial({ map: menuArtworkTexture, color: 0xffffff })
        );
        menuArtwork.position.set(0, 0, -15);
        scene.add(menuArtwork);

        function fitMenuArtwork() {
            const image = menuArtworkTexture.image;
            if (!image || !image.width || !image.height) {
                menuArtwork.scale.set(width, height, 1);
                return;
            }

            // Cover the screen without distorting the original artwork aspect ratio.
            const imageAspect = image.width / image.height;
            const viewportAspect = width / height;
            const coverWidth = viewportAspect > imageAspect ? width : height * imageAspect;
            const coverHeight = viewportAspect > imageAspect ? width / imageAspect : height;
            menuArtwork.scale.set(coverWidth, coverHeight, 1);
        }

        const menuShade = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshBasicMaterial({ color: 0x080305, transparent: true, opacity: 0.20, depthWrite: false })
        );
        menuShade.position.set(0, 0, -14);
        menuShade.scale.set(width, height, 1);
        scene.add(menuShade);

        // One inexpensive full-screen quad performs the blood wipe and final dark veil.
        const deathBloodMaterial = new THREE.ShaderMaterial({
            uniforms: {
                uProgress: { value: 0 },
                uDarkness: { value: 0 },
                uTime: { value: 0 }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                uniform float uProgress;
                uniform float uDarkness;
                uniform float uTime;
                varying vec2 vUv;
                void main() {
                    vec2 uv = vUv;
                    float flowA = 0.5 + 0.5 * sin(uv.x * 16.0
                        + sin(uv.y * 10.0 + uTime * 0.48) * 2.0 - uTime * 0.82);
                    float flowB = 0.5 + 0.5 * sin(uv.y * 27.0 - uv.x * 9.0 - uTime * 0.66);
                    float marbling = 0.5 + 0.5 * sin(uv.x * 36.0
                        + sin(uv.y * 17.0 + uTime * 0.31) * 2.4);
                    float frontWave = sin(uv.x * 12.0 + uTime * 0.62) * 0.018
                        + sin(uv.x * 25.0 - uTime * 0.38) * 0.008;
                    float front = -0.045 + uProgress * 1.105 + frontWave * (1.0 - uProgress * 0.28);
                    float coverage = 1.0 - smoothstep(front - 0.035, front + 0.035, uv.y);
                    if (coverage < 0.002) discard;
                    float vein = pow(max(0.0, sin(uv.x * 12.0 - uTime * 0.76
                        + sin(uv.y * 8.0) * 0.85)), 18.0);
                    float glint = pow(max(0.0, sin(uv.x * 8.0 + uv.y * 4.0
                        - uTime * 0.54)), 24.0);
                    vec3 nearBlack = vec3(0.075, 0.0015, 0.009);
                    vec3 deepBlood = vec3(0.30, 0.003, 0.022);
                    vec3 freshBlood = vec3(0.62, 0.010, 0.038);
                    vec3 wetHighlight = vec3(0.94, 0.16, 0.18);
                    float redMix = clamp(0.20 + flowA * 0.38 + marbling * 0.24, 0.0, 1.0);
                    vec3 blood = mix(nearBlack, deepBlood, redMix);
                    blood = mix(blood, freshBlood, flowB * 0.19 + vein * 0.19);
                    blood += wetHighlight * (vein * 0.25 + glint * 0.12);
                    float edgeHighlight = exp(-abs(uv.y - front) * 95.0) * (1.0 - uProgress * 0.6);
                    blood += vec3(0.20, 0.012, 0.026) * edgeHighlight;
                    blood = mix(blood, vec3(0.006, 0.001, 0.004), clamp(uDarkness, 0.0, 1.0));
                    gl_FragColor = vec4(blood, coverage);
                }
            `,
            transparent: true,
            depthWrite: false,
            depthTest: false,
            blending: THREE.NormalBlending
        });
        const deathBloodMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), deathBloodMaterial);
        deathBloodMesh.position.set(0, 0, 5.5);
        deathBloodMesh.renderOrder = 6;
        deathBloodMesh.visible = false;
        scene.add(deathBloodMesh);
        let deathTransitionStartedAt = null;

        const textMeshes = [];

        const TEXT_MASK_PADDING_X = 2;
        const TEXT_MASK_PADDING_Y = 1;

        function makeTextTexture(button, textRect) {
            // Build the mask from the same computed font as the real DOM label.
            // Its canvas dimensions follow the actual text range, not the whole button.
            const pixelRatio = 2;
            const cssWidth = Math.max(1, textRect.width);
            const cssHeight = Math.max(1, textRect.height);
            const canvasCssWidth = cssWidth + TEXT_MASK_PADDING_X * 2;
            const canvasCssHeight = cssHeight + TEXT_MASK_PADDING_Y * 2;
            const surface = document.createElement('canvas');
            surface.width = Math.max(2, Math.ceil(canvasCssWidth * pixelRatio));
            surface.height = Math.max(2, Math.ceil(canvasCssHeight * pixelRatio));

            const context = surface.getContext('2d');
            context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            context.clearRect(0, 0, surface.width / pixelRatio, surface.height / pixelRatio);

            const computed = window.getComputedStyle(button);
            context.font = computed.font || `${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`;
            if ('fontKerning' in context) context.fontKerning = computed.fontKerning;

            const spacing = computed.letterSpacing === 'normal' ? '0px' : computed.letterSpacing;
            const label = button.textContent.trim();
            context.textBaseline = 'middle';
            context.fillStyle = '#ffffff';

            if ('letterSpacing' in context) {
                context.letterSpacing = spacing;
                context.textAlign = 'center';
                context.fillText(label, canvasCssWidth / 2, canvasCssHeight / 2, cssWidth);
            } else {
                // Older Canvas implementations lack letterSpacing; reproduce tracking manually.
                const tracking = Number.parseFloat(spacing) || 0;
                const characters = Array.from(label);
                context.textAlign = 'left';
                const widths = characters.map(character => context.measureText(character).width);
                const textWidth = widths.reduce((sum, value) => sum + value, 0)
                    + tracking * Math.max(0, characters.length - 1);
                let cursorX = (canvasCssWidth - textWidth) / 2;
                for (let i = 0; i < characters.length; i++) {
                    context.fillText(characters[i], cursorX, canvasCssHeight / 2);
                    cursorX += widths[i] + tracking;
                }
            }

            const texture = new THREE.CanvasTexture(surface);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = false;
            texture.needsUpdate = true;
            return texture;
        }

        const bloodShader = {
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                uniform sampler2D uText;
                uniform float uTime;
                uniform float uHover;
                varying vec2 vUv;

                void main() {
                    float mask = texture2D(uText, vUv).a;
                    if (mask < 0.012) discard;

                    float flowA = 0.5 + 0.5 * sin(vUv.x * 17.0 + sin(vUv.y * 12.0 - uTime * 0.8) * 2.1 - uTime * 1.55);
                    float flowB = 0.5 + 0.5 * sin(vUv.y * 31.0 - vUv.x * 8.0 - uTime * 1.2);
                    float marbling = 0.5 + 0.5 * sin(vUv.x * 41.0 + sin(vUv.y * 18.0 + uTime) * 2.8);
                    float vein = pow(max(0.0, sin(vUv.x * 10.0 - uTime * 1.05 + sin(vUv.y * 7.0) * 0.8)), 17.0);
                    float glint = pow(max(0.0, sin(vUv.x * 8.0 + vUv.y * 3.5 - uTime * 0.72)), 26.0);

                    vec3 nearBlack = vec3(0.10, 0.002, 0.012);
                    vec3 deepBlood = vec3(0.37, 0.006, 0.028);
                    vec3 freshBlood = vec3(0.78, 0.018, 0.052);
                    vec3 wetHighlight = vec3(1.0, 0.24, 0.27);

                    float redMix = clamp(0.24 + flowA * 0.36 + marbling * 0.24 + uHover * 0.13, 0.0, 1.0);
                    vec3 color = mix(nearBlack, deepBlood, redMix);
                    color = mix(color, freshBlood, flowB * 0.22 + vein * 0.20);
                    color += wetHighlight * (vein * 0.48 + glint * 0.26 + uHover * 0.10);

                    gl_FragColor = vec4(color, mask * (0.94 + uHover * 0.06));
                }
            `
        };

        function addMenuLabel(button) {
            const textRange = document.createRange();
            textRange.selectNodeContents(button);
            const rect = textRange.getBoundingClientRect();
            const initiallyVisible = rect.width > 0 && rect.height > 0 && !button.closest('.hidden');
            const texture = makeTextTexture(button, initiallyVisible ? rect : { width: 2, height: 2 });
            const material = new THREE.ShaderMaterial({
                uniforms: {
                    uText: { value: texture },
                    uTime: { value: 0 },
                    uHover: { value: 0 }
                },
                vertexShader: bloodShader.vertexShader,
                fragmentShader: bloodShader.fragmentShader,
                transparent: true,
                depthWrite: false,
                blending: THREE.NormalBlending
            });
            // A separate dark glyph silhouette sits just below/right of the blood text.
            // It uses the very same alpha mask, so the shadow follows every letter exactly.
            const shadowMaterial = new THREE.MeshBasicMaterial({
                map: texture,
                color: 0x030001,
                transparent: true,
                opacity: 0.96,
                depthWrite: false,
                blending: THREE.NormalBlending
            });
            const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMaterial);
            shadowMesh.renderOrder = 7;
            shadowMesh.position.z = 6.82;
            scene.add(shadowMesh);

            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
            mesh.renderOrder = 8;
            mesh.userData.button = button;
            mesh.userData.textRange = textRange;
            mesh.userData.textureReady = initiallyVisible;
            mesh.userData.shadowMesh = shadowMesh;
            scene.add(mesh);
            textMeshes.push(mesh);
        }

        document.querySelectorAll('#menu-screen .menu-action').forEach(addMenuLabel);

        // Ember cycle: rise from the bottom, flare for 0.5s, cool into black ash,
        // then slowly fade out before respawning at the lower edge.
        // Screen X positions are stratified into 12 columns to cover the whole viewport.
        const emberCount = 96;
        const emberColumns = 12;
        const embersPerColumn = emberCount / emberColumns;
        const emberPositions = new Float32Array(emberCount * 3);
        const emberSpeeds = new Float32Array(emberCount);
        const emberDrift = new Float32Array(emberCount);
        const emberTargets = new Float32Array(emberCount);
        const emberPhases = new Float32Array(emberCount);
        const emberTimers = new Float32Array(emberCount);
        const emberLaunchWaits = new Float32Array(emberCount);
        const emberHeat = new Float32Array(emberCount);
        const emberOpacity = new Float32Array(emberCount);
        const emberSizes = new Float32Array(emberCount);
        const emberFlicker = new Float32Array(emberCount);

        function worldX(screenX) { return screenX - width / 2; }
        function worldY(screenY) { return height / 2 - screenY; }

        function placeEmberAtBottom(index) {
            const column = index % emberColumns;
            const withinColumn = Math.random();
            const screenX = ((column + 0.12 + withinColumn * 0.76) / emberColumns) * width;
            const screenY = height + 8 + Math.random() * Math.max(12, height * 0.10);

            emberPositions[index * 3] = worldX(screenX);
            emberPositions[index * 3 + 1] = worldY(screenY);
            emberPositions[index * 3 + 2] = 10;
            emberTargets[index] = height * (0.40 + Math.random() * 0.14);
            emberPhases[index] = 0;      // 0 = rising, 1 = bright flash, 2 = cooling/fading
            emberTimers[index] = 0;
            // Randomize the launch while the ember is still below the visible screen.
            emberLaunchWaits[index] = Math.random() * 3.8;
            emberHeat[index] = 0.42 + Math.random() * 0.20;
            emberOpacity[index] = 0.55 + Math.random() * 0.20;
        }

        for (let i = 0; i < emberCount; i++) {
            placeEmberAtBottom(i);
            emberSpeeds[i] = height * (0.055 + Math.random() * 0.045);
            emberDrift[i] = (Math.random() - 0.5) * 8;
            emberSizes[i] = 4.4 + Math.random() * 3.0;
            emberFlicker[i] = Math.random() * Math.PI * 2;
        }

        const emberGeometry = new THREE.BufferGeometry();
        emberGeometry.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
        emberGeometry.setAttribute('aSize', new THREE.BufferAttribute(emberSizes, 1));
        emberGeometry.setAttribute('aFlicker', new THREE.BufferAttribute(emberFlicker, 1));
        emberGeometry.setAttribute('aHeat', new THREE.BufferAttribute(emberHeat, 1));
        emberGeometry.setAttribute('aOpacity', new THREE.BufferAttribute(emberOpacity, 1));

        const emberMaterial = new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 } },
            vertexShader: `
                attribute float aSize;
                attribute float aFlicker;
                attribute float aHeat;
                attribute float aOpacity;
                uniform float uTime;
                varying float vAlpha;
                varying float vHeat;
                varying float vFlicker;

                void main() {
                    float flicker = 0.78
                        + 0.18 * sin(uTime * 5.0 + aFlicker)
                        + 0.10 * sin(uTime * 11.0 + aFlicker * 1.7);
                    vFlicker = clamp(flicker, 0.32, 1.12);
                    vHeat = aHeat;
                    vAlpha = aOpacity;

                    gl_PointSize = aSize * (0.78 + vFlicker * 0.36) * (0.82 + aHeat * 0.40);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                varying float vAlpha;
                varying float vHeat;
                varying float vFlicker;

                void main() {
                    float d = length(gl_PointCoord - vec2(0.5));
                    float core = 1.0 - smoothstep(0.04, 0.22, d);
                    float halo = 1.0 - smoothstep(0.12, 0.50, d);

                    vec3 coalBlack = vec3(0.012, 0.009, 0.008);
                    vec3 darkCoal = vec3(0.18, 0.035, 0.008);
                    vec3 hotEmber = vec3(1.0, 0.20, 0.025);
                    vec3 hotCore = vec3(1.0, 0.88, 0.46);

                    vec3 ashColor = mix(coalBlack, darkCoal, vHeat);
                    vec3 fireColor = mix(hotEmber, hotCore, core);
                    vec3 color = mix(ashColor, fireColor, smoothstep(0.18, 0.82, vHeat));
                    color *= 0.74 + vFlicker * 0.42;

                    float alpha = (core * 0.92 + halo * 0.24) * vAlpha;
                    if (alpha < 0.008) discard;
                    gl_FragColor = vec4(color, alpha);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.NormalBlending
        });

        const embers = new THREE.Points(emberGeometry, emberMaterial);
        embers.renderOrder = 10;
        scene.add(embers);

        // Irregular black ash petals: soft silhouettes with a faint scorched edge.
        function makePetalTexture() {
            const surface = document.createElement('canvas');
            surface.width = 64;
            surface.height = 96;
            const context = surface.getContext('2d');
            context.clearRect(0, 0, 64, 96);

            const fill = context.createLinearGradient(9, 12, 55, 82);
            fill.addColorStop(0, 'rgba(92, 82, 86, 0.92)');
            fill.addColorStop(0.35, 'rgba(27, 25, 29, 0.98)');
            fill.addColorStop(1, 'rgba(5, 5, 8, 0.88)');

            context.beginPath();
            context.moveTo(32, 3);
            context.bezierCurveTo(53, 18, 59, 43, 43, 70);
            context.bezierCurveTo(39, 82, 31, 91, 27, 94);
            context.bezierCurveTo(25, 76, 7, 66, 9, 43);
            context.bezierCurveTo(10, 22, 21, 9, 32, 3);
            context.closePath();
            context.fillStyle = fill;
            context.fill();

            context.strokeStyle = 'rgba(139, 107, 100, 0.34)';
            context.lineWidth = 1.5;
            context.stroke();

            context.beginPath();
            context.moveTo(32, 9);
            context.quadraticCurveTo(36, 42, 27, 89);
            context.strokeStyle = 'rgba(155, 129, 123, 0.26)';
            context.lineWidth = 1;
            context.stroke();

            context.beginPath();
            context.moveTo(31, 36);
            context.lineTo(18, 52);
            context.moveTo(32, 52);
            context.lineTo(44, 64);
            context.strokeStyle = 'rgba(116, 99, 101, 0.17)';
            context.stroke();

            const texture = new THREE.CanvasTexture(surface);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            texture.generateMipmaps = false;
            return texture;
        }

        const petalTexture = makePetalTexture();
        const petalGeometry = new THREE.PlaneGeometry(1, 1);
        const petalMaterial = new THREE.MeshBasicMaterial({
            map: petalTexture,
            color: 0xaaa0a5,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
            depthWrite: false
        });

        const petals = [];
        const petalCount = 30;
        const sizeScale = () => Math.max(0.72, Math.min(1.35, Math.min(width / 1366, height / 768)));

        for (let i = 0; i < petalCount; i++) {
            const mesh = new THREE.Mesh(petalGeometry, petalMaterial);
            const scale = sizeScale();
            const petal = {
                mesh,
                column: i % 15,
                x: ((i % 15) + 0.08 + Math.random() * 0.84) / 15,
                // Start above the top edge so every petal traverses the full viewport.
                y: -0.08 - Math.random() * 0.92,
                speed: 0.055 + Math.random() * 0.035,
                drift: (Math.random() - 0.5) * 0.018,
                sway: 0.006 + Math.random() * 0.014,
                swayPhase: Math.random() * Math.PI * 2,
                rotation: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 1.7,
                widthFactor: 7 + Math.random() * 10,
                heightFactor: 14 + Math.random() * 18
            };
            mesh.scale.set(petal.widthFactor * scale, petal.heightFactor * scale, 1);
            mesh.position.z = 11;
            mesh.renderOrder = 11;
            scene.add(mesh);
            petals.push(petal);
        }

        function resize() {
            const bounds = menuScreen.getBoundingClientRect();
            const nextWidth = Math.max(1, bounds.width || window.visualViewport?.width || window.innerWidth || 1);
            const nextHeight = Math.max(1, bounds.height || window.visualViewport?.height || window.innerHeight || 1);
            if (!Number.isFinite(nextWidth) || !Number.isFinite(nextHeight)) return false;
            const oldWidth = width;
            const oldHeight = height;
            const nextPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
            const sizeChanged = Math.abs(nextWidth - width) > 0.5 ||
                Math.abs(nextHeight - height) > 0.5;
            const pixelRatioChanged = Math.abs(nextPixelRatio - activePixelRatio) > 0.01;
            if (!sizeChanged && !pixelRatioChanged && rendererSizeInitialized) return false;

            width = nextWidth;
            height = nextHeight;
            if (pixelRatioChanged) {
                activePixelRatio = nextPixelRatio;
                renderer.setPixelRatio(activePixelRatio);
            }
            renderer.setSize(width, height, false);
            rendererSizeInitialized = true;
            fitMenuArtwork();
            menuShade.scale.set(width, height, 1);
            deathBloodMesh.scale.set(width, height, 1);

            camera.left = -width / 2;
            camera.right = width / 2;
            camera.top = height / 2;
            camera.bottom = -height / 2;
            camera.position.set(0, 0, 20);
            camera.lookAt(0, 0, 0);
            camera.updateProjectionMatrix();

            if (oldWidth > 0 && oldHeight > 0) {
                for (let i = 0; i < emberCount; i++) {
                    const screenX = (emberPositions[i * 3] + oldWidth / 2) * (width / oldWidth);
                    const screenY = (oldHeight / 2 - emberPositions[i * 3 + 1]) * (height / oldHeight);
                    emberPositions[i * 3] = worldX(screenX);
                    emberPositions[i * 3 + 1] = worldY(screenY);
                    emberTargets[i] *= height / oldHeight;
                    emberSpeeds[i] *= height / oldHeight;
                }
            }
            const scale = sizeScale();
            for (const petal of petals) {
                petal.mesh.scale.set(petal.widthFactor * scale, petal.heightFactor * scale, 1);
            }
            for (const mesh of textMeshes) {
                mesh.userData.textureReady = false;
            }
            return true;
        }

        function updateLabels(time) {
            for (const mesh of textMeshes) {
                const button = mesh.userData.button;
                const rect = mesh.userData.textRange.getBoundingClientRect();
                const panel = button.closest('.menu-actions');
                const panelRect = panel?.getBoundingClientRect();
                // Text is drawn in a shared full-screen WebGL canvas, not inside the
                // scrolling DOM panel. Hide labels until their entire glyph bounds
                // are inside that panel so clipped items cannot leak out as overlays.
                const fullyInsidePanel = !panelRect || (
                    rect.left >= panelRect.left - 1 &&
                    rect.right <= panelRect.right + 1 &&
                    rect.top >= panelRect.top - 1 &&
                    rect.bottom <= panelRect.bottom + 1
                );
                const visible = rect.width > 0 && rect.height > 0 &&
                    fullyInsidePanel && !button.closest('.hidden');
                mesh.visible = !!visible;
                // The shadow is a separate WebGL object and must follow the same
                // visibility state or hidden/clipped menu tabs leave ghost lettering.
                mesh.userData.shadowMesh.visible = !!visible;

                if (!visible) continue;

                if (!mesh.userData.textureReady) {
                    const oldTexture = mesh.material.uniforms.uText.value;
                    const nextTexture = makeTextTexture(button, rect);
                    mesh.material.uniforms.uText.value = nextTexture;
                    mesh.userData.shadowMesh.material.map = nextTexture;
                    mesh.userData.shadowMesh.material.needsUpdate = true;
                    mesh.userData.textureReady = true;
                    if (oldTexture) oldTexture.dispose();
                }

                const centerX = worldX(rect.left + rect.width / 2);
                const centerY = worldY(rect.top + rect.height / 2);
                const planeWidth = rect.width + TEXT_MASK_PADDING_X * 2;
                const planeHeight = rect.height + TEXT_MASK_PADDING_Y * 2;
                mesh.position.set(centerX, centerY, 7);
                mesh.scale.set(planeWidth, planeHeight, 1);
                const shadow = mesh.userData.shadowMesh;
                shadow.position.set(centerX + 2.5, centerY - 3, 6.82);
                shadow.scale.set(planeWidth + 1.5, planeHeight + 1.5, 1);
                mesh.material.uniforms.uTime.value = time;
                mesh.material.uniforms.uHover.value =
                    button.matches(':hover') || button === document.activeElement ? 1 : 0;
            }
        }

        const clock = new THREE.Clock();
        let animationActive = false;
        let frameRequested = false;

        function animate() {
            frameRequested = false;
            if (menuScreen.classList.contains('hidden')) {
                animationActive = false;
                return;
            }

            const delta = Math.min(clock.getDelta(), 0.05);
            const elapsed = clock.elapsedTime;

            emberMaterial.uniforms.uTime.value = elapsed;
            if (deathTransitionStartedAt !== null) {
                const deathElapsed = Math.max(0, elapsed - deathTransitionStartedAt);
                deathBloodMaterial.uniforms.uTime.value = elapsed;
                deathBloodMaterial.uniforms.uProgress.value =
                    Math.max(0, Math.min(1, deathElapsed / 2.12));
                deathBloodMaterial.uniforms.uDarkness.value =
                    Math.max(0, Math.min(1, (deathElapsed - 1.95) / 0.82));
            }
            updateLabels(elapsed);

            for (let i = 0; i < emberCount; i++) {
                const index = i * 3;
                let screenX = emberPositions[index] + width / 2 + emberDrift[i] * delta;
                let screenY = height / 2 - emberPositions[index + 1];

                if (emberPhases[i] === 0) {
                    // Launch delay is invisible below the screen and randomizes each flare's arrival.
                    if (emberLaunchWaits[i] > 0) {
                        emberLaunchWaits[i] = Math.max(0, emberLaunchWaits[i] - delta);
                    } else {
                        screenY -= emberSpeeds[i] * delta;
                        emberHeat[i] = 0.42 + 0.12 * Math.sin(elapsed * 4.0 + emberFlicker[i]);
                        emberOpacity[i] = 0.56 + 0.16 * Math.sin(elapsed * 3.2 + emberFlicker[i]);

                        if (screenY <= emberTargets[i]) {
                            emberPhases[i] = 1;
                            emberTimers[i] = 0.5;
                            emberHeat[i] = 1.0;
                            emberOpacity[i] = 1.0;
                        }
                    }
                } else if (emberPhases[i] === 1) {
                    // Flash for half a second while continuing to rise.
                    screenY -= emberSpeeds[i] * delta;
                    emberTimers[i] -= delta;
                    emberHeat[i] = 1.0;
                    emberOpacity[i] = 1.0;
                    if (emberTimers[i] <= 0) {
                        emberPhases[i] = 2;
                        emberTimers[i] = 1.45;
                    }
                } else {
                    // Keep rising as the ember cools to black and slowly fades away.
                    screenY -= emberSpeeds[i] * delta;
                    emberTimers[i] -= delta;
                    const fade = Math.max(0, Math.min(1, emberTimers[i] / 1.45));
                    emberHeat[i] = 0.04 + fade * 0.30;
                    emberOpacity[i] = fade * 0.72;

                    if (emberTimers[i] <= 0) {
                        placeEmberAtBottom(i);
                        screenX = emberPositions[index] + width / 2;
                        screenY = height + 8 + Math.random() * Math.max(12, height * 0.10);
                    }
                }

                // Keep the whole stream on-screen horizontally; particles may drift freely at any X.
                if (screenX < -10) {
                    emberPositions[index] = worldX(width - 2);
                } else if (screenX > width + 10) {
                    emberPositions[index] = worldX(2);
                } else {
                    emberPositions[index] = worldX(screenX);
                }
                emberPositions[index + 1] = worldY(screenY);
            }

            emberGeometry.attributes.position.needsUpdate = true;
            emberGeometry.attributes.aHeat.needsUpdate = true;
            emberGeometry.attributes.aOpacity.needsUpdate = true;

            for (const petal of petals) {
                petal.y += petal.speed * delta;
                petal.x += (petal.drift + Math.sin(elapsed * 0.72 + petal.swayPhase) * petal.sway) * delta;
                petal.rotation += petal.spin * delta;

                if (petal.y > 1.12) {
                    // Re-enter just above the top edge, then fall all the way through.
                    petal.y = -0.08 - Math.random() * 0.24;
                    petal.x = (petal.column + 0.08 + Math.random() * 0.84) / 15;
                }
                if (petal.x < -0.08) petal.x = 1.08;
                if (petal.x > 1.08) petal.x = -0.08;

                petal.mesh.position.set(worldX(petal.x * width), worldY(petal.y * height), 11);
                petal.mesh.rotation.z = petal.rotation;
            }

            renderer.render(scene, camera);
            if (deathTransitionStartedAt !== null) {
                menuScreen.classList.add('death-overlay-ready');
            }
            frameRequested = true;
            requestAnimationFrame(animate);
        }

        function startAnimation() {
            if (animationActive || frameRequested || menuScreen.classList.contains('hidden')) return;
            animationActive = true;
            clock.start();
            frameRequested = true;
            requestAnimationFrame(animate);
        }

        menuScreen.addEventListener('blackknight:death-screen', () => {
            // Hide the previous title-screen frame until the first blood frame is ready.
            menuScreen.classList.remove('death-overlay-ready');
            menuArtwork.visible = false;
            menuShade.visible = false;
            deathTransitionStartedAt = null;
            deathBloodMaterial.uniforms.uProgress.value = 0;
            deathBloodMaterial.uniforms.uDarkness.value = 0;
            deathBloodMesh.visible = true;
            embers.visible = false;
            for (const petal of petals) petal.mesh.visible = false;
            startAnimation();
            deathTransitionStartedAt = clock.elapsedTime;
        });
        menuScreen.addEventListener('blackknight:death-screen-reset', () => {
            deathTransitionStartedAt = null;
            deathBloodMesh.visible = false;
            deathBloodMaterial.uniforms.uProgress.value = 0;
            deathBloodMaterial.uniforms.uDarkness.value = 0;
            menuArtwork.visible = true;
            menuShade.visible = true;
            embers.visible = true;
            for (const petal of petals) petal.mesh.visible = true;
            menuScreen.classList.remove('death-overlay-ready');
            startAnimation();
        });

        let resizeFrame = 0;
        function scheduleResize() {
            if (resizeFrame) return;
            resizeFrame = window.requestAnimationFrame(() => {
                resizeFrame = 0;
                resize();
            });
        }

        resize();
        window.addEventListener('resize', scheduleResize, { passive: true });
        window.addEventListener('orientationchange', scheduleResize, { passive: true });
        window.visualViewport?.addEventListener('resize', scheduleResize, { passive: true });
        window.visualViewport?.addEventListener('scroll', scheduleResize, { passive: true });
        if (typeof ResizeObserver === 'function') {
            const menuResizeObserver = new ResizeObserver(scheduleResize);
            menuResizeObserver.observe(menuScreen);
            menuResizeObserver.observe(menuCanvas);
        }
        function watchMenuDevicePixelRatio() {
            if (typeof window.matchMedia !== 'function') return;
            const resolutionQuery = window.matchMedia(
                `(resolution: ${window.devicePixelRatio || 1}dppx)`
            );
            const handleResolutionChange = () => {
                resolutionQuery.removeEventListener?.('change', handleResolutionChange);
                resolutionQuery.removeListener?.(handleResolutionChange);
                scheduleResize();
                watchMenuDevicePixelRatio();
            };
            if (typeof resolutionQuery.addEventListener === 'function') {
                resolutionQuery.addEventListener('change', handleResolutionChange, { once: true });
            } else {
                resolutionQuery.addListener?.(handleResolutionChange);
            }
        }
        watchMenuDevicePixelRatio();

        const observer = new MutationObserver(() => {
            scheduleResize();
            startAnimation();
        });
        observer.observe(menuScreen, {
            attributes: true,
            attributeFilter: ['class'],
            subtree: true
        });

        // DOM buttons stay clickable; the visible lettering is rendered only by the 3D scene.
        menuScreen.classList.add('webgl-ready');
        startAnimation();
    } catch (error) {
        console.warn('Three.js menu renderer unavailable; using CSS-only menu fallback.', error);
        menuScreen.classList.remove('webgl-ready');
    }
}
